# AI Models

Client-side ONNX models loaded lazily by `AISessionManager` and cached in
Cache Storage for offline use. All inference runs on-device — no image data
ever leaves the browser.

| File | Purpose | Source / License |
|---|---|---|
| `u2netp.onnx` (4.5MB) | Subject/Background segmentation (Select Subject / Select Background) | U²-Net "small" — Qin et al., [xuebinqin/U-2-Net](https://github.com/xuebinqin/U-2-Net), Apache-2.0. ONNX export distributed by [danielgatis/rembg](https://github.com/danielgatis/rembg) (MIT). |
| `superres-x4.onnx` (4.9MB) | AI Super-Resolution 2×/4× (Enhancement dialog) | Real-ESRGAN `realesr-general-x4v3` — [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN), BSD-3-Clause (ONNX export MIT). |
| `denoise.onnx` (28.5MB) | AI Denoise (Enhancement dialog) | `1xDeNoise_realplksr_otf` (RealPLKSR) by **Philip Hofmann** — [Phhofm/models](https://github.com/Phhofm/models/releases/tag/1xDeNoise_realplksr_otf), **CC-BY-4.0**. |

## Attribution (CC-BY-4.0)

`denoise.onnx` is **"1xDeNoise_realplksr_otf" by Philip Hofmann**, licensed under
[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Source:
<https://github.com/Phhofm/models>. Used unmodified.

## Optional drop-in slots (auto-detected)

| File | Activates |
|---|---|
| `sky.onnx` | ONNX path for Select Sky (replaces the built-in heuristic) |

Expected I/O for drop-ins: single input `float32 [1,3,H,W]` in 0–1 RGB,
single output `[1,3,H*scale,W*scale]` (image ops) or `[1,1,H,W]` (masks).
See `docs/IMPLEMENTATION_STATUS.md` §4.2 for model recommendations.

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
