# Product Requirements Document (PRD)

## LUMEN Model-Training — Training & Export Framework

**Version:** 1.0.0  
**Date:** 2026-07-20  
**Author:** AI Engineering Team  
**Status:** Draft → Approved

---

## 1. Executive Summary

LUMEN Model-Training adalah framework Python berbasis PyTorch untuk melatih, mengevaluasi, dan mengekspor model AI ke format ONNX. Model-model ini akan digunakan oleh frontend web application (LightRoom Clone) untuk fitur real-time image enhancement: Denoise, Super-Resolution (2x/4x), dan AI Masking (Sky/Subject/Background).

Framework ini dirancang sebagai **reusable training pipeline** yang dapat di-extend untuk model-model baru di masa depan tanpa mengubah core architecture.

---

## 2. Product Vision

> "Sebuah framework training AI yang modular, scalable, dan production-ready yang menghasilkan model ONNX optimal untuk perangkat low-mid spec (CPU/iGPU) dan mobile (iOS/Android)."

### 2.1 Target Users
- **Primary:** AI Engineers / ML Engineers yang mengembangkan model untuk web frontend
- **Secondary:** Frontend Developers yang mengonsumsi model ONNX

### 2.2 Success Metrics
| Metric | Target |
|--------|--------|
| Model inference time (512x512, CPU) | < 500ms |
| Model size (ONNX, float32 — default deploy target) | < 10MB per model |
| Training reproducibility | 100% (seed fixed, deterministic) |
| Code coverage | > 80% |
| Documentation completeness | 100% public APIs |
| ONNX export success rate | 100% |

---

## 3. Functional Requirements

### 3.1 Core Features

#### FR-001: Denoise Model Training
- **Description:** Melatih model denoise berbasis NAFNet architecture
- **Acceptance Criteria:**
  - [ ] Support synthetic noise (Gaussian, Poisson, real noise)
  - [ ] Support dataset SIDD, DND, atau custom dataset
  - [ ] Output model ONNX dengan dynamic axes (H, W)
  - [ ] PSNR > 35dB pada benchmark dataset
  - [ ] SSIM > 0.95 pada benchmark dataset

#### FR-002: Super-Resolution Model Training
- **Description:** Melatih model SR berbasis PLKSR architecture (2x dan 4x)
- **Acceptance Criteria:**
  - [ ] Support scale 2x dan 4x dalam satu codebase
  - [ ] Support dataset DIV2K, Flickr2K, atau custom
  - [ ] Output model ONNX dengan dynamic input size
  - [ ] PSNR > 32dB (2x), > 28dB (4x) pada Set5/Set14
  - [ ] LPIPS < 0.08 (2x), < 0.15 (4x)

#### FR-003: AI Masking Model Training
- **Description:** Melatih **tiga model binary segmentation terpisah** untuk Subject, Background, dan Sky (masing-masing U2Net, `num_classes=1`, sigmoid). Bukan satu model 3-class softmax/argmax.
- **Acceptance Criteria:**
  - [ ] Tiga model biner terpisah: `segment-subject`, `segment-background`, `segment-sky` (background = model sendiri, dilatih pada inverted subject masks; sky = ADE20K sky)
  - [ ] Support dataset COCO (subject), ADE20K (sky), atau custom
  - [ ] Output tiap model ONNX dengan **fixed input 256x256**, output `[1,1,256,256]` sigmoid (single-channel probability mask)
  - [ ] mIoU > 0.75 pada validation set (per model)
  - [ ] Inference time (256x256): iGPU/WebGPU < 80ms; WASM/CPU sebagai fallback floor

#### FR-004: ONNX Export Pipeline
- **Description:** Mengekspor model PyTorch ke ONNX dengan optimasi
- **Acceptance Criteria:**
  - [ ] Export opset 17 (legacy TorchScript exporter, `dynamo=False`) untuk WebGPU compatibility
  - [ ] Dynamic axes untuk input spatial dimensions (kecuali segmentation yang fixed 256x256)
  - [ ] **Default deploy artifact adalah float32** (parameter kecil → file kecil). Post-training quantization (INT8/FP16) bersifat **opsional dan WASM/CPU-only** — WebGPU EP tidak mendukung dynamic-int ops, jadi INT8 bukan default deploy target
  - [ ] ONNX simplification (remove redundant ops)
  - [ ] Validation: ONNX output == PyTorch output (tolerance 1e-5)

