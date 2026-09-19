# Product & Functional Specification

# LUMEN — Client-Side Photo Editor & Lightroom Alternative

**Version:** 1.7.0
**Date:** August 2026
**Status:** Living specification — grounded in the shipped build
**Source of truth:** This document derives its feature set and statuses from
[`docs/IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md),
[`docs/PRD.md`](PRD.md) and [`README.md`](../README.md). Where a claim is
concrete it cites a real path under `src/`. Nothing here describes a feature that
is not in the codebase.

> **Naming.** The product is **LUMEN** end-to-end (see
> [`docs/Design.md`](Design.md)). The visible brand _and_ every persistence
> identifier share the `lumen` stem — `localStorage` `lumen-store`
> ([`src/app/store/index.ts`](../src/app/store/index.ts)), IndexedDB
> `lumen-files` / `lumen-kv` ([`src/shared/api/idb-client.ts`](../src/shared/api/idb-client.ts)),
> the on-disk `.lumen-db.json` catalog and `.lumen.json` sidecars, and the shard
> marker `__lumen_sharded__` ([`src/shared/api/storage.ts`](../src/shared/api/storage.ts)).
> Data written by a build predating the rename is not auto-migrated — see
> [Architecture.md §7](Architecture.md).

**Status legend:** ✅ implemented · 🟡 partial / simplified · ⏳ planned (not
started) · 🧩 architecture ready (types/hooks in place, engine or model pending).
Statuses are kept consistent with the feature matrix in
[`docs/IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md) §2.

---

## Table of Contents

