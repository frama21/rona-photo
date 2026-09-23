# AI Models

Client-side ONNX models loaded lazily by `AISessionManager` and cached in
Cache Storage for offline use. All inference runs on-device — no image data
ever leaves the browser.

| File | Purpose | Source / License |
|---|---|---|
| `superres-x4.onnx` (4.9MB) | AI Super-Resolution 2×/4× (Enhancement dialog) | Real-ESRGAN `realesr-general-x4v3` — [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN), BSD-3-Clause (ONNX export MIT). |
| `denoise.onnx` (28.5MB) | AI Denoise (Enhancement dialog) | `1xDeNoise_realplksr_otf` (RealPLKSR) by **Philip Hofmann** — [Phhofm/models](https://github.com/Phhofm/models/releases/tag/1xDeNoise_realplksr_otf), **CC-BY-4.0**. |
| `picodet-s.onnx` (4.6MB) | Person detection, stage 1 of Select Subject / Select Background — locates a person's bounding box (COCO class 0, conf > 0.5); U²-Net then segments just that region | PP-PicoDet-S (320, NMS-postprocessed export) — Yu et al., [PaddlePaddle/PaddleDetection](https://github.com/PaddlePaddle/PaddleDetection), Apache-2.0. Downloaded from PaddleDetection's own hosted ONNX export (`picodet_s_320_lcnet_postprocessed.onnx`); not modified. |
| `u2netp.onnx` (4.4MB) | Salient-object segmentation, stage 2 of Select Subject / Select Background — runs on the person crop from stage 1, or the whole photo when no person is detected | U²-Net "small" — Qin et al., [xuebinqin/U-2-Net](https://github.com/xuebinqin/U-2-Net), Apache-2.0. ONNX export distributed by [danielgatis/rembg](https://github.com/danielgatis/rembg) (MIT). |
| `auto-enhance-cnn.onnx` (2.5MB, fp16) | Auto-Enhance / Auto WB scene analysis (FR-AI-001/003) — predicts exposure/contrast/highlights/shadows/whites/blacks/vibrance/saturation/temp/tint; refines the instant heuristic in the Light panel's Auto button | Trained in-house on MIT-Adobe FiveK; original weights, no third-party license. See [`docs/AUTO_ENHANCE_CNN_PROPOSAL.md`](../../docs/AUTO_ENHANCE_CNN_PROPOSAL.md) and [`training/auto-enhance-cnn/`](../../training/auto-enhance-cnn/) for the architecture, training data and full evaluation report. |

Select Subject / Select Background run fully automatically — no click on the
photo is needed, unlike the previous TinySAM-based version (removed). Select
Sky (previously a region-growing heuristic, never model-backed) has also been
removed as a feature.

## Attribution (CC-BY-4.0)

`denoise.onnx` is **"1xDeNoise_realplksr_otf" by Philip Hofmann**, licensed under
[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Source:
<https://github.com/Phhofm/models>. Used unmodified.

## Manifest and integrity (SRS-FTR-050/051/052)

Every model's version, size, SHA-256 and licence/attribution live in
[`src/shared/config/model-manifest.data.json`](../../src/shared/config/model-manifest.data.json)
(source, not a `public/` asset — the app embeds it at build time). Before an
ONNX session is created, `ai-session.ts` fetches the `.onnx` file and verifies
its SHA-256 against this manifest; a model that is not listed, or whose bytes
don't match, is treated as **unavailable** (fail closed) rather than used, and
a damaged cache entry is dropped and re-fetched once.

## Updating a model

Models are lazily downloaded on first use and cached **CacheFirst** in the
browser (Cache Storage `lumen-models` + SW `lumen-ai-assets`), so replacing a
`.onnx` in place would **never reach** users who already cached the old one —
and the integrity check above would now reject the *old* cached bytes against
the *new* manifest, not silently serve them. To push an update:

1. Replace the file in this directory (keep the same name, e.g. `denoise.onnx`).
2. Run `pnpm models:manifest` — it recomputes every model's size and SHA-256
   and **bumps the version automatically** for any file whose hash changed.
3. Run `pnpm check:models` to confirm the manifest matches the files on disk,
   every entry has a licence and attribution, and a CC-BY model's credit is in
   this README (edit the table above first if the credit changed).
4. Commit the updated `model-manifest.data.json` and deploy. The app shell
   auto-updates; on the next use the versioned URL (`denoise.onnx?v=2`) is a
   fresh cache key, so the new model downloads once, is verified against the
   new manifest entry, and the stale `?v=1` cache entry is pruned. Verify the
   new version loads (Enhancement dialog) before considering the rollout done.
