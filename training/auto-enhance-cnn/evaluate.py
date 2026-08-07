"""
Evaluation, diagnostics and report generation for the auto-enhance CNN.

Writes ``report.md``, ``report.html`` (self-contained) and ``report.pdf`` plus the
underlying figures and a ``metrics.json``.

    python evaluate.py --ckpt runs/v1/best.pt --data /root/data/cache --out reports/

A note on metric selection, because it matters for reading the report:

This model performs **multi-output regression** - it predicts 10 continuous slider
values. Accuracy, precision, recall, F1, confusion matrices and ROC/AUC are
*classification* metrics and have no native meaning here. They are still produced,
but only over an explicitly defined binarisation of the regression output (see
DIRECTION_DEADBAND and BINARY_TASKS below), and the report says so at the point of
use. The metrics that actually characterise this model are PSNR / SSIM / Delta-E on
the rendered image, and MAE / MSE / R2 on the parameters.
"""

from __future__ import annotations

import argparse
import base64
import io
import json
from datetime import datetime, timezone
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import torch
from torch.utils.data import DataLoader
from tqdm import tqdm

from dataset import FiveKPairs, discover_stems, split_stems
from lumen_render import apply_light_color
from metrics import delta_e76, fit_reference_params, params_to_matrix, psnr, r2_score, ssim
from model import PARAM_ORDER, PARAM_SPEC, count_parameters, decode_params, load_checkpoint

# A slider move smaller than this counts as "leave it alone" when reducing the
# regression output to a direction class. In app units.
DIRECTION_DEADBAND = {
    "exposure": 0.10, "contrast": 5.0, "highlights": 5.0, "shadows": 5.0,
    "whites": 5.0, "blacks": 5.0, "vibrance": 5.0, "saturation": 5.0,
    "temp": 250.0, "tint": 5.0,
}

# Binary questions used for the ROC / AUC section. Each maps to
# (label_from_reference, score_from_prediction).
BINARY_TASKS = {
    "needs brightening":  ("exposure", lambda v: v > 0.10),
    "needs warming":      ("temp",     lambda v: v > 5750.0),
    "needs shadow lift":  ("shadows",  lambda v: v > 5.0),
    "needs more punch":   ("contrast", lambda v: v > 5.0),
}


# --------------------------------------------------------------------------------------
# Small self-contained implementations (avoids a scikit-learn dependency)
# --------------------------------------------------------------------------------------
def roc_curve(scores: np.ndarray, labels: np.ndarray) -> tuple[np.ndarray, np.ndarray, float]:
    """Returns (fpr, tpr, auc). `labels` is boolean, `scores` higher = more positive."""
    order = np.argsort(-scores)
    y = labels[order].astype(np.float64)
    tps = np.cumsum(y)
    fps = np.cumsum(1.0 - y)
    P, N = y.sum(), (1.0 - y).sum()
    if P == 0 or N == 0:
        return np.array([0.0, 1.0]), np.array([0.0, 1.0]), float("nan")
    tpr = np.concatenate([[0.0], tps / P, [1.0]])
    fpr = np.concatenate([[0.0], fps / N, [1.0]])
    return fpr, tpr, float(np.trapezoid(tpr, fpr))


def confusion_matrix(true: np.ndarray, pred: np.ndarray, k: int) -> np.ndarray:
    cm = np.zeros((k, k), dtype=np.int64)
    for t, p in zip(true, pred):
        cm[int(t), int(p)] += 1
    return cm


def prf1(cm: np.ndarray) -> dict:
    """Per-class precision/recall/F1/support plus macro and weighted averages."""
    k = cm.shape[0]
    out = {"per_class": [], "accuracy": float(np.trace(cm) / max(cm.sum(), 1))}
    precs, recs, f1s, sups = [], [], [], []
    for i in range(k):
        tp = cm[i, i]
        prec = tp / cm[:, i].sum() if cm[:, i].sum() else 0.0
        rec = tp / cm[i, :].sum() if cm[i, :].sum() else 0.0
        f1 = 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
        sup = int(cm[i, :].sum())
        out["per_class"].append({"precision": float(prec), "recall": float(rec),
                                 "f1": float(f1), "support": sup})
        precs.append(prec); recs.append(rec); f1s.append(f1); sups.append(sup)
    tot = max(sum(sups), 1)
    out["macro"] = {"precision": float(np.mean(precs)), "recall": float(np.mean(recs)),
                    "f1": float(np.mean(f1s))}
    out["weighted"] = {
        "precision": float(np.average(precs, weights=sups) if tot else 0.0),
        "recall": float(np.average(recs, weights=sups) if tot else 0.0),
        "f1": float(np.average(f1s, weights=sups) if tot else 0.0),
    }
    return out


