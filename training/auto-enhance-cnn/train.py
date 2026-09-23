"""
Train the auto-enhance CNN end-to-end through the differentiable renderer.

    image -> CNN -> active params -> lumen_render.apply_light_color -> loss vs expert

Because ``lumen_render`` is a faithful port of the shader the app actually runs,
the model is optimised against the exact transform its predictions will drive.

Round 3 (EVALUATION_AND_IMPROVEMENTS.md) changed the defaults - every one below is a
flag, so an older recipe can still be reproduced:

* only the app's Auto scope is trained (``--params light,vibsat``; temp/tint forced 0)
* photometric input augmentation (``--aug-ev/--aug-tone/--aug-sat``)
* global-statistics branch + max pooling in the model (``--no-stats/--no-maxpool``)
* loss = L1 + ``--de-weight`` x Delta-E76, plus the saturation-only guard
* AdamW with a 10x lower backbone LR, a frozen-backbone warm start, warmup + cosine
* EMA weights, and model selection / early stopping on **val Delta-E**
* a train / val / test split (``split.json``); test is never looked at here
* ``--init`` to fine-tune from a checkpoint (pretrain on experts A-E, fine-tune on C)

Usage:
    python train.py --data ~/lumen-autoenhance/data/cache --out runs/v3
    python train.py --data ... --experts A,B,C,D,E --out runs/pre             # pretrain
    python train.py --data ... --experts C --init runs/pre/best.pt --lr 1e-4 --out runs/ft
    python train.py --data ... --device cpu
"""

from __future__ import annotations

import argparse
import json
import math
import time
from pathlib import Path

import torch
from torch import nn
from torch.optim.swa_utils import AveragedModel, get_ema_multi_avg_fn
from torch.utils.data import DataLoader
from tqdm import tqdm

from augment import PhotometricAug
from dataset import FiveKPairs, discover_stems, filter_experts, read_cache_meta, split_three
from lumen_render import apply_light_color
from metrics import delta_e76, delta_e76_loss
from model import (DEFAULT_ACTIVE, PARAM_ORDER, AutoEnhanceNet, count_parameters, decode_params,
                   load_checkpoint, parse_active)


def pick_device(requested: str) -> torch.device:
    if requested != "auto":
        return torch.device(requested)
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def cap_vram(device: torch.device, vram_gb: float) -> None:
    """Optionally hold this process to `vram_gb` so a shared GPU stays usable by others."""
    if device.type != "cuda" or vram_gb <= 0:
        return
    total = torch.cuda.get_device_properties(device).total_memory / (1024 ** 3)
    frac = min(1.0, vram_gb / total)
    torch.cuda.set_per_process_memory_fraction(frac, device.index or 0)
    print(f"VRAM cap: {vram_gb:.0f} GB of {total:.0f} GB (fraction {frac:.3f})")


# Only tanh outputs beyond this magnitude are penalised - a guard against saturation
# (vanishing gradient), NOT a pull toward zero. The old blanket `raw.pow(2)` penalty
# shrank every prediction toward "do nothing" (EVALUATION_AND_IMPROVEMENTS.md, round 2).
SAT_MARGIN = 0.95


def run_epoch(model, loader, device, opt=None, scaler=None, param_penalty=0.0, de_weight=0.0,
              ema=None):
    """Returns mean (loss, l1, delta_e76) over the epoch. ``ema`` is updated every step."""
    train = opt is not None
    model.train(train)
    tot = {"loss": 0.0, "l1": 0.0, "de": 0.0}
    n = 0

    for batch in tqdm(loader, leave=False, desc="train" if train else "val"):
        net = batch["net"].to(device, non_blocking=True)
        inp = batch["inp"].to(device, non_blocking=True)
        gt = batch["gt"].to(device, non_blocking=True)

        with torch.set_grad_enabled(train):
            with torch.autocast(device.type, dtype=torch.float16, enabled=(device.type == "cuda")):
                raw = model(net)
            # The renderer runs in fp32: pow/log and a 2^EV term do not survive fp16.
            out = apply_light_color(inp.float(), decode_params(raw.float()))
            l1 = nn.functional.l1_loss(out, gt)
            loss = l1
            if de_weight > 0:
                loss = loss + de_weight * delta_e76_loss(out, gt)
            if param_penalty > 0:
                over = (raw.float().abs() - SAT_MARGIN).clamp_min(0.0)
                loss = loss + param_penalty * over.pow(2).mean()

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
            if ema is not None:
                ema.update_parameters(model)

        bs = net.shape[0]
        with torch.no_grad():
            de = float(delta_e76(out.detach(), gt).mean())
        tot["loss"] += float(loss) * bs
        tot["l1"] += float(l1) * bs
        tot["de"] += de * bs
        n += bs

    return {k: v / max(n, 1) for k, v in tot.items()}


def lr_lambda(warmup: int, total: int):
    """Linear warmup for `warmup` epochs, then cosine to 0 over the rest."""
    def f(epoch: int) -> float:
        if epoch < warmup:
            return (epoch + 1) / max(1, warmup)
        progress = (epoch - warmup) / max(1, total - warmup)
        return 0.5 * (1.0 + math.cos(math.pi * min(1.0, progress)))
    return f


