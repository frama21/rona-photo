# AI Models

Client-side ONNX models, part of the engine (`core/ai`, ADR-0058). Each is
fetched on first use (never in the JavaScript bundle or the PWA precache) and
kept in Cache Storage for offline use. All inference runs on-device — no image
data ever leaves the browser.

| File | Purpose | Source / License |
|---|---|---|
| `superres-x4.onnx` (4.9MB) | AI Super-Resolution 2×/4× (Enhancement dialog) | Real-ESRGAN `realesr-general-x4v3` — [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN), BSD-3-Clause (ONNX export MIT). |
| `denoise.onnx` (28.5MB) | AI Denoise (Enhancement dialog) | `1xDeNoise_realplksr_otf` (RealPLKSR) by **Philip Hofmann** — [Phhofm/models](https://github.com/Phhofm/models/releases/tag/1xDeNoise_realplksr_otf), **CC-BY-4.0**. |
| `picodet-s.onnx` (4.6MB) | Person detection, stage 1 of Select Subject / Select Background — locates a person's bounding box (COCO class 0, conf > 0.5); U²-Net then segments just that region | PP-PicoDet-S (320, NMS-postprocessed export) — Yu et al., [PaddlePaddle/PaddleDetection](https://github.com/PaddlePaddle/PaddleDetection), Apache-2.0. Downloaded from PaddleDetection's own hosted ONNX export (`picodet_s_320_lcnet_postprocessed.onnx`); not modified. |
| `u2netp.onnx` (4.4MB) | Salient-object segmentation, stage 2 of Select Subject / Select Background — runs on the person crop from stage 1, or the whole photo when no person is detected | U²-Net "small" — Qin et al., [xuebinqin/U-2-Net](https://github.com/xuebinqin/U-2-Net), Apache-2.0. ONNX export distributed by [danielgatis/rembg](https://github.com/danielgatis/rembg) (MIT). |
| `auto-enhance-cnn.onnx` (2.5MB, fp16) | Auto-Enhance / Auto WB scene analysis (FR-AI-001/003) — predicts exposure/contrast/highlights/shadows/whites/blacks/vibrance/saturation/temp/tint; refines the instant heuristic in the Light panel's Auto button | Trained in-house on MIT-Adobe FiveK; original weights, no third-party license. See [`training/auto-enhance-cnn/`](../../../../training/auto-enhance-cnn/) for the architecture, training data and full evaluation report. |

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
[`model-manifest.data.json`](../model-manifest.data.json) (source: the app
embeds it at build time). Before an ONNX session is created,
`model-store.service.ts` verifies the file's SHA-256 against this manifest; a
model that is not listed, or whose bytes don't match, is treated as
**unavailable** (fail closed), and a damaged copy on the device is fetched again
from the server.

## The copy on the device

One copy per model, in the Cache Storage `rona-models`, under the model's name
and SHA-256 (not its address). Copies left by earlier releases in `rona-models`
and `rona-ai-assets` are reused without a new download, and the duplicates
removed. An old version goes away only after the new one is downloaded and
passed its check.

## Updating a model

1. Replace the file in this directory (keep the same name, e.g. `denoise.onnx`).
2. Run `bun run models:manifest` — it recomputes every model's size and SHA-256
   and **bumps the version automatically** for any file whose hash changed.
3. Run `bun run check:models` to confirm the manifest matches the files on disk,
   every entry has a licence and attribution, and a CC-BY model's credit is in
   this README (edit the table above first if the credit changed).
4. Commit the updated `model-manifest.data.json` and release. Devices download
   only the models that changed. Verify the new version loads (Enhancement
   dialog) before considering the rollout done.

The build emits each file as `assets/<name>-<hash>.onnx`. To take the models
from somewhere else, set `VITE_MODELS_BASE_URL` to that folder; it must serve
them as `<name>.onnx`.