1. [Product Summary & Principles](#1-product-summary--principles)
2. [Personas & Jobs-to-be-Done](#2-personas--jobs-to-be-done)
3. [Functional Requirements](#3-functional-requirements)
   - [3.1 Library](#31-library-lib)
   - [3.2 Develop](#32-develop-dev)
   - [3.3 Export](#33-export-exp)
   - [3.4 Platform](#34-platform-plat)
4. [Non-Functional Requirements](#4-non-functional-requirements)
5. [Non-Goals & Out of Scope](#5-non-goals--out-of-scope)

---

## 1. Product Summary & Principles

**LUMEN** is a fully client-side, browser-based photo editor built as an
offline-capable Progressive Web App. It covers the professional photography
workflow end-to-end — **import → organize → cull/rate → non-destructively
develop → batch export** — with a RAW-aware catalog, a multi-pass WebGL2 develop
pipeline, and on-device AI, all without a server. The stack is React 19 +
TypeScript (strict) + Vite 8 + Tailwind CSS v4 + Zustand 5 (immer + persist) +
Radix + framer-motion, with `libraw-wasm` for RAW decoding and
`onnxruntime-web` for AI inference, organized under Feature-Sliced Design with
ESLint-enforced import boundaries.

### Core principles

1. **Client-only.** All decoding, editing, AI inference and persistence run in
   the browser. There is no backend; originals stay in the user's own folder
   (File System Access API) or in the Origin Private File System (OPFS).
2. **Non-destructive.** Originals are never modified. Every adjustment is stored
   as parameters (`EditSettings` in
   [`src/entities/adjustment/model/types.ts`](../src/entities/adjustment/model/types.ts)),
   persisted in the project database, and optionally mirrored to `.xmp` /
   `.lumen.json` sidecars.
3. **Offline.** A service worker precaches the app shell and fonts; the bundled
   AI model is cached for offline use after first load. The app is installable
   and fully functional without a network.
4. **Private.** Zero network requests carry image data. Close the tab and
   nothing has left the machine. A strict Content-Security-Policy ships with the
   bundle.
5. **Keyboard-driven.** A Lightroom-style, context-aware shortcut map covers
   navigation, rating/labeling/flagging, tool selection, before/after and zoom.

The design language ("Darkroom Instrument", [`docs/Design.md`](Design.md))
reinforces the thesis that the UI recedes so the photo dominates: near-black
graphite chrome, one sodium-amber accent for _active/selected/live_ state, a
cyan focus ring kept distinct so state is never signalled by hue alone, and
every numeric value set in instrument mono.

---

## 2. Personas & Jobs-to-be-Done

The primary job is **a photographer culling and developing a shoot**: bring in a
folder of RAWs, quickly separate keepers from rejects, develop the hero frames
non-destructively, sync a look across similar frames, and export web/print
deliverables — all locally, privately, and offline.

| Persona                             | Profile                                                                                                              | Primary jobs-to-be-done                                                                                                                                                                                                                |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Maya — Wedding Photographer**     | Canon R5 (CR3) + Sony A7IV (ARW); 3,000–5,000 RAWs/wedding, culls to ~500, edits ~200; 48-hour delivery; 80% desktop | Fast thumbnail generation and culling with stars + color labels + flags; reliable CR3/ARW decode; batch-sync edits across similar lighting; export presets for web (sRGB, long-edge, JPEG) and print (TIFF)                            |
| **Rizky — Travel Content Creator**  | Fujifilm X-T5 (RAF) + DJI (DNG); edits on the go, posts within hours; 60% mobile                                     | Mobile-first touch editing (pinch/swipe/long-press); quick preset apply; AI auto-enhance baseline; PWA offline editing on flights; export to social aspect ratios                                                                      |
| **Dewi — Photo Editor / Team Lead** | Studio of 5, shared standards; dual 4K; 100% desktop                                                                 | Import & apply studio preset packs (`.lrtemplate` + JSON + `.xmp`); share presets via file export/import; XMP sidecar interop with a Lightroom hybrid workflow; history/snapshots for exploration; batch export with consistent naming |

Secondary persona: **open-source contributors** who need a readable FSD codebase,
enforced boundaries, and a unit-test-first engine (`lib/engine` pure functions).

---

## 3. Functional Requirements

IDs are stable within each group (`LIB-###`, `DEV-###`, `EXP-###`, `PLAT-###`)
and cross-reference the PRD/status `FR-*` IDs where one exists.

### 3.1 Library (`LIB`)

| ID          | Requirement                         | Maps to     | Status | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------- | ----------------------------------- | ----------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **LIB-001** | Project-based catalog               | FR-CAT-001  | ✅     | Two project modes: **directory** (File System Access API, persistent handle, re-permission on open) and **opfs** (originals copied into browser storage — works in every browser). Directory-mode projects persist `.lumen-db.json` at the folder root (atomic main + `.bak`, dot-prefixed so the scanner skips it); OPFS-mode keeps its DB in OPFS; legacy OPFS-stored directory projects migrate into the folder on open. An unreachable folder opens read-only rather than diverging. [`src/features/catalog/api/project-service.ts`](../src/features/catalog/api/project-service.ts)                                                        |
| **LIB-002** | RAW decoding in the browser         | Phase 3     | ✅     | CR2/CR3, NEF/NRW, ARW, RAF, ORF, RW2, DNG via `libraw-wasm` 1.6 (LibRaw → WASM, own Web Worker). Import uses the embedded JPEG preview for speed; Develop/Export run a full demosaic (AHD, camera WB; 26MP ARW ≈ 3.7s measured). [`src/helpers/image-decoders/raw-decoder.ts`](../src/helpers/image-decoders/raw-decoder.ts), formats in [`src/shared/config/constants.ts`](../src/shared/config/constants.ts) (`RAW_EXTENSIONS`)                                                                                                                                                                                                               |
| **LIB-003** | Import workflow + EXIF + thumbnails | FR-CAT-002  | ✅     | Recursive folder picker, drag-and-drop of files/folders, file picker. EXIF via `exifreader` (LibRaw metadata for RAW — camera/lens/ISO/aperture/shutter/GPS). Thumbnails 320/640/1280 + 1920 preview; aHash duplicate detection (optional skip); progressive batch insert.                                                                                                                                                                                                                                                                                                                                                                      |
| **LIB-004** | Virtualized grid & filmstrip        | FR-CAT-004  | ✅     | Virtualized grid (`@tanstack/react-virtual`), 3 thumb sizes, sort by capture/import/name/rating/**edit time**, multi-select (click / Ctrl / Shift-range / Ctrl+A). Virtualized filmstrip with auto-scroll-into-view (Develop only; removed from Library by product decision, IMPLEMENTATION_STATUS §5b). Grid/filmstrip/compare thumbnails track Develop edits via lazy content-addressed regeneration ([`src/features/catalog/processing/api/thumbnail-service.ts`](../src/features/catalog/processing/api/thumbnail-service.ts), signature in [`src/entities/image/lib/render-signature.ts`](../src/entities/image/lib/render-signature.ts)). |
| **LIB-005** | Star ratings                        | FR-META-001 | ✅     | 1–5 + 0, keys 1–5/0 (toggle to clear), grid overlays, filter by min rating.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **LIB-006** | Color labels                        | FR-META-002 | ✅     | Red/Yellow/Green/Blue/Purple, keys **6–0**, filter, colored dots. Develop's `0` stays Fit-to-Screen and wins by context.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **LIB-007** | Pick / Reject / Unflag flags        | FR-META-003 | ✅     | P/X/U, filters incl. hide-rejected. **Permanent delete from disk** — deletes original + `.lumen.json`/`.xmp` sidecars after explicit confirmation, dropping the record only once the file is gone. [`src/features/catalog/api/delete-images.ts`](../src/features/catalog/api/delete-images.ts)                                                                                                                                                                                                                                                                                                                                                  |
| **LIB-008** | EXIF & metadata panel               | FR-META-004 | ✅     | Full EXIF display incl. GPS row; editable Title/Caption/Copyright and Location (decimal degrees; overrides `exif.gps` without destroying it).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **LIB-009** | Collections & smart collections     | FR-CAT-003  | ✅     | Collections CRUD + membership; rule engine over rating/label/flag/ISO/aperture/focal/camera/lens/keyword/fileName/isRaw/processed × eq/neq/gt/gte/lt/lte/contains, match all/any; seeded defaults (Picks, 4+ Stars, High ISO, Edited). Drag-to-reorder ⏳.                                                                                                                                                                                                                                                                                                                                                                                      |
| **LIB-010** | Hierarchical keywords               | FR-META-005 | ✅     | `a/b/c` paths; collapsible sidebar keyword tree with counts and click-to-filter; catalog auto-suggest in the metadata panel; chips show leaf + full path. Predefined keyword sets ⏳.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **LIB-011** | Full-text search                    | FR-META-004 | ✅     | Search across name/keywords/camera/lens/title/caption.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **LIB-012** | Compare & survey                    | FR-CAT-005  | ✅     | Side-by-side compare for 2–4 selected with survey-style elimination, plus **Overlay mode** for 2 images (opacity blend slider + draggable split-reveal divider).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

### 3.2 Develop (`DEV`)

All edits are non-destructive; parameters live in the project DB; JSON/XMP
sidecars are written next to originals in directory mode. The per-frame pipeline
is `GEOMETRY → ADJUST → MASK×N → BLUR → FINISH` on WebGL2 with a CPU fallback
([`src/features/image-processing/lib/engine/webgl-renderer.ts`](../src/features/image-processing/lib/engine/webgl-renderer.ts)).

| ID          | Requirement                           | Maps to                | Status | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------- | ------------------------------------- | ---------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DEV-001** | Light                                 | L3.1 / FR-AI-001,003   | ✅     | Exposure (−5…+5 EV), Contrast, Highlights, Shadows, Whites, Blacks. RGB+Luma histogram with clipping indicators and drag-to-adjust zones (Blacks/Shadows/Exposure/Highlights/Whites). Before/After (`\`). **Auto** = instant histogram heuristic followed by an on-device **AI Refine** pass (Auto-Enhance CNN, own undo step "AI Refine") — see DEV-018.                                                                                                                                                                                                                                                                                                                                                      |
| **DEV-002** | Color & white balance                 | L3.1                   | ✅     | Temp (2000–50000K, Planckian-locus gains) / Tint / Vibrance (skin-tone protected) / Saturation. **Auto WB** is still the gray-world estimator (🟡 vs FR-AI-003); the Auto-Enhance CNN's temp/tint output only enters via the Light panel's Auto/AI Refine.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **DEV-003** | Color Grading (3-way wheels)          | L3.2                   | ✅     | Shadows/Midtones/Highlights hue+sat with per-zone luminance, blending & balance. Split-toning legacy mode folded into the wheels.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **DEV-004** | HSL mixer & B&W                       | L3.2                   | ✅     | 8 color ranges × H/S/L; B&W mode with per-color luminance.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **DEV-005** | LUT import                            | L3.2                   | ✅     | `.cube` / `.3dl` → WebGL 3D texture, with intensity.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **DEV-006** | Effects                               | L3.3                   | ✅     | Clarity (blur-based midtone unsharp), Dehaze (approximate), Vignette (amount/midpoint/feather/**roundness spanning −100…+100**), procedural Grain (amount/size/roughness).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **DEV-007** | Detail — sharpen & noise reduction    | L3.3                   | ✅     | Sharpen (amount/radius/**detail**/masking); NR luminance/**luminance detail**/**luminance contrast**/color/**color detail** — every Detail slider drives a distinct shader term (IMPLEMENTATION_STATUS §5c.1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **DEV-008** | Optics                                | L3.4                   | 🟡     | Manual distortion, CA red/blue, **Defringe** (purple/green fringe → desaturation), **Vignetting Correction** (amount + midpoint, keyed to source position so a cropped corner is still lifted). Lens-profile auto-correction ⏳ (needs a lens-profile database).                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **DEV-009** | Geometry & transform                  | L3.4                   | ✅     | Keystone vertical/horizontal, rotate ±45°, flip H/V, scale/offset/aspect — all in the GPU geometry pass.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **DEV-010** | Upright                               | L3.4 / FR-AI-006       | 🟡     | **Auto/Level ✅** (algorithmic horizon detection — Sobel + orientation histogram + confidence). **Guided ✅** — draw 2–4 lines, a vanishing-point solve maps onto the keystone uniforms ([`src/features/develop/crop/lib/guided-upright.ts`](../src/features/develop/crop/lib/guided-upright.ts)). Full auto-perspective ⏳.                                                                                                                                                                                                                                                                                                                                                                                   |
| **DEV-011** | Crop & overlay guides                 | L3.7                   | ✅     | Interactive crop with handles, angle, straighten, constrain toggle; applied in the GPU pass and at export. All six overlay guides (thirds, golden ratio, diagonal, triangle, grid, center cross) via pure `cropGuideLines`; aspect presets incl. 21:9 and 1:2.39 and custom.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **DEV-012** | Local masks (brush/linear/radial)     | L3.5                   | ✅     | Brush (size/feather/flow/erase, airbrush stamping), Linear & Radial gradients with draggable gizmos; per-mask Light & Color + density + invert; red overlay; up to 8 masks (`MAX_MASKS_PER_IMAGE`). **Compound masks (Add/Subtract/Intersect) ✅** via per-mask `combineMode`. Radial masks are **rotatable** (on-canvas handle + Angle slider); brush **Feather** genuinely softens the stroke edge (overlay and applied effect); the red overlay follows the Masking panel being open and hides while scrubbing a slider.                                                                                                                                                                                    |
| **DEV-013** | AI masking (on-device)                | L3.5 / FR-AI-002       | ✅     | **Subject & Background ✅**, fully automatic (no click needed) — PicoDet-S (Apache-2.0) detects a person, then U²-Net (Apache-2.0) segments that region (or the whole photo if none is found), both through `AISessionManager` on `onnxruntime-web` (wasm EP, threads via COOP/COEP, Cache Storage for offline); masks rasterized to PNG, uploaded as GPU textures, exported with the image. Select Sky has been removed.                                                                                                                                                                                                                                                                                      |
| **DEV-014** | Healing, Clone & Red Eye              | L3.6                   | ✅     | Clone stamp + heal (mean-color-matched patch, feather/opacity, draggable source/dest, baked pre-pipeline). **Red Eye Removal** (Shift+Q) — circle marks _where_, red pupil detected per-pixel within it. True content-aware fill (texture synthesis) ⏳.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **DEV-015** | Presets & partial presets             | FR-PRE-001/002         | ✅     | Create from current edit (panel selection), folders, built-in pack (5), JSON import/export, `.lrtemplate` / `.xmp` import (best-effort crs:* mapping). Partial capture merges onto existing settings. Hover-preview thumbnails ✅ (presets and history).                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **DEV-016** | Sync, Auto-Sync & Match Exposures     | FR-PRE-003             | ✅     | Selective sync (choose panels; crop/retouch/geometry excluded by default) from grid & filmstrip. **Auto-Sync** toggle (narrowed to touched panels; not persisted across sessions). **Match Total Exposures** offsets by metered-brightness delta `log2(t·ISO/N²)`, clamped, skipping photos lacking shutter/aperture/ISO.                                                                                                                                                                                                                                                                                                                                                                                      |
| **DEV-017** | XMP sidecars                          | Phase 3                | ✅     | Writes Lightroom-compatible `.xmp` (crs:* mapping) plus `.lumen.json` next to originals in directory mode ([`src/features/presets/api/xmp.ts`](../src/features/presets/api/xmp.ts)). Unmapped crs keys are dropped (not round-tripped); sidecars are not yet read back at import.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **DEV-018** | Auto-enhance                          | FR-AI-001              | ✅     | Two stages behind the Light panel's Auto button. (1) Histogram-statistics heuristic (exposure/contrast/tone endpoints/vibrance/WB) — instant. (2) **AI Refine (v1.3.0)**: `auto-enhance-cnn.onnx` (MobileNetV3-Small, 10 Light/Color outputs, fp16 ≈ 2.5MB, trained through a differentiable port of the app's own shader on MIT-Adobe FiveK — `training/auto-enhance-cnn/`) tweens the same sliders ≈400ms and commits a separate "AI Refine" history entry. Never throws: a missing model or failed inference leaves the heuristic result. Model quality is modest and the shipped checkpoint pre-dates the training fixes, not yet re-run (see `training/auto-enhance-cnn/EVALUATION_AND_IMPROVEMENTS.md`). |
| **DEV-019** | AI noise reduction / super-resolution | FR-AI-004/005          | ✅     | Complete tiled-inference runner (`runTiledImageModel`: tile grid + seam blending + progress + `ModelMissingError`) and Detail-panel controls, applied at export. **Models bundled** (`superres-x4.onnx`, `denoise.onnx` in `public/models/`); driven from the right-click ▸ Enhancement dialog (RAW-only, batch-capable) which bakes one op into a best-effort `.DNG`.                                                                                                                                                                                                                                                                                                                                         |
| **DEV-020** | History & snapshots                   | FR-HIS-001/002/003/004 | ✅     | Labeled linear history (committed on slider release, capped 200), click-to-jump, persisted per image. Full-stack undo/redo incl. masks (Cmd/Ctrl+Z / +Shift+Z). Named snapshots (restore recorded as a history event, delete). Reset All / per-panel / crop / masks. Before/after thumbnails in the history list ⏳.                                                                                                                                                                                                                                                                                                                                                                                           |

### 3.3 Export (`EXP`)

Render + encode run in a dedicated Web Worker
([`src/features/export/api/export-worker.ts`](../src/features/export/api/export-worker.ts),
compute body in [`src/features/export/api/export-render.ts`](../src/features/export/api/export-render.ts))
with an in-process fallback for browsers lacking OffscreenCanvas-WebGL2.

| ID          | Requirement                 | Maps to    | Status | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------- | --------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **EXP-001** | Output formats              | FR-EXP-001 | 🟡     | JPEG (quality), PNG, TIFF (via UTIF). **DNG export of applied edits deliberately deferred** (non-linear display-referred pipeline; IMPLEMENTATION_STATUS §5d.5). The only DNG output is the Enhancement dialog's best-effort 16-bit `.dng` container (§5e).                                                                                                                                                                                                        |
| **EXP-002** | 8- / 16-bit depth           | FR-EXP-001 | ✅     | 8- or 16-bit PNG & TIFF; 16-bit reads the float render target directly (PNG via native `CompressionStream`, TIFF via a hand-written 16-bit IFD), degrading cleanly to 8-bit where unsupported. Encoders: [`src/helpers/image-encoders/png16.ts`](../src/helpers/image-encoders/png16.ts), [`src/helpers/image-encoders/tiff16.ts`](../src/helpers/image-encoders/tiff16.ts).                                                                                       |
| **EXP-003** | Resize                      | FR-EXP-002 | ✅     | Original / long edge / short edge / width / height / megapixels; no implicit upscaling.                                                                                                                                                                                                                                                                                                                                                                            |
| **EXP-004** | Output resolution (PPI)     | FR-EXP-002 | ✅     | 72–600 PPI written into the file — JFIF density (JPEG), `pHYs` (PNG), XResolution/YResolution IFD (TIFF).                                                                                                                                                                                                                                                                                                                                                          |
| **EXP-005** | Output sharpening           | FR-EXP-002 | ✅     | Screen / Matte / Glossy as sharpen offsets.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **EXP-006** | Watermark                   | FR-EXP-002 | ✅     | Text watermark (position/opacity/scale) and **graphic/logo watermark** (`WatermarkSettings.kind: 'text'\|'image'`, logo persisted in project storage, width = Size% of output, aspect preserved) — IMPLEMENTATION_STATUS §5b.2.                                                                                                                                                                                                                                    |
| **EXP-007** | Filename templates          | FR-EXP-002 | ✅     | `{OriginalName}` / `{Sequence}` / `{Date}`.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **EXP-008** | Metadata & color management | FR-EXP-002 | ✅     | **EXIF for every format**: JPEG→JPEG splices the original APP1; other sources/formats get EXIF synthesized by `helpers/exif-parser/exif-writer.ts` (JPEG APP1, PNG `eXIf`, TIFF IFD tags); "Copyright only" strips camera/exposure/GPS. **Color management**: sRGB / Adobe RGB (1998) / Display P3 are converted with a primaries matrix + gamma (`features/export/api/color-convert.ts`) and the ICC profile is embedded (`helpers/image-encoders/icc-embed.ts`). |
| **EXP-009** | Batch export queue          | FR-EXP-003 | ✅     | Sequential queue with progress + **ETA** (running mean over completed photos), cancel, per-file error report, export presets in the project DB. Destination chosen once per batch: Choose folder… (remembered), Same as source (folder-bound, lands next to each original keeping subfolders), or Downloads. Runs in the export Web Worker so a large batch does not freeze the tab.                                                                               |
| **EXP-010** | Quick export                | FR-EXP-004 | ✅     | Ctrl/Cmd+Shift+E opens export with last-used, persisted settings.                                                                                                                                                                                                                                                                                                                                                                                                  |

### 3.4 Platform (`PLAT`)

| ID           | Requirement                        | Maps to           | Status | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------ | ---------------------------------- | ----------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PLAT-001** | Installable PWA + offline          | FR-SYS-001        | ✅     | `vite-plugin-pwa`: manifest + icons, precached app shell + fonts, autoUpdate SW, offline-capable after first load; bundled AI model cached for offline. Push notifications ⏳.                                                                                                                                                                                                                                                                                            |
| **PLAT-002** | File system access                 | FR-SYS-002        | ✅     | FS Access API with persisted handles + permission re-request; missing-file detection on open; `.lumen.json` sidecars on demand in directory mode; graceful fallback everywhere else.                                                                                                                                                                                                                                                                                      |
| **PLAT-003** | Themes (light/dark only)           | FR-SYS-005        | ✅     | Light/Dark only (System dropped by user decision; legacy `'system'` migrates to OS preference on load); pre-paint script kills the dark-mode flash; full token coverage both modes.                                                                                                                                                                                                                                                                                       |
| **PLAT-004** | Accent colors                      | UID §14.4         | ✅     | Five selectable accents re-tint `--selection` (selection rings, active sidebar row, drop targets) via `[data-accent]`; `--primary` stays sodium amber so primary actions keep the brand. Tokens in [`src/app/styles/tokens.css`](../src/app/styles/tokens.css).                                                                                                                                                                                                           |
| **PLAT-005** | Interface density                  | UID §14.4         | ✅     | Compact/Normal via a rem-scale change (root 16→15px, body 14→13px), moving spacing, control heights and type together.                                                                                                                                                                                                                                                                                                                                                    |
| **PLAT-006** | Keyboard shortcuts                 | FR-SYS-003        | ✅     | Lightroom-style, context-aware map (G/D/E/F/L, 1–5, 6–0, P/X/U, `\`, R/Q/Shift+Q/K/M/Shift+M, zoom `+`/`-`/`=`, arrows, Cmd+Z/A/Shift+E). Customization UI ✅ (rebinder in the shortcuts dialog, persisted overrides).                                                                                                                                                                                                                                                    |
| **PLAT-007** | Touch & gesture support            | FR-SYS-004        | ✅     | Pinch zoom, pan, double-tap fit/100%, swipe prev/next, two-finger rotate-view peek, edge-swipe drawer, long-press quick-rating (stars/labels/flags at the press point), bottom-sheet tool panels, safe-area insets, ≥44px targets on mobile.                                                                                                                                                                                                                              |
| **PLAT-008** | Storage & persistence              | §6                | ✅     | OPFS with IndexedDB fallback; atomic DB writes with `.bak` recovery; debounced autosave (1s) + `beforeunload` flush; `navigator.storage.persist()` requested; catalog sharding at scale (500-image chunks, unchanged-chunk skip, cross-session stale-chunk GC). Persistence keys remain `lumen-*` by design.                                                                                                                                                              |
| **PLAT-009** | Security & CSP                     | FR-SYS-004 / §5.4 | ✅     | Zero network calls for image data; COOP/COEP + X-Frame-Options/nosniff/Referrer-Policy/Permissions-Policy/HSTS configured in dev + preview (`vite.config.ts`) **and production (`firebase.json`)**. Strict CSP ships as a build-time `<meta http-equiv>` tag; no inline scripts (pre-paint resolver moved to `/theme-init.js`). See the worker-CSP caveat in README ▸ Deployment (a blanket `/*` CSP header silently breaks RAW decoding) and [SECURITY.md](SECURITY.md). |
| **PLAT-010** | Reliability & graceful degradation | §5.5              | ✅     | GPU→CPU renderer fallback, OPFS→IndexedDB fallback, atomic writes with `.bak` recovery. If WebGL2 is unavailable the app degrades to a CPU preview of the core adjustments.                                                                                                                                                                                                                                                                                               |

---

## 4. Non-Functional Requirements

### 4.1 Performance budgets

Measured on the shipped build (Chromium, production unless noted), consistent
with IMPLEMENTATION_STATUS §1 and the PRD §5.1 targets.

| Metric                       | Target (PRD)                 | Measured                                                                                    | Status |
| ---------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------- | ------ |
| Entry chunk (gzip)           | under TDD §12.5 budget       | **32KB gzip** (105KB raw, from 764KB) via route splitting + lazy ORT/exifreader/UTIF/engine | ✅     |
| Largest Contentful Paint     | FCP < 1.5s                   | **LCP 807ms**                                                                               | ✅     |
| Cumulative Layout Shift      | —                            | **CLS 0.00**                                                                                | ✅     |
| Time to Interactive          | < 3.0s                       | Lighthouse targets met                                                                      | ✅     |
| Edit parameter response      | < 16ms (60fps)               | WebGL2 multi-pass, rAF-coalesced, program cache                                             | ✅     |
| RAW decode to preview (24MP) | < 2s                         | Import via embedded JPEG (fast); full demosaic ~3.7s at 26MP                                | 🟡     |
| **10k-image catalog open**   | < 3s                         | **337ms** (dev build); ~44 grid DOM nodes of 10,008 rendered (virtualized); 68MB JS heap    | ✅     |
| Catalog save (10k)           | —                            | 103ms full / 78ms incremental (sharded)                                                     | ✅     |
| Memory usage                 | < 2GB desktop / < 1GB mobile | 68MB JS heap at 10k                                                                         | ✅     |

WebGPU is deliberately deferred: WebGL2 already meets the sub-16ms preview and
LCP/TTI targets, so a WGSL port has no driving metric. The `VITE_ENABLE_WEBGPU`
flag and single-renderer-class seam remain for a future port.

### 4.2 Accessibility

- **WCAG 2.1 Level AA**, both themes. Lighthouse **Accessibility 100** /
  **Best Practices 100**. Contrast is baked into the palette — `--muted-foreground`
  and `--ring` were tuned, not defaulted; amber always carries dark text.
- Radix primitives (focus traps, ARIA), keyboard-navigable panels, always-visible
  cyan `:focus-visible` ring (a different hue from the amber selection, so both
  read at once), skip link, labeled form fields, `aria-live` status region, strict
  `jsx-a11y` lint clean.
- **Never color alone** — selection is a ring (shape) plus tint; the save
  indicator pairs a dot with text.
- `prefers-reduced-motion` honored fully — CSS animations via a global `@media`
  block, framer-motion via `<MotionConfig reducedMotion="user">`.
- Minimum touch target ≥ 44×44px on mobile.
- A manual screen-reader pass is still recommended before public release.

### 4.3 Privacy

- **Zero network requests carry image data.** Decoding, editing, AI (when
  enabled) and export all run in-browser.
- Originals stay in the user's own folder (directory mode) or in OPFS (fallback);
  edits live in the per-project JSON DB with `.bak` recovery; thumbnails/previews
  are cached JPEG blobs.
- No user tracking, no analytics.
- The bundled AI model is served same-origin and cached in Cache Storage for
  offline; no CDN fetch of image data.

### 4.4 Security

- Strict Content-Security-Policy shipped as a build-time `<meta http-equiv>` tag
  (the only delivery that travels with a static bundle); **no inline scripts**.
- COOP/COEP cross-origin isolation configured for the WASM/threads path
  (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy:
require-corp`) in dev/preview (`vite.config.ts`) **and in production
  (`firebase.json`)**, which also ships `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy`, and HSTS.
- **Deployment caveat:** a blanket `/*` CSP header silently breaks RAW decoding
  (a worker takes its CSP from its own response headers, and libraw's Emscripten
  glue needs `new Function`); scope the CSP to HTML documents only —
  `firebase.json` therefore keeps a CSP off `source: "**"`. See
  README ▸ Deployment and [SECURITY.md](SECURITY.md).

### 4.5 Browser support matrix

| Browser                | Catalog folder binding     | Editing   | PWA                   |
| ---------------------- | -------------------------- | --------- | --------------------- |
| Chrome / Edge 120+     | ✅ File System Access      | ✅ WebGL2 | ✅                    |
| Firefox 121+           | 🟡 import-copy (OPFS) mode | ✅ WebGL2 | ✅                    |
| Safari 17+ (macOS/iOS) | 🟡 import-copy (OPFS) mode | ✅ WebGL2 | ✅ Add to Home Screen |

If neither WebGPU nor WebGL2 is available, the app degrades to a CPU preview of the core
adjustments. Some Safari builds lack OffscreenCanvas-WebGL2; export falls back to
the in-process encoder path identically.

### 4.6 Testing status

| Area              | Status | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests        | 🟡     | **~200 unit tests across 28 files** (static count of `it(` cases in `src/**`) (color math, LUT parser, crop math, smart rules, settings utils, auto-enhance + CNN output decoding, pHash, horizon detection, XMP round-trip, tile math, keyword tree, crop-guide geometry, red-eye detection, exposure matching, coordinate parsing, draft-safe cloning, render signature, 16-bit PNG/TIFF byte layout, guided-upright solver, directory-DB round-trip & `.bak` recovery). |
| E2E               | 🟡     | Playwright smoke spec (import → edit → export).                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Visual regression | ⏳     | Not started.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

---

## 5. Non-Goals & Out of Scope

The following are explicitly **not** in scope for this build. Several are honest
deferrals recorded in IMPLEMENTATION_STATUS §3–§5d; they are listed so the spec
does not over-promise.

1. **No server, cloud or account.** No uploads, no cloud processing, no
   sync-to-cloud, no collaboration backend, no subscription. Sharing is
   file-based (export presets/sidecars/ZIP).
2. **No DNG export of applied edits.** "Linear DNG with applied edits" is
   incoherent for a non-linear display-referred pipeline and needs camera
   color-matrix / TIFF-EP color science the app does not have; cut from P0
   (§5d.5). Only the Enhancement dialog writes a best-effort `.dng` container.
3. **Color management is matrix-based, not Little-CMS.** sRGB / Adobe RGB /
   Display P3 are all D65, so export converts with a primaries matrix + gamma and
   embeds the ICC profile; no arbitrary/CMYK profiles, no soft-proofing (EXP-008).
4. **No AI Auto White Balance model.** The Color panel's Auto WB is gray-world;
   the Auto-Enhance CNN only refines through the Light panel's Auto (DEV-002/018).
5. **AI models are bundled but heavy.** `denoise.onnx` (≈29MB) is a CPU-WASM
   model and noticeably slower per tile than super-resolution (DEV-019).
6. **No lens-profile database.** Optics correction is manual + defringe +
   vignetting; auto lens-profile correction is deferred (DEV-008).
7. **No full auto-perspective Upright** (Auto/Level and Guided ship; "Full" does
   not — DEV-010).
8. **No color-range / luminance-range / depth-range masks.** Compound masks
   ship (DEV-012); the Refine/Smooth panel controls were removed in v1.1.0 (the
   dormant `refineExpand`/`refineSmooth` fields remain in the model/shaders).
   AI masking is Subject/Background only — Select Sky was removed (DEV-013).
9. **No content-aware fill** (texture-synthesis heal) — heal is mean-color patch
   matching (DEV-014).
10. **No true "System" theme** — Light/Dark only, by product decision; no
    high-contrast theme (PLAT-003).
11. **No push notifications and no XMP read-back at import** (planned, not
    started).
12. **No 100MP+ texture streaming/tiling** — deferred until a driving metric
    appears (§4.1). (A WebGPU backend ships alongside WebGL2; Settings ▸
    Performance ▸ GPU rendering.)
13. **Not native.** Browser-only PWA — no Electron, no native desktop/mobile app.
14. **Not pixel-parity with Adobe.** Tone/dehaze/clarity/NR are deliberate
    perceptual approximations tuned for monotonic, artifact-free behavior, not
    Adobe-parity (§3.1 Known Simplifications).

---

_End of Product & Functional Specification._