#### FR-005: Model Evaluation & Benchmarking
- **Description:** Evaluasi model dengan metrics standar
- **Acceptance Criteria:**
  - [ ] Automated benchmark pada test datasets
  - [ ] Metrics: PSNR, SSIM, LPIPS, mIoU, inference time, model size
  - [ ] Export hasil ke JSON/CSV untuk tracking
  - [ ] Support per-device benchmark (CPU, CUDA, MPS)

#### FR-006: Experiment Tracking
- **Description:** Tracking hyperparameters, metrics, dan artifacts
- **Acceptance Criteria:**
  - [ ] Integration dengan Weights & Biases atau MLflow
  - [ ] Log hyperparameters, loss curves, validation metrics
  - [ ] Save model checkpoints periodically
  - [ ] Support resume from checkpoint

### 3.2 Non-Functional Requirements

#### NFR-001: Performance
- Training harus support mixed precision (AMP)
- Data loading harus menggunakan prefetch dan multi-worker
- Memory usage harus di-monitor dan di-limit

#### NFR-002: Scalability
- Framework harus support penambahan model architecture baru tanpa modifikasi core
- Config system harus support override via CLI dan file

#### NFR-003: Maintainability
- Code coverage > 80%
- Semua public APIs harus memiliki docstring
- Type hints wajib pada semua function signatures

#### NFR-004: Reproducibility
- Fixed random seed untuk training
- Deterministic algorithms enabled
- Requirements.txt / pyproject.toml dengan pinned versions

#### NFR-005: Portability
- Support Python 3.10+
- Support Linux, macOS, Windows
- Docker support untuk environment consistency

---

## 4. User Stories

### US-001: AI Engineer Training Denoise
> "Sebagai AI Engineer, saya ingin melatih model denoise dengan konfigurasi YAML sehingga saya bisa mereproduksi eksperimen dengan mudah."

**Acceptance Criteria:**
- Bisa menjalankan `python train.py --config configs/denoise/nafnet.yaml`
- Config mencakup: model, data, training, optimizer, scheduler
- Hasil training tersimpan di `experiments/{timestamp}/`

### US-002: ML Engineer Export ONNX
> "Sebagai ML Engineer, saya ingin mengekspor model terbaik ke ONNX dengan satu command sehingga frontend team bisa langsung menggunakannya."

**Acceptance Criteria:**
- Bisa menjalankan `python export.py --checkpoint best.ckpt --output <name>.onnx`
- Artifact di-deploy ke `public/models/` dengan **basename tetap**: `denoise.onnx`, `superres-x2.onnx`, `superres-x4.onnx`, `segment-subject.onnx`, `segment-background.onnx`, `segment-sky.onnx` (arsitektur/tier adalah id internal, bukan nama file)
- ONNX model tervalidasi dengan inference test (IO tensor names `input`/`output`)
- Metadata (input shape, output shape, preprocessing) tersimpan sebagai sidecar `.metadata.json` (opsional; frontend tidak me-load-nya)

### US-003: Frontend Developer Mengonsumsi Model
> "Sebagai Frontend Developer, saya ingin model ONNX yang sudah di-optimize dengan metadata lengkap sehingga saya bisa langsung load di browser."

**Acceptance Criteria:**
- ONNX model dengan dynamic axes (image ops; segmentation fixed 256x256)
- Preprocessing: NCHW, RGB, float32, input **[0,1]** (raw `/255`, **tanpa mean/std, tanpa [-1,1]**)
- Model size < 10MB (float32, default deploy)

---

## 5. Data Requirements

### 5.1 Denoise Dataset
| Dataset | Type | Size | License |
|---------|------|------|---------|
| SIDD | Real noise | 320 image pairs | Research |
| DND | Real noise | 50 image pairs | Research |
| Custom | Synthetic/Real | Unlimited | Internal |

**Format:**
```
data/denoise/
  ├── train/
  │   ├── noisy/     # Noisy images
  │   └── clean/     # Clean ground truth
  └── val/
      ├── noisy/
      └── clean/
```