def direction_class(v: np.ndarray, name: str) -> np.ndarray:
    """-> 0 = decrease, 1 = leave alone, 2 = increase."""
    d = DIRECTION_DEADBAND[name]
    centre = PARAM_SPEC[name].get("neutral", 0.0)
    rel = v - centre
    return np.where(rel < -d, 0, np.where(rel > d, 2, 1))


# --------------------------------------------------------------------------------------
def collect(model, loader, device, fit_steps: int, identifiability_n: int = 0) -> dict:
    pred_params, ref_params, ref_fit_loss = [], [], []
    ident_zero, ident_random = [], []
    img = {k: [] for k in ("psnr_out", "psnr_in", "ssim_out", "ssim_in",
                           "de_out", "de_in", "mae_out", "mae_in", "mse_out", "mse_in",
                           "psnr_ref", "ssim_ref")}
    samples = []
    seen = 0

    for bi, batch in enumerate(tqdm(loader, desc="evaluate")):
        net = batch["net"].to(device)
        inp = batch["inp"].to(device)
        gt = batch["gt"].to(device)

        with torch.no_grad():
            raw = model(net)
            p = decode_params(raw.float())
            out = apply_light_color(inp, p)
        pred_params.append(params_to_matrix(p).cpu())

        # Reference: best parameters this renderer can achieve for each image.
        ref, fit_loss = fit_reference_params(inp, gt, steps=fit_steps, init="zeros")
        ref_params.append(ref.cpu())
        ref_fit_loss.append(fit_loss.cpu())

        # Identifiability check (EVALUATION_AND_IMPROVEMENTS.md "reference
        # stability"): re-fit the same images from a different starting point and
        # compare. If a parameter's low R2 is (partly) because many different
        # values render near-identically - not because the model predicts it
        # poorly - two independent fits on the SAME image should land in
        # different places for that parameter despite similar pixel loss. Capped
        # to the first `identifiability_n` images total since it doubles the
        # already-heaviest step in this script.
        remaining = identifiability_n - seen
        if remaining > 0:
            k = min(remaining, inp.shape[0])
            ref2, _ = fit_reference_params(inp[:k], gt[:k], steps=fit_steps, init="random")
            ident_zero.append(ref[:k].cpu())
            ident_random.append(ref2.cpu())
            seen += k

        with torch.no_grad():
            ref_render = apply_light_color(
                inp, {k: ref[:, i:i + 1] for i, k in enumerate(PARAM_ORDER)}
            )

            img["psnr_out"].append(psnr(out, gt).cpu())
            img["psnr_in"].append(psnr(inp, gt).cpu())
            img["psnr_ref"].append(psnr(ref_render, gt).cpu())
            img["ssim_out"].append(ssim(out, gt).cpu())
            img["ssim_in"].append(ssim(inp, gt).cpu())
            img["ssim_ref"].append(ssim(ref_render, gt).cpu())
            img["de_out"].append(delta_e76(out, gt).cpu())
            img["de_in"].append(delta_e76(inp, gt).cpu())
            img["mae_out"].append((out - gt).abs().flatten(1).mean(1).cpu())
            img["mae_in"].append((inp - gt).abs().flatten(1).mean(1).cpu())
            img["mse_out"].append(((out - gt) ** 2).flatten(1).mean(1).cpu())
            img["mse_in"].append(((inp - gt) ** 2).flatten(1).mean(1).cpu())

        if bi == 0:
            for j in range(min(4, inp.shape[0])):
                samples.append((inp[j].cpu(), out[j].cpu(), gt[j].cpu()))

    return {
        "pred": torch.cat(pred_params),
        "ref": torch.cat(ref_params),
        "ref_fit_loss": torch.cat(ref_fit_loss),
        "ident_zero": torch.cat(ident_zero) if ident_zero else None,
        "ident_random": torch.cat(ident_random) if ident_random else None,
        "img": {k: torch.cat(v) for k, v in img.items()},
        "samples": samples,
    }


