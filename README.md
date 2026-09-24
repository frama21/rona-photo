<div align="center">

# ◉ LUMEN

**Professional photo editing. In your browser. Nothing leaves your device.**

A fully client-side Lightroom alternative — RAW-aware catalog, non-destructive Develop pipeline on WebGL2 (or WebGPU), and offline-first PWA. No uploads, no cloud, no subscription.

`React 19` · `TypeScript` · `Vite 8` · `Tailwind CSS 4` · `Zustand 5` · `WebGL2` · `WebGPU` · `OPFS` · `libraw-wasm` · `ONNX Runtime Web`

</div>

---

## Features

**Library**

- Project-based catalog: bind a real folder (File System Access API) or import into browser storage (works everywhere)
- **RAW support in the browser** — CR2/CR3, NEF, ARW, RAF, ORF, RW2, DNG and more, decoded on-device by LibRaw compiled to WebAssembly (fast import via embedded previews, full demosaic for editing & export)
- Import with EXIF extraction (LibRaw metadata for RAW), multi-size thumbnails, and perceptual-hash duplicate detection
- Virtualized grid + filmstrip — **stress-tested with a 10,000-image catalog** (opens in ~0.3s, ~44 DOM nodes rendered, sharded auto-save at ~80ms)
- Star ratings, color labels, pick/reject flags; collections and rule-based Smart Collections (`ISO ≥ 3200`, `Rating ≥ 4`, …)
- **Hierarchical keywords** (`Trip/Bali/Ubud`) with a sidebar keyword tree and auto-suggest; full-text search
- Compare mode: side-by-side survey elimination or **overlay** (opacity blend / split-reveal) for two photos

**Develop — 100% non-destructive**

- Light: Exposure · Contrast · Highlights · Shadows · Whites · Blacks, live RGB histogram with clipping indicators
- Color: Temp/Tint white balance, Vibrance (skin-tone protected), Saturation, Auto WB (gray-world), and **Auto** in the Light panel: an instant histogram correction followed by an on-device **AI Refine** pass (a small CNN nudges the same sliders and commits its own undo step)
- Color Grading: 3-way wheels (shadows/midtones/highlights), HSL mixer for 8 color ranges, B&W mode, **LUT import (.cube/.3dl)**
- Effects & Detail: Clarity, Dehaze, Vignette (amount/midpoint/feather/roundness), Film Grain, Sharpening (amount/radius/detail/masking), Noise Reduction (luminance + colour, each with detail)
- Geometry & Optics: crop with aspect presets, angle and six composition guides (thirds, golden ratio, diagonal, triangle, grid, center cross), rotate (free angle + hard 90°)/flip, keystone correction, manual distortion, CA & vignetting correction
- Local adjustments: Brush (size/feather/flow) / Linear / Radial (rotatable) masks, each with its own Light & Color settings, combinable with **Add / Subtract / Intersect**
- **AI masking, 100% on-device, fully automatic**: Select Subject & Select Background (PicoDet-S person detection + U²-Net segmentation via ONNX Runtime Web, models bundled, cached for offline)
- **AI Enhancement** (right-click ▸ Enhancement): on-device **denoise** or **2×/4× super-resolution** for RAW photos, single or batch, saved as a best-effort `.dng`
- **Auto & Guided Upright** — algorithmic horizon detection for one-click level, or draw 2–4 lines for perspective (keystone) correction
- Healing, Clone and **Red Eye** spot removal
- Full history with labeled states, unlimited undo/redo, named snapshots
- Presets: built-in pack, save partial presets, JSON import/export **plus Lightroom `.lrtemplate`/`.xmp` import**, selective sync, Auto-Sync and Match Total Exposures across photos
- **XMP sidecars**: writes Lightroom-compatible `.xmp` (plus `.lumen.json`) next to your originals in folder-bound projects

**Export**

