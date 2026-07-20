# AI Models

Client-side ONNX models loaded lazily by `AISessionManager` and cached in
Cache Storage for offline use. All inference runs on-device via **ONNX Runtime
Web** — WebGPU execution provider (iGPU) with a wasm (CPU) fallback. No image
data ever leaves the browser.

These models are produced by the PyTorch training toolkit in [`/training`](../../training/)
(`torch.onnx.export`). Drop the exported `.onnx` files here (same names) to enable
each feature; until then the feature reports "model not installed" (Sky falls back
to a colour heuristic).

| File | Feature | Input → Output | Arch |
|---|---|---|---|
| `denoise.onnx` | AI Denoise | `[1,3,H,W]` 0..1 → `[1,3,H,W]` | DnCNN-lite (residual) |
| `superres-x2.onnx` | AI Super-Resolution 2× | `[1,3,H,W]` → `[1,3,2H,2W]` | ESPCN (sub-pixel) |
| `superres-x4.onnx` | AI Super-Resolution 4× | `[1,3,H,W]` → `[1,3,4H,4W]` | ESPCN (sub-pixel) |
| `segment-subject.onnx` | Select Subject | `[1,3,256,256]` → `[1,1,256,256]` sigmoid | MobileUNet |
| `segment-background.onnx` | Select Background | `[1,3,256,256]` → `[1,1,256,256]` sigmoid | MobileUNet |
| `segment-sky.onnx` | Select Sky | `[1,3,256,256]` → `[1,1,256,256]` sigmoid | MobileUNet |

All tensors are **NCHW, RGB, float32 in [0,1]**. Image-op models (denoise /
super-res) use dynamic H/W for tiled inference (tile 224, overlap 16);
segmentation models use a fixed 256×256 input.

## Updating a model

Models are cached **CacheFirst** in the browser (Cache Storage `lumen-models`
+ SW `lumen-ai-assets`), so replacing an `.onnx` in place would never reach
users who already cached it. To push an update:

1. Replace the file (keep the same name).
2. **Bump its version** in `MODEL_VERSIONS` in `src/features/ai-enhance/api/ai-session.ts`.
3. Deploy. The versioned URL (`<name>.onnx?v=2`) is a fresh cache key.
