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

## Updating a model

Models are lazily downloaded on first use and cached **CacheFirst** in the
browser (Cache Storage `lumen-models` + SW `lumen-ai-assets`), so replacing a
`.onnx` in place would **never reach** users who already cached the old one. To
push an update:

1. Replace the file (keep the same name, e.g. `denoise.onnx`).
2. **Bump its version** in `MODEL_VERSIONS` in `src/features/ai-enhance/api/ai-session.ts`
   (e.g. `denoise: "1"` → `"2"`).
3. Deploy. The app shell auto-updates (SW `autoUpdate`); on the next use the
   versioned URL (`denoise.onnx?v=2`) is a fresh cache key, so the new model
   downloads once and the stale `?v=1` entry is pruned.
