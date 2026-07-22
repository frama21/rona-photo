<div align="center">

# ◉ LUMEN

**Professional photo editing. In your browser. Nothing leaves your device.**

A fully client-side Lightroom alternative — RAW-aware catalog, non-destructive Develop pipeline on WebGL2, and offline-first PWA. No uploads, no cloud, no subscription.

`React 19` · `TypeScript` · `Vite 8` · `Tailwind CSS 4` · `Zustand 5` · `WebGL2` · `OPFS` · `libraw-wasm` · `ONNX Runtime Web`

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
- Color: Temp/Tint white balance, Vibrance (skin-tone protected), Saturation, Auto WB & Auto Enhance (on-device heuristics)
- Color Grading: 3-way wheels (shadows/midtones/highlights), HSL mixer for 8 color ranges, B&W mode, **LUT import (.cube/.3dl)**
- Effects & Detail: Clarity, Dehaze, Vignette (amount/midpoint/feather/roundness), Film Grain, Sharpening (amount/radius/detail/masking), Noise Reduction (luminance + colour, each with detail)
- Geometry & Optics: crop with aspect presets, angle and six composition guides (thirds, golden ratio, diagonal, triangle, grid, center cross), rotate/flip, keystone correction, manual distortion, CA & vignetting correction
- Local adjustments: Brush / Linear / Radial masks, each with its own Light & Color settings
- **AI masking, 100% on-device, fully automatic**: Select Subject & Select Background (PicoDet-S person detection + U²-Net segmentation via ONNX Runtime Web, models bundled, cached for offline)
- **Auto & Guided Upright** — algorithmic horizon detection for one-click level, or draw 2–4 lines for perspective (keystone) correction
- Healing, Clone and **Red Eye** spot removal
- Full history with labeled states, unlimited undo/redo, named snapshots
- Presets: built-in pack, save partial presets, JSON import/export **plus Lightroom `.lrtemplate`/`.xmp` import**, selective sync, Auto-Sync and Match Total Exposures across photos
- **XMP sidecars**: writes Lightroom-compatible `.xmp` (plus `.lumen.json`) next to your originals in folder-bound projects

**Export**

- JPEG / PNG / TIFF, resize modes (long edge, short edge, width, height, megapixels)
- **8- or 16-bit** PNG/TIFF (16-bit read straight from the float render pipeline), output sharpening, text or graphic watermark, resolution (72–600 PPI, written into the file), filename templates (`{OriginalName}`, `{Sequence}`, `{Date}`)
- Batch queue **rendered + encoded in a Web Worker** (the UI stays responsive during a large export), progress, ETA & cancel, one destination folder per batch, export presets, quick export (⌘⇧E)

**Platform**

