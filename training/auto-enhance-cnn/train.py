"""
Train the auto-enhance CNN end-to-end through the differentiable renderer.

    image -> CNN -> 10 params -> lumen_render.apply_light_color -> L1 vs Expert C

Because ``lumen_render`` is a faithful port of the shader the app actually runs,
the model is optimised against the exact transform its predictions will drive at
inference. There is no separate label-fitting step and no train/serve skew.

Usage:
    python train.py --data ~/lumen-autoenhance/data/cache --out runs/v1
    python train.py --data ... --device cpu           # no GPU needed
    python train.py --data ... --vram-gb 12           # cap allocator on a shared GPU
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import torch
from torch import nn
from torch.utils.data import DataLoader
from tqdm import tqdm

from dataset import FiveKPairs, discover_stems, split_stems
from lumen_render import apply_light_color
from model import PARAM_ORDER, AutoEnhanceNet, count_parameters, decode_params


def pick_device(requested: str) -> torch.device:
    if requested != "auto":
        return torch.device(requested)
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def cap_vram(device: torch.device, vram_gb: float) -> None:
    """
    Optionally hold this process to `vram_gb` so a shared GPU stays usable by others.

    Off by default (0 = uncapped) - on a dedicated box you want the whole card, and
    capping only forces smaller batches for no benefit.
    """
    if device.type != "cuda" or vram_gb <= 0:
        return
    total = torch.cuda.get_device_properties(device).total_memory / (1024 ** 3)
    frac = min(1.0, vram_gb / total)
    torch.cuda.set_per_process_memory_fraction(frac, device.index or 0)
    print(f"VRAM cap: {vram_gb:.0f} GB of {total:.0f} GB (fraction {frac:.3f})")


def run_epoch(model, loader, device, opt=None, scaler=None, param_penalty=0.0):
    train = opt is not None
    model.train(train)
    tot_loss = tot_l1 = 0.0
    n = 0

    for batch in tqdm(loader, leave=False, desc="train" if train else "val"):
        net = batch["net"].to(device, non_blocking=True)
        inp = batch["inp"].to(device, non_blocking=True)
        gt = batch["gt"].to(device, non_blocking=True)

        with torch.set_grad_enabled(train):
            with torch.autocast(device.type, dtype=torch.float16,
                                enabled=(device.type == "cuda")):
                raw = model(net)
            # The renderer runs in fp32: it contains pow/log and a 2^EV term whose
            # dynamic range does not survive fp16 cleanly.
            params = decode_params(raw.float())
            out = apply_light_color(inp.float(), params)
            l1 = nn.functional.l1_loss(out, gt)
            # Mild pull toward neutral - discourages extreme slider values that look
            # alarming in the UI even when they score well.
            loss = l1 + param_penalty * raw.float().pow(2).mean()

        if train:
            opt.zero_grad(set_to_none=True)
            if scaler is not None:
                scaler.scale(loss).backward()
                scaler.unscale_(opt)
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
                scaler.step(opt)
                scaler.update()
            else:
                loss.backward()
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
                opt.step()

        bs = net.shape[0]
        tot_loss += loss.item() * bs
        tot_l1 += l1.item() * bs
        n += bs

    return tot_loss / max(n, 1), tot_l1 / max(n, 1)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True, help="cache dir from prepare_data.py")
    ap.add_argument("--out", type=Path, default=Path("runs/v1"))
    ap.add_argument("--epochs", type=int, default=120)
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--weight-decay", type=float, default=1e-4)
    ap.add_argument("--param-penalty", type=float, default=1e-3)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--device", default="auto")
    ap.add_argument("--vram-gb", type=float, default=0.0,
                    help="cap GPU memory for this process in GB; 0 = uncapped (default)")
    ap.add_argument("--no-pretrained", action="store_true")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--crop-min", type=float, default=0.6,
                    help="min scale for crop augmentation (1.0 disables cropping)")
    ap.add_argument("--head-dim", type=int, default=256)
    args = ap.parse_args()

    torch.manual_seed(args.seed)

    device = pick_device(args.device)
    cap_vram(device, args.vram_gb)
    print(f"device: {device}")

    stems = discover_stems(args.data)
    if not stems:
        raise SystemExit(f"no cached pairs found in {args.data}")
    tr_stems, va_stems = split_stems(stems)
    print(f"pairs: {len(stems)}  train={len(tr_stems)}  val={len(va_stems)}")

    pin = device.type == "cuda"
    tr = DataLoader(FiveKPairs(args.data, tr_stems, augment=True,
                               crop_scale=(args.crop_min, 1.0)),
                    batch_size=args.batch_size,
                    shuffle=True, num_workers=args.workers, pin_memory=pin, drop_last=True,
                    persistent_workers=args.workers > 0)
    va = DataLoader(FiveKPairs(args.data, va_stems), batch_size=args.batch_size,
                    shuffle=False, num_workers=args.workers, pin_memory=pin,
                    persistent_workers=args.workers > 0)

    model = AutoEnhanceNet(pretrained=not args.no_pretrained, head_dim=args.head_dim).to(device)
    n_params = count_parameters(model)
    print(f"trainable params: {n_params:,}  (~{n_params * 4 / 1e6:.1f} MB fp32)")

    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=args.weight_decay)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs)
    scaler = torch.amp.GradScaler(device.type) if device.type == "cuda" else None

    args.out.mkdir(parents=True, exist_ok=True)
    best = float("inf")
    history = []

    for ep in range(1, args.epochs + 1):
        t0 = time.time()
        tr_loss, tr_l1 = run_epoch(model, tr, device, opt, scaler, args.param_penalty)
        with torch.no_grad():
            va_loss, va_l1 = run_epoch(model, va, device, param_penalty=args.param_penalty)
        sched.step()
        dt = time.time() - t0

        history.append({"epoch": ep, "train_l1": tr_l1, "val_l1": va_l1, "sec": dt})
        print(f"[{ep:3d}/{args.epochs}] train_l1={tr_l1:.5f}  val_l1={va_l1:.5f}  "
              f"lr={sched.get_last_lr()[0]:.2e}  {dt:.0f}s", flush=True)

        if va_l1 < best:
            best = va_l1
            torch.save({"model": model.state_dict(), "epoch": ep, "val_l1": va_l1,
                        "param_order": PARAM_ORDER}, args.out / "best.pt")
        (args.out / "history.json").write_text(json.dumps(history, indent=2))

    torch.save({"model": model.state_dict(), "epoch": args.epochs,
                "param_order": PARAM_ORDER}, args.out / "last.pt")
    print(f"done. best val_l1={best:.5f} -> {args.out / 'best.pt'}")


if __name__ == "__main__":
    main()