def set_backbone_trainable(model: AutoEnhanceNet, on: bool) -> None:
    for p in model.backbone_parameters():
        p.requires_grad_(on)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True, help="cache dir from prepare_data.py")
    ap.add_argument("--out", type=Path, default=Path("runs/v3"))
    ap.add_argument("--epochs", type=int, default=120)
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--lr", type=float, default=1e-3, help="head LR (backbone = lr x --backbone-lr-mult)")
    ap.add_argument("--backbone-lr-mult", type=float, default=0.1)
    ap.add_argument("--weight-decay", type=float, default=1e-4)
    ap.add_argument("--warmup-epochs", type=int, default=2)
    ap.add_argument("--freeze-epochs", type=int, default=3,
                    help="train only the head for this many epochs first, so the randomly "
                         "initialised head does not wreck the pretrained features")
    ap.add_argument("--param-penalty", type=float, default=1e-2,
                    help="weight on the tanh-saturation guard (only fires above |t| > %g)" % SAT_MARGIN)
    ap.add_argument("--de-weight", type=float, default=0.5,
                    help="weight of the Delta-E76/100 term (0 = L1 only, the pre-round-3 loss). "
                         "At r2_big's level (L1 ~0.06, dE ~9) 0.5 makes the colour term about as "
                         "large as L1, so neither dominates")
    ap.add_argument("--params", default=DEFAULT_ACTIVE,
                    help="parameters the model may move: groups light,vibsat,wb or names, or "
                         "'all' (pre-round-3). Default = the app's Auto scope.")
    ap.add_argument("--experts", default="",
                    help="comma list of experts to train on (default: every expert in the cache)")
    ap.add_argument("--no-stats", action="store_true", help="drop the global-statistics branch")
    ap.add_argument("--no-maxpool", action="store_true", help="average pooling only")
    ap.add_argument("--head-dim", type=int, default=256)
    ap.add_argument("--dropout", type=float, default=0.2)
    ap.add_argument("--aug-ev", type=float, default=1.0, help="input exposure jitter, +-EV (0 = off)")
    ap.add_argument("--aug-tone", type=float, default=1.0, help="input tone-curve jitter strength (0 = off)")
    ap.add_argument("--aug-sat", type=float, default=0.15, help="input saturation jitter (0 = off)")
    ap.add_argument("--crop-min", type=float, default=1.0,
                    help="min scale for crop augmentation (1.0 = off; the nocrop ablation won)")
    ap.add_argument("--ema", type=float, default=0.999,
                    help="per-step EMA decay for the evaluated/saved weights (0 = off); "
                         "0.999 averages over ~1000 steps, ~7 epochs of FiveK-C at batch 32")
    ap.add_argument("--select", choices=["val_de", "val_l1"], default="val_de",
                    help="metric for best.pt and early stopping")
    ap.add_argument("--patience", type=int, default=20,
                    help="stop after this many epochs with no improvement of --select (0 = never)")
    ap.add_argument("--init", type=Path, default=None,
                    help="start from this checkpoint's weights (fine-tuning); architecture "
                         "flags must match it")
    ap.add_argument("--val-frac", type=float, default=0.1)
    ap.add_argument("--test-frac", type=float, default=0.1)
    ap.add_argument("--split-seed", type=int, default=1234)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--device", default="auto")
    ap.add_argument("--vram-gb", type=float, default=0.0)
    ap.add_argument("--no-pretrained", action="store_true")
    ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args()

    torch.manual_seed(args.seed)
    import random
    random.seed(args.seed)

    device = pick_device(args.device)
    cap_vram(device, args.vram_gb)
    print(f"device: {device}")

    cache_meta = read_cache_meta(args.data)
    print(f"cache: input_render={cache_meta.get('input_render')} experts={cache_meta.get('experts')}")
    if cache_meta.get("input_render") != "app":
        print("WARNING: this cache was NOT rendered like the app's decode (--input-render app). "
              "A model trained on it sees darker inputs than it will in the app.")

    stems = discover_stems(args.data)
    experts = [e.strip() for e in args.experts.split(",") if e.strip()] or None
    stems = filter_experts(stems, experts)
    if not stems:
        raise SystemExit(f"no cached pairs found in {args.data} (experts={experts})")
    tr_stems, va_stems, te_stems = split_three(stems, args.val_frac, args.test_frac, args.split_seed)
    print(f"pairs: {len(stems)}  train={len(tr_stems)}  val={len(va_stems)}  test={len(te_stems)} (held out)")

    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "split.json").write_text(json.dumps(
        {"seed": args.split_seed, "val_frac": args.val_frac, "test_frac": args.test_frac,
         "train": tr_stems, "val": va_stems, "test": te_stems}, indent=0))

    photometric = PhotometricAug(ev=args.aug_ev, tone=args.aug_tone, sat=args.aug_sat)
    pin = device.type == "cuda"
    tr = DataLoader(FiveKPairs(args.data, tr_stems, augment=True, crop_scale=(args.crop_min, 1.0),
                               photometric=photometric),
                    batch_size=args.batch_size, shuffle=True, num_workers=args.workers,
                    pin_memory=pin, drop_last=len(tr_stems) > args.batch_size,
                    persistent_workers=args.workers > 0)
    va = DataLoader(FiveKPairs(args.data, va_stems), batch_size=args.batch_size, shuffle=False,
                    num_workers=args.workers, pin_memory=pin, persistent_workers=args.workers > 0)

    active = parse_active(args.params)
    arch = {"head_dim": args.head_dim, "stats": not args.no_stats, "maxpool": not args.no_maxpool,
            "active": active, "dropout": args.dropout}
    if args.init:
        model, init_ckpt = load_checkpoint(args.init)
        if init_ckpt.get("arch") and {k: init_ckpt["arch"].get(k) for k in ("stats", "maxpool", "head_dim")} \
                != {k: arch[k] for k in ("stats", "maxpool", "head_dim")}:
            raise SystemExit(f"--init architecture {init_ckpt.get('arch')} != requested {arch}")
        model.arch["active"] = active
        model.active_mask.copy_(torch.tensor([1.0 if n in active else 0.0 for n in PARAM_ORDER]).view(1, -1))
        print(f"initialised from {args.init}")
    else:
        model = AutoEnhanceNet(pretrained=not args.no_pretrained, **arch)
    model = model.to(device)
    print(f"active params: {active}")
    print(f"trainable params: {count_parameters(model):,}")

    base_lr = args.lr
    opt = torch.optim.AdamW([
        {"params": list(model.backbone_parameters()), "lr": base_lr * args.backbone_lr_mult},
        {"params": [p for n, p in model.named_parameters() if not n.startswith("features.")], "lr": base_lr},
    ], weight_decay=args.weight_decay)
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lr_lambda(args.warmup_epochs, args.epochs))
    scaler = torch.amp.GradScaler(device.type) if device.type == "cuda" else None
    ema = AveragedModel(model, multi_avg_fn=get_ema_multi_avg_fn(args.ema), use_buffers=True) \
        if args.ema > 0 else None

    config = {k: (str(v) if isinstance(v, Path) else v) for k, v in vars(args).items()}
    best, best_epoch = float("inf"), 0
    history = []

    for ep in range(1, args.epochs + 1):
        t0 = time.time()
        frozen = ep <= args.freeze_epochs and not args.init
        set_backbone_trainable(model, not frozen)
        trm = run_epoch(model, tr, device, opt, scaler, args.param_penalty, args.de_weight, ema)
        eval_model = ema.module if ema is not None else model
        with torch.no_grad():
            vam = run_epoch(eval_model, va, device, param_penalty=0.0, de_weight=args.de_weight)
        sched.step()
        dt = time.time() - t0

        score = vam["de"] if args.select == "val_de" else vam["l1"]
        history.append({"epoch": ep, "train_l1": trm["l1"], "val_l1": vam["l1"],
                        "train_de": trm["de"], "val_de": vam["de"],
                        "gap_l1": vam["l1"] - trm["l1"], "backbone_frozen": frozen,
                        "lr": sched.get_last_lr()[-1], "sec": dt})
        stall = ep - best_epoch
        print(f"[{ep:3d}/{args.epochs}] train l1={trm['l1']:.5f} dE={trm['de']:.3f} | "
              f"val l1={vam['l1']:.5f} dE={vam['de']:.3f} | gap={vam['l1'] - trm['l1']:+.5f} "
              f"lr={sched.get_last_lr()[-1]:.2e}{' [frozen]' if frozen else ''} {dt:.0f}s"
              + (f"  (no improvement in {stall})" if stall > 0 else ""), flush=True)

        if score < best:
            best, best_epoch = score, ep
            torch.save({"model": eval_model.state_dict(), "arch": model.arch, "epoch": ep,
                        "val_l1": vam["l1"], "val_de": vam["de"], "select": args.select,
                        "param_order": PARAM_ORDER, "config": config, "cache_meta": cache_meta},
                       args.out / "best.pt")
        (args.out / "history.json").write_text(json.dumps(history, indent=2))
        (args.out / "config.json").write_text(json.dumps(
            {"config": config, "arch": model.arch, "cache_meta": cache_meta,
             "best_epoch": best_epoch, f"best_{args.select}": best}, indent=2))

        if args.patience > 0 and ep - best_epoch >= args.patience:
            print(f"early stop: no {args.select} improvement in {args.patience} epochs (best epoch {best_epoch})")
            break

    torch.save({"model": model.state_dict(), "arch": model.arch, "epoch": history[-1]["epoch"],
                "param_order": PARAM_ORDER, "config": config, "cache_meta": cache_meta},
               args.out / "last.pt")
    print(f"done. best {args.select}={best:.5f} (epoch {best_epoch}) -> {args.out / 'best.pt'}")


if __name__ == "__main__":
    main()