### 5.2 Super-Resolution Dataset
| Dataset | Scale | Size | License |
|---------|-------|------|---------|
| DIV2K | 2x, 3x, 4x | 1000 HR images | Research |
| Flickr2K | 2x | 2650 HR images | Research |
| Custom | Any | Unlimited | Internal |

**Format:**
```
data/sr/
  ├── train/
  │   ├── HR/        # High resolution
  │   └── LR/        # Low resolution (bicubic downsampled)
  └── val/
      ├── HR/
      └── LR/
```

### 5.3 Segmentation Dataset
Setiap model biner dilatih terpisah pada binary mask (foreground vs background), bukan satu label 3-class.

| Dataset | Digunakan untuk | Size | License |
|---------|-----------------|------|---------|
| COCO | subject (binary mask) | 330K images | Research |
| ADE20K | sky (binary mask) | 25K images | Research |
| Custom | background = inverted subject; atau custom binary mask | Unlimited | Internal |

**Format (COCO-style):**
```
data/segmentation/
  ├── images/
  │   ├── train/
  │   └── val/
  └── annotations/
      ├── instances_train.json
      └── instances_val.json
```

---

## 6. Constraints & Assumptions

### 6.1 Technical Constraints
- PyTorch 2.0+ (for compile support)
- ONNX Runtime 1.16+ (for WebGPU support)
- Python 3.10+
- CUDA 11.8+ (optional, for GPU training)

### 6.2 Business Constraints
- Budget: Cloud training cost < $500/bulan
- Timeline: MVP 3 bulan, Full release 6 bulan
- Team: 2 AI Engineers, 1 Frontend Dev, 1 DevOps

### 6.3 Assumptions
- Dataset tersedia dan sudah di-preprocess
- Frontend team menggunakan ONNX Runtime Web
- Target device users memiliki browser modern (Chrome 113+, Safari 17+, Firefox 121+)

---

## 7. Risks & Mitigations

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Model terlalu besar untuk mobile | High | Medium | Implement progressive quantization, knowledge distillation |
| Training tidak konvergen | High | Low | Extensive hyperparameter search, pretrained weights |
| ONNX export gagal untuk ops tertentu | Medium | Medium | Fallback ke opset lower, custom op registration |
| Dataset tidak cukup berkualitas | High | Medium | Data augmentation, synthetic data generation |
| Browser tidak support WebGPU | Medium | High | Fallback ke WASM (execution providers: `webgpu`, `wasm` — tanpa WebGL) |

---

## 8. Milestones & Timeline

| Phase | Deliverable | Duration | Target Date |
|-------|-------------|----------|-------------|
| Phase 1 | Framework core + NAFNet denoise | 6 weeks | Week 6 |
| Phase 2 | PLKSR super-resolution | 4 weeks | Week 10 |
| Phase 3 | U2Net segmentation + masking | 4 weeks | Week 14 |
| Phase 4 | ONNX export + quantization pipeline | 3 weeks | Week 17 |
| Phase 5 | Benchmarking + documentation | 3 weeks | Week 20 |
| Phase 6 | Integration testing + release | 2 weeks | Week 22 |

---

## 9. Appendix

### A. Glossary
- **ONNX:** Open Neural Network Exchange — format model interoperable
- **NAFNet:** Nonlinear Activation Free Network — arsitektur denoise efisien
- **PLKSR:** Partial Large-Kernel Super-Resolution
- **U2Net:** U-square Net — arsitektur segmentation ringan
- **mIoU:** mean Intersection over Union — metric segmentation
- **LPIPS:** Learned Perceptual Image Patch Similarity — metric perceptual quality

### B. References
- NAFNet Paper: Chen et al., "Simple Baselines for Image Restoration", ECCV 2022
- PLKSR Paper: NTIRE 2026 Mobile SR Challenge
- U2Net Paper: Qin et al., "U2-Net: Going Deeper with Nested U-Structure", Pattern Recognition 2020
- ONNX Runtime Web: https://onnxruntime.ai/docs/get-started/with-javascript.html

### C. Related Documents
- `PRINCIPLES.md` — Coding principles dan best practices
- `SPEC.md` — Technical specification detail
- `TDD.md` — Technical Design Document
- `ARCHITECTURE.md` — System architecture diagram dan component design