# --------------------------------------------------------------------------------------
# Figures
# --------------------------------------------------------------------------------------
def fig_learning_curves(history: list[dict]):
    fig, ax = plt.subplots(1, 2, figsize=(11, 4))
    ep = [h["epoch"] for h in history]
    ax[0].plot(ep, [h["train_l1"] for h in history], label="train L1")
    ax[0].plot(ep, [h["val_l1"] for h in history], label="val L1")
    ax[0].set_xlabel("epoch"); ax[0].set_ylabel("L1 (sRGB)")
    ax[0].set_title("Learning curve"); ax[0].legend(); ax[0].grid(alpha=.3)
    ax[1].semilogy(ep, [h["train_l1"] for h in history], label="train L1")
    ax[1].semilogy(ep, [h["val_l1"] for h in history], label="val L1")
    ax[1].set_xlabel("epoch"); ax[1].set_ylabel("L1 (log)")
    ax[1].set_title("Learning curve (log scale)"); ax[1].legend(); ax[1].grid(alpha=.3)
    fig.tight_layout()
    return fig


def fig_residuals(pred: np.ndarray, ref: np.ndarray):
    fig, axes = plt.subplots(2, 5, figsize=(18, 7))
    for i, name in enumerate(PARAM_ORDER):
        ax = axes[i // 5][i % 5]
        res = pred[:, i] - ref[:, i]
        ax.scatter(ref[:, i], res, s=6, alpha=.4)
        ax.axhline(0, color="k", lw=1)
        ax.set_title(f"{name}\nresidual mean={res.mean():+.3g} sd={res.std():.3g}",
                     fontsize=9)
        ax.set_xlabel("reference"); ax.set_ylabel("pred - ref")
        ax.grid(alpha=.3)
    fig.suptitle("Residual plots (predicted vs reference parameters)")
    fig.tight_layout()
    return fig


def fig_pred_vs_ref(pred: np.ndarray, ref: np.ndarray, r2: np.ndarray):
    fig, axes = plt.subplots(2, 5, figsize=(18, 7))
    for i, name in enumerate(PARAM_ORDER):
        ax = axes[i // 5][i % 5]
        ax.scatter(ref[:, i], pred[:, i], s=6, alpha=.4)
        lo = min(ref[:, i].min(), pred[:, i].min())
        hi = max(ref[:, i].max(), pred[:, i].max())
        ax.plot([lo, hi], [lo, hi], "r--", lw=1)
        ax.set_title(f"{name}  R²={r2[i]:.3f}", fontsize=9)
        ax.set_xlabel("reference"); ax.set_ylabel("predicted")
        ax.grid(alpha=.3)
    fig.suptitle("Predicted vs reference parameters (red = ideal)")
    fig.tight_layout()
    return fig


def fig_confusion(cms: dict):
    fig, axes = plt.subplots(2, 5, figsize=(18, 7))
    labels = ["dec", "keep", "inc"]
    for i, name in enumerate(PARAM_ORDER):
        ax = axes[i // 5][i % 5]
        cm = cms[name]
        norm = cm / np.maximum(cm.sum(1, keepdims=True), 1)
        ax.imshow(norm, cmap="Blues", vmin=0, vmax=1)
        for r in range(3):
            for c in range(3):
                ax.text(c, r, f"{cm[r,c]}", ha="center", va="center", fontsize=8,
                        color="white" if norm[r, c] > .5 else "black")
        ax.set_xticks(range(3)); ax.set_xticklabels(labels, fontsize=8)
        ax.set_yticks(range(3)); ax.set_yticklabels(labels, fontsize=8)
        ax.set_title(name, fontsize=9)
        ax.set_xlabel("predicted"); ax.set_ylabel("reference")
    fig.suptitle("Direction confusion matrices (derived from regression output)")
    fig.tight_layout()
    return fig


def fig_roc(rocs: dict):
    fig, ax = plt.subplots(figsize=(6, 5.5))
    for name, (fpr, tpr, a) in rocs.items():
        ax.plot(fpr, tpr, label=f"{name} (AUC={a:.3f})")
    ax.plot([0, 1], [0, 1], "k--", lw=1, label="chance")
    ax.set_xlabel("false positive rate"); ax.set_ylabel("true positive rate")
    ax.set_title("ROC - derived binary decisions"); ax.legend(fontsize=8); ax.grid(alpha=.3)
    fig.tight_layout()
    return fig


def fig_metric_dists(im: dict):
    fig, axes = plt.subplots(1, 3, figsize=(16, 4))
    for ax, (key_in, key_out, title) in zip(axes, [
        ("psnr_in", "psnr_out", "PSNR (dB, higher better)"),
        ("ssim_in", "ssim_out", "SSIM (higher better)"),
        ("de_in", "de_out", "Delta-E76 (lower better)"),
    ]):
        ax.hist(im[key_in], bins=40, alpha=.55, label="input (no edit)")
        ax.hist(im[key_out], bins=40, alpha=.55, label="model")
        ax.set_title(title); ax.legend(fontsize=8); ax.grid(alpha=.3)
    fig.suptitle("Per-image metric distributions on the validation split")
    fig.tight_layout()
    return fig


def fig_samples(samples):
    n = len(samples)
    if not n:
        return None
    fig, axes = plt.subplots(n, 3, figsize=(9, 3 * n))
    if n == 1:
        axes = np.array([axes])
    for r, (inp, out, gt) in enumerate(samples):
        for c, (t, title) in enumerate([(inp, "input"), (out, "model"), (gt, "Expert C")]):
            ax = axes[r][c]
            ax.imshow(t.permute(1, 2, 0).numpy().clip(0, 1))
            ax.set_title(title, fontsize=9); ax.axis("off")
    fig.suptitle("Qualitative samples")
    fig.tight_layout()
    return fig


# --------------------------------------------------------------------------------------
def fig_to_b64(fig) -> str:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=110, bbox_inches="tight")
    return base64.b64encode(buf.getvalue()).decode()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", type=Path, required=True)
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--out", type=Path, default=Path("reports"))
    ap.add_argument("--history", type=Path, default=None,
                    help="history.json (defaults to alongside --ckpt)")
    ap.add_argument("--device", default="auto")
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--limit", type=int, default=0, help="cap val images (0 = all)")
    ap.add_argument("--fit-steps", type=int, default=400)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--identifiability-n", type=int, default=40,
                    help="re-fit this many val images from a random init too, to "
                         "measure how much the 'reference' parameter target moves "
                         "under a different optimum for the same pixel loss (0 disables)")
    args = ap.parse_args()

    device = torch.device(args.device if args.device != "auto"
                          else ("cuda" if torch.cuda.is_available() else "cpu"))
    out_dir = args.out
    (out_dir / "figures").mkdir(parents=True, exist_ok=True)

    stems = discover_stems(args.data)
    _, va = split_stems(stems)
    if args.limit:
        va = va[: args.limit]
    print(f"validation images: {len(va)}")

    # Architecture inferred from the checkpoint so sweep runs that varied head_dim
    # evaluate correctly rather than failing on a size mismatch.
    model, state = load_checkpoint(args.ckpt, map_location=device)
    model = model.to(device).eval()
    print(f"head_dim={model.head[0].out_features}  params={count_parameters(model):,}")

    loader = DataLoader(FiveKPairs(args.data, va), batch_size=args.batch_size,
                        shuffle=False, num_workers=args.workers,
                        pin_memory=device.type == "cuda")

    res = collect(model, loader, device, args.fit_steps, args.identifiability_n)
    pred = res["pred"].numpy()
    ref = res["ref"].numpy()
    im = {k: v.numpy() for k, v in res["img"].items()}
    ref_fit_loss = res["ref_fit_loss"].numpy()

    identifiability = None
    if res["ident_zero"] is not None:
        z, r = res["ident_zero"].numpy(), res["ident_random"].numpy()
        identifiability = []
        for i, name in enumerate(PARAM_ORDER):
            d = np.abs(z[:, i] - r[:, i])
            # ref_std (full val set, computed below in per_param) is the scale to
            # judge this against; report the raw stats here and let the report
            # section put mean_abs_diff next to that column.
            identifiability.append({
                "param": name, "n": int(z.shape[0]),
                "mean_abs_diff": float(d.mean()), "max_abs_diff": float(d.max()),
            })

    # ---- regression metrics -----------------------------------------------------
    r2 = r2_score(res["pred"], res["ref"]).numpy()
    per_param = []
    for i, name in enumerate(PARAM_ORDER):
        d = pred[:, i] - ref[:, i]
        per_param.append({
            "param": name,
            "mae": float(np.abs(d).mean()),
            "mse": float((d ** 2).mean()),
            "rmse": float(np.sqrt((d ** 2).mean())),
            "r2": float(r2[i]),
            "bias": float(d.mean()),
            "ref_std": float(ref[:, i].std()),
        })

    def agg(key: str) -> float:
        return float(np.mean(im[key]))

    image_metrics = {
        "psnr": {"input": agg("psnr_in"), "model": agg("psnr_out"), "reference_ceiling": agg("psnr_ref")},
        "ssim": {"input": agg("ssim_in"), "model": agg("ssim_out"), "reference_ceiling": agg("ssim_ref")},
        "delta_e76": {"input": agg("de_in"), "model": agg("de_out")},
        "mae": {"input": agg("mae_in"), "model": agg("mae_out")},
        "mse": {"input": agg("mse_in"), "model": agg("mse_out")},
    }

    # ---- derived classification --------------------------------------------------
    cms, reports = {}, {}
    for i, name in enumerate(PARAM_ORDER):
        t = direction_class(ref[:, i], name)
        p = direction_class(pred[:, i], name)
        cm = confusion_matrix(t, p, 3)
        cms[name] = cm
        reports[name] = prf1(cm)

    rocs = {}
    for task, (pname, rule) in BINARY_TASKS.items():
        i = PARAM_ORDER.index(pname)
        labels = rule(ref[:, i])
        centre = PARAM_SPEC[pname].get("neutral", 0.0)
        rocs[task] = roc_curve(pred[:, i] - centre, labels)

    # ---- figures -----------------------------------------------------------------
    hist_path = args.history or (args.ckpt.parent / "history.json")
    history = json.loads(hist_path.read_text()) if hist_path.exists() else []

    figs = {}
    if history:
        figs["learning_curves"] = fig_learning_curves(history)
    figs["metric_distributions"] = fig_metric_dists(im)
    figs["pred_vs_reference"] = fig_pred_vs_ref(pred, ref, r2)
    figs["residuals"] = fig_residuals(pred, ref)
    figs["confusion_matrices"] = fig_confusion(cms)
    figs["roc"] = fig_roc(rocs)
    s = fig_samples(res["samples"])
    if s is not None:
        figs["samples"] = s

    b64 = {}
    for name, fig in figs.items():
        fig.savefig(out_dir / "figures" / f"{name}.png", dpi=110, bbox_inches="tight")
        b64[name] = fig_to_b64(fig)
        plt.close(fig)

    # ---- metrics.json ------------------------------------------------------------
    meta = {
        "generated_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "checkpoint": str(args.ckpt),
        "epoch": int(state.get("epoch", -1)),
        "val_images": len(va),
        "trainable_params": count_parameters(model),
        "reference_fit_steps": args.fit_steps,
        "reference_fit_loss_mean": float(ref_fit_loss.mean()),
        "reference_fit_loss_p90": float(np.percentile(ref_fit_loss, 90)),
        "device": str(device),
    }
    payload = {
        "meta": meta,
        "image_metrics": image_metrics,
        "parameter_metrics": per_param,
        "direction_reports": {k: v for k, v in reports.items()},
        "roc_auc": {k: (None if np.isnan(v[2]) else v[2]) for k, v in rocs.items()},
        "identifiability": identifiability,
        "history": history,
    }
    (out_dir / "metrics.json").write_text(json.dumps(payload, indent=2))

    write_reports(out_dir, meta, image_metrics, per_param, reports, rocs, b64, history, identifiability)
    print(f"\nwrote {out_dir}/report.md, report.html, report.pdf, metrics.json")


# --------------------------------------------------------------------------------------
def _md_table(rows: list[list[str]], header: list[str]) -> str:
    out = ["| " + " | ".join(header) + " |",
           "|" + "|".join(["---"] * len(header)) + "|"]
    for r in rows:
        out.append("| " + " | ".join(r) + " |")
    return "\n".join(out)


CAVEAT = (
    "> **On metric selection.** This model performs *multi-output regression* - it predicts "
    "10 continuous slider values. Accuracy, precision, recall, F1, confusion matrices and "
    "ROC/AUC are classification metrics with no native meaning for continuous output. They "
    "appear below only over an explicitly defined binarisation (direction-of-change with a "
    "dead-band, and the yes/no questions in the ROC section), and are labelled as derived "
    "wherever they occur. The metrics that genuinely characterise this model are **PSNR / "
    "SSIM / Delta-E** on the rendered image and **MAE / MSE / R²** on the parameters.\n"
)

REFERENCE_NOTE = (
    "> **What \"reference\" means.** MIT-Adobe FiveK provides the expert's *image*, never "
    "their slider values, so there is no ground-truth parameter vector. The reference here "
    "is recovered per image by optimising parameters through the same differentiable "
    "renderer until the render best matches Expert C. It is therefore the **ceiling this "
    "transform can reach**, and parameter metrics measure the model against that ceiling "
    "rather than against an unattainable ideal. Section 5 quantifies how solid that "
    "ceiling estimate actually is for each parameter.\n"
)


def write_reports(out_dir: Path, meta, image_metrics, per_param, reports, rocs, b64, history,
                  identifiability=None):
    # ---------- markdown ----------
    md = [f"# Auto-Enhance CNN — Evaluation Report\n",
          f"Generated {meta['generated_utc']} · checkpoint `{meta['checkpoint']}` "
          f"(epoch {meta['epoch']}) · {meta['val_images']} validation images · "
          f"{meta['trainable_params']:,} trainable parameters\n",
          CAVEAT, REFERENCE_NOTE,
          "\n## 1. Image-space metrics (primary)\n",
          "`input` is the unedited photo, i.e. what you get by doing nothing. "
          "The model has to beat that. `reference ceiling` is the best this renderer can do.\n"]
    md.append(_md_table(
        [["PSNR (dB)", f"{image_metrics['psnr']['input']:.2f}",
          f"**{image_metrics['psnr']['model']:.2f}**",
          f"{image_metrics['psnr']['reference_ceiling']:.2f}"],
         ["SSIM", f"{image_metrics['ssim']['input']:.4f}",
          f"**{image_metrics['ssim']['model']:.4f}**",
          f"{image_metrics['ssim']['reference_ceiling']:.4f}"],
         ["Delta-E76", f"{image_metrics['delta_e76']['input']:.3f}",
          f"**{image_metrics['delta_e76']['model']:.3f}**", "—"],
         ["MAE", f"{image_metrics['mae']['input']:.5f}",
          f"**{image_metrics['mae']['model']:.5f}**", "—"],
         ["MSE", f"{image_metrics['mse']['input']:.6f}",
          f"**{image_metrics['mse']['model']:.6f}**", "—"]],
        ["metric", "input (no edit)", "model", "reference ceiling"]))

    md.append("\n## 2. Regression metrics per parameter\n")
    md.append(_md_table(
        [[p["param"], f"{p['mae']:.4g}", f"{p['mse']:.4g}", f"{p['rmse']:.4g}",
          f"{p['r2']:.3f}", f"{p['bias']:+.4g}", f"{p['ref_std']:.4g}"]
         for p in per_param],
        ["parameter", "MAE", "MSE", "RMSE", "R²", "bias", "ref σ"]))
    md.append("\n`bias` is mean(pred − ref): positive means the model systematically "
              "over-applies that slider. `ref σ` is the spread of the reference; R² is "
              "only meaningful relative to it.\n")

    md.append("\n## 3. Derived classification report\n")
    md.append("Direction of change per parameter, three classes "
              "(**dec** / **keep** / **inc**) using a dead-band. Derived from the "
              "regression output — see the caveat above.\n")
    md.append(_md_table(
        [[name, f"{r['accuracy']:.3f}", f"{r['macro']['precision']:.3f}",
          f"{r['macro']['recall']:.3f}", f"{r['macro']['f1']:.3f}",
          f"{r['weighted']['f1']:.3f}"]
         for name, r in reports.items()],
        ["parameter", "accuracy", "precision (macro)", "recall (macro)",
         "F1 (macro)", "F1 (weighted)"]))

    md.append("\n## 4. ROC / AUC on derived binary decisions\n")
    md.append(_md_table(
        [[k, "n/a (one class only)" if np.isnan(v[2]) else f"{v[2]:.3f}"]
         for k, v in rocs.items()],
        ["decision", "AUC"]))

    md.append("\n## 5. Reference stability (identifiability check)\n")
    md.append(
        f"The reference fit itself converged to a mean pixel L1 of "
        f"{meta['reference_fit_loss_mean']:.5f} (90th percentile "
        f"{meta['reference_fit_loss_p90']:.5f}) after {meta['reference_fit_steps']} steps — "
        "low and tight means the 'ceiling' in section 1 is trustworthy; a high tail means "
        "some fits did not fully converge.\n"
    )
    if identifiability:
        md.append(
            "\nSeparately: is a parameter's low R² in section 2 because the model predicts it "
            "poorly, or because many different values render near-identically for that image "
            "(the renderer's tone zones overlap — see §2.1 of "
            "`../EVALUATION_AND_IMPROVEMENTS.md`)? Re-fitting "
            f"{identifiability[0]['n']} validation images from a **different starting point** "
            "and comparing the two answers isolates this: a large gap here for a parameter with "
            "low R² means the reference itself is not a stable target for it, and the model "
            "cannot be faulted for not matching an arbitrary point.\n"
        )
        md.append(_md_table(
            [[d["param"], f"{d['mean_abs_diff']:.3g}", f"{d['max_abs_diff']:.3g}",
              f"{d['mean_abs_diff'] / max(p['ref_std'], 1e-6):.2f}"]
             for d, p in zip(identifiability, per_param)],
            ["parameter", "mean abs diff (zero vs random init)", "max abs diff",
             "mean diff ÷ ref σ"]))
        md.append(
            "\n`mean diff ÷ ref σ` above 0.3-0.4 means two independent fits routinely land "
            "further apart than a third of the parameter's whole observed spread — for those "
            "parameters, a chunk of the 'low R²' in section 2 is reference instability, not "
            "(only) model error.\n"
        )

    order = ["learning_curves", "metric_distributions", "pred_vs_reference",
             "residuals", "confusion_matrices", "roc", "samples"]
    titles = {
        "learning_curves": "6. Learning curves",
        "metric_distributions": "7. Metric distributions",
        "pred_vs_reference": "8. Predicted vs reference",
        "residuals": "9. Residual plots",
        "confusion_matrices": "10. Direction confusion matrices (derived)",
        "roc": "11. ROC curves (derived)",
        "samples": "12. Qualitative samples",
    }
    for k in order:
        if k in b64:
            md.append(f"\n## {titles[k]}\n\n![{k}](figures/{k}.png)\n")

    if history:
        md.append("\n## 13. Training log\n")
        md.append(_md_table(
            [[str(h["epoch"]), f"{h['train_l1']:.5f}", f"{h['val_l1']:.5f}",
              f"{h['sec']:.0f}"] for h in history],
            ["epoch", "train L1", "val L1", "sec"]))

    md_text = "\n".join(md)
    (out_dir / "report.md").write_text(md_text)

    # ---------- html ----------
    def md_tables_to_html(text: str) -> str:
        html_lines, in_tbl = [], False
        for line in text.split("\n"):
            if line.startswith("|"):
                cells = [c.strip() for c in line.strip("|").split("|")]
                if set("".join(cells)) <= set("-: "):
                    continue
                tag = "th" if not in_tbl else "td"
                if not in_tbl:
                    html_lines.append("<table>")
                    in_tbl = True
                html_lines.append("<tr>" + "".join(
                    f"<{tag}>{c.replace('**','')}</{tag}>" for c in cells) + "</tr>")
            else:
                if in_tbl:
                    html_lines.append("</table>")
                    in_tbl = False
                if line.startswith("## "):
                    html_lines.append(f"<h2>{line[3:]}</h2>")
                elif line.startswith("# "):
                    html_lines.append(f"<h1>{line[2:]}</h1>")
                elif line.startswith("> "):
                    html_lines.append(f"<blockquote>{line[2:]}</blockquote>")
                elif line.startswith("!["):
                    pass  # images injected separately
                elif line.strip():
                    html_lines.append(f"<p>{line}</p>")
        if in_tbl:
            html_lines.append("</table>")
        return "\n".join(html_lines)

    body = md_tables_to_html(md_text)
    for k in order:
        if k in b64:
            body = body.replace(
                f"<h2>{titles[k]}</h2>",
                f"<h2>{titles[k]}</h2>\n<img src='data:image/png;base64,{b64[k]}'/>")

    html = f"""<!doctype html><html><head><meta charset="utf-8">
<title>Auto-Enhance CNN — Evaluation Report</title><style>
body{{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:1100px;margin:2rem auto;
padding:0 1rem;line-height:1.55;color:#1a1a1a}}
h1{{border-bottom:2px solid #ddd;padding-bottom:.3rem}}
h2{{margin-top:2.2rem;border-bottom:1px solid #eee;padding-bottom:.2rem}}
table{{border-collapse:collapse;margin:1rem 0;font-size:.9rem;width:100%;overflow-x:auto;display:block}}
th,td{{border:1px solid #ddd;padding:.4rem .6rem;text-align:right}}
th{{background:#f5f5f5;font-weight:600}} td:first-child,th:first-child{{text-align:left}}
img{{max-width:100%;height:auto;margin:1rem 0;border:1px solid #eee;border-radius:4px}}
blockquote{{background:#f8f9fa;border-left:4px solid #888;margin:1rem 0;padding:.6rem 1rem;
color:#333;font-size:.92rem}}
@media(prefers-color-scheme:dark){{body{{background:#111;color:#e6e6e6}}
th{{background:#222}} th,td{{border-color:#333}} blockquote{{background:#1a1a1a;color:#ccc}}
img{{border-color:#333;background:#fff}}}}
</style></head><body>{body}</body></html>"""
    (out_dir / "report.html").write_text(html)

    # ---------- pdf ----------
    from matplotlib.backends.backend_pdf import PdfPages
    with PdfPages(out_dir / "report.pdf") as pdf:
        fig = plt.figure(figsize=(8.27, 11.69))
        fig.text(.5, .95, "Auto-Enhance CNN — Evaluation Report", ha="center", size=15,
                 weight="bold")
        lines = [
            f"generated: {meta['generated_utc']}",
            f"checkpoint: {meta['checkpoint']} (epoch {meta['epoch']})",
            f"validation images: {meta['val_images']}",
            f"trainable parameters: {meta['trainable_params']:,}",
            "",
            "IMAGE-SPACE METRICS            input      model    ceiling",
            f"  PSNR (dB)               {image_metrics['psnr']['input']:9.2f}"
            f"{image_metrics['psnr']['model']:11.2f}{image_metrics['psnr']['reference_ceiling']:11.2f}",
            f"  SSIM                    {image_metrics['ssim']['input']:9.4f}"
            f"{image_metrics['ssim']['model']:11.4f}{image_metrics['ssim']['reference_ceiling']:11.4f}",
            f"  Delta-E76               {image_metrics['delta_e76']['input']:9.3f}"
            f"{image_metrics['delta_e76']['model']:11.3f}",
            f"  MAE                     {image_metrics['mae']['input']:9.5f}"
            f"{image_metrics['mae']['model']:11.5f}",
            f"  MSE                     {image_metrics['mse']['input']:9.6f}"
            f"{image_metrics['mse']['model']:11.6f}",
            "",
            "PARAMETER METRICS      MAE        RMSE         R2        bias",
        ]
        for p in per_param:
            lines.append(f"  {p['param']:<12}{p['mae']:>10.4g}{p['rmse']:>12.4g}"
                         f"{p['r2']:>11.3f}{p['bias']:>12.4g}")
        lines += ["",
                  f"reference fit converged to L1={meta['reference_fit_loss_mean']:.5f} "
                  f"(p90={meta['reference_fit_loss_p90']:.5f}) - low/tight means the",
                  "ceiling above is trustworthy; see report.md section 5 for the",
                  "identifiability check quantifying reference-target stability.",
                  "",
                  "NOTE: this is a regression model. Classification-style metrics",
                  "(confusion matrix, ROC/AUC, precision/recall/F1) in the following",
                  "pages are derived from an explicit binarisation of the regression",
                  "output, not native to the task."]
        fig.text(.07, .88, "\n".join(lines), va="top", family="monospace", size=7.6)
        pdf.savefig(fig); plt.close(fig)

        for k in order:
            p = out_dir / "figures" / f"{k}.png"
            if not p.exists():
                continue
            img = plt.imread(p)
            h, w = img.shape[:2]
            fig = plt.figure(figsize=(11.69, 11.69 * h / w) if w > h
                             else (8.27, 8.27 * h / w))
            ax = fig.add_axes([0, 0, 1, 1]); ax.imshow(img); ax.axis("off")
            pdf.savefig(fig); plt.close(fig)


if __name__ == "__main__":
    main()
