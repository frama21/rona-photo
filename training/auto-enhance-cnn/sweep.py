"""
One-variable-at-a-time ablation runner (round 3; closes the open recommendation in EVALUATION_AND_IMPROVEMENTS.md §4).

The round-1/2 sweep changed several things per run and was never written down, so no
single change could be credited. This makes the controlled version the easy path:

    config = {"base": [train.py flags], "variants": {"name": [flags that differ], ...}}

Every variant = base + ONE change (later flags override earlier ones in argparse), run
for each seed, then evaluated on the held-out test split. The summary reports mean ± sd
over seeds, so a difference smaller than the seed noise is visible as such.

    python sweep.py --config sweep_config.json --data ~/lumen-autoenhance/data/cache \\
                    --out runs/sweep --seeds 0,1,2
    python sweep.py ... --dry-run          # print the commands only
    python sweep.py ... --only baseline,no_photometric_aug
"""

from __future__ import annotations

import argparse
import json
import statistics
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent


def commands(cfg: dict, data: Path, out: Path, seeds: list[int], only: set[str] | None,
             eval_args: list[str]) -> list[tuple[str, int, list[str], list[str], Path]]:
    runs = []
    variants = {"baseline": [], **cfg.get("variants", {})}
    for name, delta in variants.items():
        if only and name not in only:
            continue
        for seed in seeds:
            run_dir = out / name / f"seed{seed}"
            train = [sys.executable, str(HERE / "train.py"), "--data", str(data), "--out", str(run_dir),
                     "--seed", str(seed), *cfg.get("base", []), *delta]
            ev = [sys.executable, str(HERE / "evaluate.py"), "--ckpt", str(run_dir / "best.pt"),
                  "--data", str(data), "--out", str(run_dir / "report"), *eval_args]
            runs.append((name, seed, train, ev, run_dir))
    return runs


def summarise(out: Path, names: list[str]) -> str:
    rows = []
    for name in names:
        psnrs, de2k, cons = [], [], []
        for mf in sorted((out / name).glob("seed*/report/metrics.json")):
            m = json.loads(mf.read_text())
            psnrs.append(m["image_metrics"]["psnr"]["model"])
            de2k.append(m["image_metrics"]["delta_e2000"]["model"])
            cons.append(m["ev_consistency"]["exposure_error_ev"])
        if not psnrs:
            rows.append(f"| {name} | – | – | – | 0 |")
            continue

        def ms(v: list[float], f: str) -> str:
            return f"{statistics.mean(v):{f}} ± {statistics.stdev(v):{f}}" if len(v) > 1 \
                else f"{v[0]:{f}}"
        rows.append(f"| {name} | {ms(psnrs, '.2f')} | {ms(de2k, '.2f')} | {ms(cons, '.3f')} | {len(psnrs)} |")
    return "\n".join([
        "# Sweep summary (test split, mean ± sd over seeds)\n",
        "Each variant is the baseline with exactly one change. Treat differences smaller than "
        "the ± spread as noise.\n",
        "| variant | PSNR (dB) ↑ | Delta-E2000 ↓ | EV consistency error ↓ | seeds |",
        "|---|---|---|---|---|",
        *rows, ""])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", type=Path, default=HERE / "sweep_config.json")
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--out", type=Path, default=Path("runs/sweep"))
    ap.add_argument("--seeds", default="0,1,2")
    ap.add_argument("--only", default="", help="comma list of variant names to run")
    ap.add_argument("--eval-args", default="--identifiability-n 0",
                    help="extra evaluate.py flags (quoted string)")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    cfg = json.loads(args.config.read_text())
    seeds = [int(s) for s in args.seeds.split(",") if s.strip()]
    only = {s.strip() for s in args.only.split(",") if s.strip()} or None
    runs = commands(cfg, args.data, args.out, seeds, only, args.eval_args.split())
    names = list(dict.fromkeys(r[0] for r in runs))

    for name, seed, train, ev, run_dir in runs:
        print(f"\n### {name} seed={seed}\n$ {' '.join(train)}\n$ {' '.join(ev)}", flush=True)
        if args.dry_run:
            continue
        if (run_dir / "report" / "metrics.json").exists():
            print("(already done - skipping)")
            continue
        for cmd in (train, ev):
            rc = subprocess.call(cmd)
            if rc != 0:
                sys.exit(f"{name} seed={seed} failed (rc={rc}): {' '.join(cmd)}")

    if not args.dry_run:
        text = summarise(args.out, names)
        (args.out / "sweep_summary.md").write_text(text)
        print("\n" + text)


if __name__ == "__main__":
    main()