- Installable PWA, offline after first load — **Lighthouse: Accessibility 100 · Best Practices 100 · LCP 0.8s · CLS 0**
- Light / Dark theme (flash-free), five accent colours, compact/normal density, skip-link + ARIA throughout
- Lightroom-style keyboard shortcuts (G, D, F, L, 1–5, 6–0, P/X/U, `\`, R, Q, K, M…)
- Touch: pinch zoom, swipe navigation, two-finger rotate peek, edge-swipe drawer, long-press quick-rating, bottom-sheet tool panels
- Storage: OPFS with IndexedDB fallback, atomic writes with backup recovery, auto-save, catalog sharding at scale
- Security: strict Content-Security-Policy shipped with the app, cross-origin isolation + clickjacking/transport headers on the production host, no inline scripts, zero network calls for your photos — see [docs/SECURITY.md](docs/SECURITY.md)

> **Phase 3 status:** RAW decoding (libraw-wasm), AI Subject/Background masking (PicoDet-S + U²-Net, fully automatic), Auto Upright, XMP interop, and **AI Denoise & Super-Resolution** are all **live** — the on-device models (`picodet-s.onnx`, `u2netp.onnx`, `superres-x4.onnx`, `denoise.onnx`) are bundled in `public/models/` and validated end-to-end. See [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) for the full matrix.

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

| Script                   | Description                                                   |
| ------------------------ | ------------------------------------------------------------- |
| `pnpm dev`               | Vite dev server (COOP/COEP headers pre-configured for WASM)   |
| `pnpm build`             | Type-check + production build + PWA assets                    |
| `pnpm preview`           | Serve the production build locally                            |
| `pnpm test`              | Vitest unit tests                                             |
| `pnpm test:e2e`          | Playwright E2E (needs `npx playwright install chromium` once) |
| `pnpm lint` / `lint:fix` | ESLint 9 flat config incl. FSD boundary rules                 |
| `pnpm typecheck`         | `tsc --noEmit`                                                |
| `pnpm format`            | Prettier (with Tailwind class sorting)                        |
| `pnpm ci`                | lint + typecheck + test + build                               |
| `pnpm icons`             | Regenerate PWA icons (dependency-free PNG encoder)            |

First edit → export in 60 seconds: **New Project** → drop photos onto the import dialog → double-click a photo → drag _Exposure_ → `⌘⇧E`.

---

## Architecture

Feature-Sliced Design with enforced import boundaries (ESLint `boundaries` plugin):

```
src/
├── app/        # bootstrap, providers, Zustand store (catalog/editor/ui/status slices)
├── pages/      # welcome, library, develop, settings — thin composition
├── widgets/    # navbar, grid, filmstrip, viewer, adjustment panel, dialogs…
├── features/   # catalog, image-processing (WebGL engine), masking, presets,
│               # history, export, ai-enhance, shortcuts, rating-labeling
├── entities/   # adjustment (EditSettings), image, project, mask, preset
├── shared/     # UI kit (Radix + Tailwind), storage (OPFS/IDB), config, utils
└── helpers/    # image decoders (TIFF/native), EXIF parser, thumbnails, pHash
```

**Render pipeline** (per frame, WebGL2 with CPU fallback):

```
source ─▶ GEOMETRY (crop·rotate·keystone·distortion·CA)
       ─▶ ADJUST   (WB·exposure·tone·HSL·grading·dehaze·B&W·LUT)
       ─▶ MASK×N   (per-mask local adjustments, brush/linear/radial)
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

If WebGL2 is unavailable the app degrades to a CPU preview of the core adjustments.

## Deployment

Static hosting is enough (Vercel/Netlify/Pages/nginx). Serve `dist/` with SPA fallback **and** cross-origin isolation headers (required for the WASM/RAW path, already used in dev):

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

**Firebase Hosting is pre-configured.** [`firebase.json`](firebase.json) already
sends the full production header set on every response — COOP/COEP/CORP (cross-origin
isolation), `X-Frame-Options: DENY` (clickjacking), `X-Content-Type-Options`,
`Referrer-Policy`, `Permissions-Policy` and HSTS — so `firebase deploy` is turnkey.
Deploying elsewhere? Mirror those headers (they match `securityHeaders` in
`vite.config.ts`) and keep the CSP document-scoped per the note below. Full rationale
in [docs/SECURITY.md](docs/SECURITY.md).

### Do not add a site-wide Content-Security-Policy header

The CSP is injected into `dist/index.html` at build time as a `<meta http-equiv>` tag, so it applies wherever you host it and you do not need to configure one. (It is deliberately absent in `pnpm dev`, where React Refresh's inline preamble would be blocked by it — `pnpm preview` is where you validate the CSP.)

If you add a CSP header anyway, scope it to HTML documents only. A blanket `/*` header **silently breaks RAW decoding**: a dedicated worker fetched over HTTP takes its CSP from its own response headers, not the page's, and libraw's Emscripten glue needs `new Function` — which `script-src 'self' 'wasm-unsafe-eval'` forbids. Every RAW then imports as "Format not supported" with nothing in the console. (Don't "fix" that with `'unsafe-eval'`; it weakens the whole app for one dependency's glue code, which doesn't need the page's policy at all.) A production host should also send `X-Frame-Options: DENY` — the clickjacking directive `frame-ancestors` is header-only and cannot travel in the `<meta>` tag.

## Documentation

| Doc                                                            | Contents                                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [docs/SPEC.md](docs/SPEC.md)                                   | Product & functional specification (requirement IDs + status)                              |
| [docs/Architecture.md](docs/Architecture.md)                   | System architecture: FSD layers, store, render pipeline, storage, rebrand rationale        |
| [docs/Design.md](docs/Design.md)                               | Design system — the "Darkroom Instrument" direction (palette, type, motion, loaders, a11y) |
| [docs/Principles.md](docs/Principles.md)                       | Engineering principles — Clean Code, YAGNI, DRY, KISS, Semantic, A11y                      |
| [docs/SECURITY.md](docs/SECURITY.md)                           | Security model, threat model, headers/CSP, untrusted-input handling, vuln reporting        |
| [docs/PRD.md](docs/PRD.md)                                     | Product requirements & roadmap                                                             |
| [docs/TDD.md](docs/TDD.md)                                     | Technical design (architecture, pipeline, storage)                                         |
| [docs/UID.md](docs/UID.md)                                     | Screen specs (visual system superseded by [Design.md](docs/Design.md))                     |
| [docs/DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md)         | Contributor quick-start, conventions                                                       |
| [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) | ✅/🟡/⏳ feature matrix + Phase 3/4 implementation recommendations                         |

## Privacy

LUMEN makes **zero network requests with your image data**. Decoding, editing, AI (when enabled), and export all run in your browser. Close the tab and nothing has left your machine.

## License

Open source — license to be finalized before public release (see PRD §1 classification).