- JPEG / PNG / TIFF, sRGB / Adobe RGB / Display P3 (ICC profile embedded), EXIF written for every format, resize modes (long edge, short edge, width, height, megapixels)
- **8- or 16-bit** PNG/TIFF (16-bit read straight from the float render pipeline), output sharpening, text or graphic watermark, resolution (72–600 PPI, written into the file), filename templates (`{OriginalName}`, `{Sequence}`, `{Date}`)
- Batch queue **rendered + encoded in a Web Worker** (the UI stays responsive during a large export), progress, ETA & cancel, one destination folder per batch, export presets, quick export (⌘⇧E)

**Platform**

- Installable PWA, offline after first load — **Lighthouse: Accessibility 100 · Best Practices 100 · LCP 0.8s · CLS 0**
- Light / Dark theme (flash-free), four accent colours, skip-link + ARIA throughout
- Lightroom-style keyboard shortcuts (G, D, F, L, 1–5, 6–0, P/X/U, `\`, R, Q, K, M…)
- Touch: pinch zoom, swipe navigation, two-finger rotate peek, edge-swipe drawer, long-press quick-rating, bottom-sheet tool panels
- Storage: OPFS with IndexedDB fallback, atomic writes with backup recovery, auto-save, catalog sharding at scale
- Security: strict Content-Security-Policy shipped with the app, cross-origin isolation + clickjacking/transport headers on the production host, no inline scripts, zero network calls for your photos — see [docs/Security.md](docs/Security.md)

> **Status:** RAW decoding (libraw-wasm), AI Subject/Background masking (PicoDet-S + U²-Net, fully automatic), Auto Upright, XMP interop, and **AI Denoise & Super-Resolution** are all **live**, and since 1.3.0 so is the **AI-assisted Light ▸ Auto** (blended with the instant heuristic in one undo step since 2.0.0) — the on-device models (`picodet-s.onnx`, `u2netp.onnx`, `superres-x4.onnx`, `denoise.onnx`, `auto-enhance-cnn.onnx`) are bundled in `public/models/` and validated end-to-end. v2.0.0 is the full P0–P4 revamp: new identity/UI kit, feature-based architecture, English + Indonesian, WCAG 2.2 AA, and the hardening work in [docs/Security.md](docs/Security.md) — see `CHANGELOG.md` for the full list. v2.1.0 polishes phones and tablets: a full-screen, Lightroom-style Develop and RAW imports that work on mobile browsers.

---

## Getting Started

### Prerequisites

- **Node.js ≥ 20**, **pnpm ≥ 9** (`npm i -g pnpm`)
- **Chrome/Edge 120+** recommended for development (File System Access API); Firefox/Safari run with the OPFS-project fallback

### Run

```bash
pnpm install
pnpm dev           # http://localhost:5173
```

### Scripts

| Script                                           | Description                                                                                                                                                                       |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                       | Vite dev server (COOP/COEP headers pre-configured for WASM)                                                                                                                       |
| `pnpm build`                                     | Type-check + production build + PWA assets                                                                                                                                        |
| `pnpm preview`                                   | Serve the production build locally                                                                                                                                                |
| `pnpm test`                                      | Vitest unit tests                                                                                                                                                                 |
| `pnpm test:e2e`                                  | Playwright E2E (needs `npx playwright install chromium` once)                                                                                                                     |
| `pnpm lint` / `lint:fix`                         | ESLint 9 flat config incl. layer and feature-graph boundary rules                                                                                                                 |
| `pnpm typecheck`                                 | `tsc --noEmit`                                                                                                                                                                    |
| `pnpm format`                                    | Prettier (with Tailwind class sorting)                                                                                                                                            |
| `pnpm check`                                     | All guard scripts: forbidden deps, import cycles, feature-graph, tokens, i18n, models, contrast, file size, traceability, guard self-tests                                        |
| `pnpm run ci`                                    | `lint && typecheck && test:coverage && check:coverage && check && build && check:dist && check:size` (`pnpm ci` alone is a pnpm built-in) — the whole local quality gate          |
| `pnpm test:golden` / `test:perf`                 | Golden-image render tests / production performance baseline                                                                                                                       |
| `pnpm test:visual` / `test:stories` / `test:pwa` | Screenshot baselines (3 widths × 2 themes × 2 languages) / axe over every Storybook story / offline journey on the production build; `pnpm storybook` runs the component docs     |
| `pnpm icons`                                     | Regenerate PWA icons (dependency-free PNG encoder)                                                                                                                                |
| `pnpm models:manifest` / `check:models`          | Recompute size/SHA-256/version for the bundled ONNX models / verify the manifest matches (SRS-FTR-050/051, see `public/models/README.md`)                                         |
| `pnpm audit` / `pnpm sbom`                       | Dependency vulnerability check (SRS-NFR-014, kept clean via `pnpm.overrides` in `package.json`) / generate a CycloneDX SBOM to `sbom.json`                                        |
| `pnpm verify:deploy <url>`                       | Post-deploy check (SRS-NFR-019): production headers, cross-origin isolation, AI model hashes against a live URL; run by hand after a deploy                                       |
| `pnpm check:adr [baseRef]`                       | Reviewer aid (SRS-ARC-018): flags a structural-path change with no `docs/`/README touch in the same diff against `baseRef` (default `main`); not a CI gate, see `CONTRIBUTING.md` |

First edit → export in 60 seconds: **New Project** → drop photos onto the import dialog → double-click a photo → drag _Exposure_ → `⌘⇧E`.

---

## Architecture

Four layers with enforced import boundaries (ESLint `boundaries` plugin) and a lint-enforced feature dependency graph (`features.graph.json`):

```
src/
├── app/        # bootstrap, providers, typed route table + history, persistence, styles
├── features/   # one dir per capability with a public index.ts: welcome, library, develop,
│               # compare, metadata, catalog, import, export, presets, history, masking,
│               # ai, settings, shortcuts, shell, diagnostics
├── shared/     # UI kit, Zustand store, storage (OPFS/IDB), config, utils, virtualisation core
└── engine/     # React-free, worker-safe core: domain (settings, masks, schema), render
                # (WebGL2/WebGPU/CPU), codec (decoders/encoders/EXIF/colour), util

training/       # standalone PyTorch project that trains the Auto-Enhance CNN
                # (outside the Vite build; only the exported .onnx ships)
```

**Render pipeline** (per frame; WebGL2 or WebGPU behind one `Renderer` interface, Settings ▸ Performance ▸ GPU rendering, with CPU fallback):

```
source ─▶ GEOMETRY (crop·rotate·keystone·distortion·CA)
       ─▶ ADJUST   (WB·exposure·tone·HSL·grading·dehaze·B&W·LUT)
       ─▶ MASK×N   (per-mask local adjustments, brush/linear/radial/AI,
                    compound Add/Subtract/Intersect groups)
       ─▶ BLUR     (half-res gaussian for clarity/NR)
       ─▶ FINISH   (clarity·sharpen·NR·vignette·grain) ─▶ canvas / export
```

**Storage model:** originals stay in _your_ folder (directory mode) or in OPFS (fallback mode). Edits live in a per-project JSON database — `.lumen-db.json` at the folder root in directory mode, or OPFS in fallback mode — with debounced atomic writes and `.bak` recovery, plus optional `.lumen.json` sidecars next to your files. Thumbnails/previews are cached JPEG blobs. Nothing is ever sent over the network.

---

## Browser Support

| Browser                | Catalog folder binding | Editing   | PWA                   |
| ---------------------- | ---------------------- | --------- | --------------------- |
| Chrome / Edge 120+     | ✅ File System Access  | ✅ WebGL2 | ✅                    |
| Firefox 121+           | 🟡 import-copy mode    | ✅ WebGL2 | ✅                    |
| Safari 17+ (macOS/iOS) | 🟡 import-copy mode    | ✅ WebGL2 | ✅ Add to Home Screen |

If neither WebGPU nor WebGL2 is available the app degrades to a CPU preview of the core adjustments.

## Deployment

Static hosting is enough (Vercel/Netlify/Pages/nginx). Serve `dist/` with SPA fallback **and** cross-origin isolation headers (required for the WASM/RAW path, already used in dev):

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

**Firebase Hosting is pre-configured.** [`firebase.json`](firebase.json) already
sends the full production header set on every response — COOP/COEP/CORP (cross-origin
isolation), `X-Frame-Options: DENY` (clickjacking), `X-Content-Type-Options`,
`Referrer-Policy`, `Permissions-Policy`, HSTS, and `Content-Security-Policy-Report-Only`
(Trusted Types trial) — so `firebase deploy` is turnkey.
Deploying elsewhere? Mirror those headers (they match `securityHeaders` in
`src/shared/config/security-headers.ts`, re-exported by `vite.config.ts`) and keep the CSP
document-scoped per the note below. Full rationale in [docs/Security.md](docs/Security.md).

### Do not add a site-wide Content-Security-Policy header

The CSP is injected into `dist/index.html` at build time as a `<meta http-equiv>` tag, so it applies wherever you host it and you do not need to configure one. (It is deliberately absent in `pnpm dev`, where React Refresh's inline preamble would be blocked by it — `pnpm preview` is where you validate the CSP.)

If you add a CSP header anyway, scope it to HTML documents only. A blanket `/*` header **silently breaks RAW decoding**: a dedicated worker fetched over HTTP takes its CSP from its own response headers, not the page's, and libraw's Emscripten glue needs `new Function` — which `script-src 'self' 'wasm-unsafe-eval'` forbids. Every RAW then imports as "Format not supported" with nothing in the console. (Don't "fix" that with `'unsafe-eval'`; it weakens the whole app for one dependency's glue code, which doesn't need the page's policy at all.) A production host should also send `X-Frame-Options: DENY` — the clickjacking directive `frame-ancestors` is header-only and cannot travel in the `<meta>` tag.

## Documentation

| Doc                                                                        | Contents                                                                                   |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [CONTRIBUTING.md](CONTRIBUTING.md)                                         | Contributor guide: structure, adding a feature/component/store slice, testing, gotchas     |
| [docs/README.md](docs/README.md)                                           | Documentation index: document map, traceability model, locked decisions                    |
| [docs/PRD.md](docs/PRD.md)                                                 | Product requirements, personas, roadmap                                                    |
| [docs/User-Journey-and-Flow.md](docs/User-Journey-and-Flow.md)             | User journeys and flow diagrams                                                            |
| [docs/UIUX-Spec-and-Design-System.md](docs/UIUX-Spec-and-Design-System.md) | Design system, component specs, screen layouts                                             |
| [docs/SRS.md](docs/SRS.md)                                                 | Software requirements specification (testable `SRS-*` statements)                          |
| [docs/SDD.md](docs/SDD.md)                                                 | System/technical design: architecture, modules, data, runtime                              |
| [docs/Test-Plan-and-QA.md](docs/Test-Plan-and-QA.md)                       | Test plan, quality gates, traceability                                                     |
| [docs/Engineering-Principles.md](docs/Engineering-Principles.md)           | Engineering principles — Clean Code, YAGNI, DRY, KISS, a11y                                |
| [docs/Security.md](docs/Security.md)                                       | Security model, threat model, headers/CSP, ASVS/Top-10 mapping, vuln reporting             |
| [docs/adr/](docs/adr/README.md)                                            | Architecture decision records                                                              |
| [training/auto-enhance-cnn/](training/auto-enhance-cnn/README.md)          | Auto-Enhance CNN: architecture, training framework, evaluation report                      |
| [public/models/README.md](public/models/README.md)                         | Bundled ONNX models, licenses/attribution, model-update procedure                          |
| [PRODUCT_KNOWLEDGE.md](PRODUCT_KNOWLEDGE.md)                               | Complete single-file product knowledge: features, flows, architecture, AI, limits, gotchas |
| [CHANGELOG.md](CHANGELOG.md)                                               | Release notes (Keep a Changelog / SemVer)                                                  |

## Privacy

LUMEN makes **zero network requests with your image data**. Decoding, editing, AI (models are bundled and run on-device), and export all run in your browser. Close the tab and nothing has left your machine.

## License

Open source — license to be finalized before public release (see PRD §1 classification).
