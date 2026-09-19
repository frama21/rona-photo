# LUMEN — System Architecture

**Status:** Reference · **Scope:** the whole client-side application · **Audience:** contributors

LUMEN is a fully client-side, browser-based Lightroom alternative: a RAW-aware catalog, a non-destructive WebGL2 Develop pipeline, and an offline-first PWA. It ships as a static bundle, runs entirely in the browser, and never sends a user's photos over the network. This document is the map of how the pieces fit together and why they are shaped the way they are.

> **Naming note.** The product is **LUMEN** end-to-end — the visible brand and every persistence identifier (`localStorage`, IndexedDB databases, on-disk database and sidecar filenames, the shard marker, the WebGL `LumenRenderer` class) all share the `lumen` stem. §7 lists them and covers migrating data written by a build that predates the rename.

---

## Table of contents

1. [Overview & goals](#1-overview--goals)
2. [Feature-Sliced Design](#2-feature-sliced-design)
3. [Application shell & boot](#3-application-shell--boot)
4. [State — the Zustand store](#4-state--the-zustand-store)
5. [Render pipeline](#5-render-pipeline)
6. [Storage](#6-storage)
7. [Naming & storage identifiers](#7-naming--storage-identifiers)
8. [Security & delivery](#8-security--delivery)

---

## 1. Overview & goals

LUMEN is built around four non-negotiable properties. Every architectural decision in this document traces back to one of them.

| Goal                | What it means                                                                   | How the architecture delivers it                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Client-only**     | No server, no backend, no accounts. The app is a static bundle of HTML/JS/WASM. | Decoding (`libraw-wasm`), editing (WebGL2), AI (`onnxruntime-web`), and export all run in-browser. `connect-src 'self'` in the CSP forbids network egress of image data.     |
| **Offline**         | Works with no connection after the first load; installable.                     | `vite-plugin-pwa` + Workbox precache the app shell (incl. self-hosted `woff2` fonts); WASM/ONNX assets are runtime-cached on first use (`vite.config.ts`).                   |
| **Non-destructive** | Originals are never modified. Every edit is a parameter, replayable.            | Edits live as an `EditSettings` object in a per-project JSON database; the render pipeline recomputes pixels from the original on every frame. Export renders to a new file. |
| **Private**         | Photos never leave the device.                                                  | Originals stay in the user's own folder (File System Access) or in the browser's Origin Private File System. No telemetry; `index.html` even carries `noindex, nofollow`.    |

The technology stack is React 19 + TypeScript (strict) + Vite 8 + Tailwind CSS v4 + Zustand 5 (immer + persist) + Radix + framer-motion, with `libraw-wasm` for RAW decoding and `onnxruntime-web` for on-device AI. The codebase is organized as **Feature-Sliced Design** with import boundaries enforced by `eslint-plugin-boundaries`.

---

## 2. Feature-Sliced Design

The `src/` tree is split into seven layers. Each layer may only import from layers strictly _below_ it, which keeps the dependency graph acyclic and the app-specific logic out of the shared foundation.

### 2.1 The seven layers

| Layer        | Path            | Responsibility                                                                                                                                                                                                                                         |
| ------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **app**      | `src/app/`      | Bootstrap, providers, the Zustand store (catalog/editor/ui/status slices), global styles. The only layer that composes everything.                                                                                                                     |
| **pages**    | `src/pages/`    | Thin route-level composition — `welcome`, `library`, `develop`, `settings`.                                                                                                                                                                            |
| **widgets**  | `src/widgets/`  | Composite UI sections — `top-navbar`, `image-grid`, `filmstrip`, `image-viewer`, `adjustment-panel`, `masking-panel`, `histogram`, `export-dialog`, `import-dialog`, `compare-view`, `catalog-sidebar`, and more.                                      |
| **features** | `src/features/` | Business capabilities — `catalog`, `image-processing` (the WebGL2/WebGPU engine), `masking`, `presets`, `history`, `export`, `ai-enhance` (Auto-Enhance CNN, AI denoise/super-res), `shortcuts`, `crop-transform`, `photo-actions`, `rating-labeling`. |
| **entities** | `src/entities/` | Domain models and their pure helpers — `adjustment` (`EditSettings`), `image`, `project`, `mask`, `preset`.                                                                                                                                            |
| **shared**   | `src/shared/`   | Framework-agnostic foundation — the Radix+Tailwind UI kit (`shared/ui`), storage clients (`shared/api`), config (`shared/config`), utilities (`shared/lib`), global types.                                                                             |
| **helpers**  | `src/helpers/`  | Cross-cutting, feature-independent utilities — `image-decoders`, `image-encoders`, `exif-parser`.                                                                                                                                                      |

### 2.2 Dependency direction

The allowed import edges (top may import bottom, never the reverse):

```
app     → pages, widgets, features, entities, shared, helpers
pages   → widgets, features, entities, shared, helpers
widgets → features, entities, shared, helpers
features→ entities, shared, helpers
entities→ shared, helpers
shared  → shared (leaf; no upward imports)
helpers → shared
```

Each slice exposes a public API via its `index.ts` barrel; internal modules (`lib/`, `model/`, `api/`, `ui/` sub-files) are not imported across slice boundaries. For example, `App.tsx` imports `WelcomePage` from `@pages/welcome` and `useGlobalShortcuts` from `@features/shortcuts` — never a deep path into either.

### 2.3 Enforcement

`eslint-plugin-boundaries` classifies every file by its layer (from the `src/<layer>/` path) and rejects a disallowed import at lint time, so the diagram above is a compile-gate, not a convention. Path aliases in `vite.config.ts` — `@app`, `@pages`, `@widgets`, `@features`, `@entities`, `@shared`, `@helpers`, plus `@/` for `src/` — give each layer a stable import prefix that the boundary rules key off.

### 2.4 The `src/` tree

```
src/
├── app/                     # bootstrap, providers, store, styles
│   ├── main.tsx             # createRoot + StrictMode entry
│   ├── App.tsx              # provider tree + routing switch
│   ├── init.ts              # storage init, beforeunload flush, SW register
│   ├── providers/           # ThemeProvider, ErrorBoundary
│   ├── store/               # Zustand store
│   │   ├── index.ts         #   create() + middleware wiring
│   │   ├── types.ts         #   AppStore + slice interfaces
│   │   ├── db-sync.ts       #   debounced project persistence
│   │   └── slices/          #   catalog / editor / ui / status
│   └── styles/              # globals.css, design tokens
├── pages/                   # welcome, library, develop, settings
├── widgets/                 # navbar, grid, filmstrip, viewer, panels, dialogs…
├── features/                # catalog, image-processing, masking, presets,
│                            # history, export, ai-enhance, shortcuts,
│                            # crop-transform, photo-actions, rating-labeling
│   └── image-processing/lib/engine/   # renderer (interface), webgl-renderer,
│                                      # webgpu-renderer, shaders, cpu-renderer,
│                                      # retouch, lut, crop-math, histogram…
├── entities/                # adjustment, image, project, mask, preset
├── shared/                  # ui/ (Radix+Tailwind kit), api/ (storage),
│                            # config/ (constants), lib/ (utils), types/
└── helpers/                 # image-decoders, image-encoders, exif-parser
```

---

## 3. Application shell & boot

Boot is a deliberately staged sequence designed to paint something branded and correctly-themed _before_ the JS bundle arrives, then hand off to React.

### 3.1 `index.html` boot preloader

`index.html` ships a pure-CSS splash inside `#root`: the LUMEN iris mark, wordmark, and an animated progress meter, all styled by a `<style>` block in `<head>`. It uses no inline `<script>` (the shipped CSP forbids inline script), but `style-src` permits `'unsafe-inline'`, so the splash paints instantly at first paint — before the bundle downloads. When React's `createRoot` renders, it replaces `#root`'s children, so the splash removes itself. Keyframes are defined in the head `<style>` because `globals.css` has not loaded at first paint, and the splash honours `prefers-reduced-motion`.

### 3.2 `public/theme-init.js` — pre-paint, flash-free, dark-first

A plain, render-blocking `<script src="/theme-init.js">` in `<head>` (not a module, not `defer` — either would run _after_ first paint, which is the flash it exists to prevent). It:

- reads `localStorage['lumen-store']`, pulls `state.ui`, and resolves the theme;
- LUMEN is **dark-first** and offers only light/dark: dark unless the user explicitly chose light (`theme !== 'light'` → dark), so legacy `'system'` and an absent value both resolve to dark, matching the store default and `normalizeTheme()`;
- applies `.dark` on `<html>`, plus `data-accent` and `data-density` datasets, so panels don't jump when `ThemeProvider` re-applies them after hydration.

It lives in `/public` (not inline) precisely because the CSP's `script-src 'self'` has no `'unsafe-inline'` — an inline block would be blocked.

### 3.3 `main.tsx` — fonts and mount

`src/app/main.tsx` imports three self-hosted variable fonts (`@fontsource-variable/inter`, `space-grotesk`, `jetbrains-mono`) — **weight axis only**, no italic/optical subsets, to keep the offline font cache lean and satisfy `font-src 'self'`. It imports `globals.css`, calls `initApp()`, then mounts `<App/>` in `<StrictMode>` via `createRoot`.

`initApp()` (`src/app/init.ts`) initializes storage (`initStorage()`), registers a `beforeunload` listener that calls `flushProjectSave()` to commit any pending project write, and — in production only — dynamically imports `virtual:pwa-register` and registers the service worker.

### 3.4 `App.tsx` — provider tree and routing

`App.tsx` composes the provider stack outside-in:

```
GlobalErrorBoundary → ThemeProvider → MotionConfig(reducedMotion="user") → TooltipProvider → app shell
```

`MotionConfig reducedMotion="user"` makes framer-motion honour `prefers-reduced-motion` for JS-driven animation (e.g. toasts), which the CSS `@media` block alone would miss. The shell also hosts the `SkipLink`, the `Toaster`, and a `LightsOutLayer` (the Lightroom-style dim mode toggled with `L`).

**Routing** is state-driven, not URL-driven: there is no router. `CurrentPage` selects from `ui.view` and `catalog.projectId`:

- no project, or `view === 'welcome'` → `WelcomePage` (eager);
- `view === 'develop'` → `DevelopPage`, else `LibraryPage`.

**Route-level code splitting:** `LibraryPage` and `DevelopPage` are `React.lazy` imports wrapped in `<Suspense>` with a `RouteLoader` fallback, so the heavy Library (grid, virtualization) and Develop (engine, panels) trees load on demand; `WelcomePage` stays eager for a fast first interaction.

---

## 4. State — the Zustand store

There is one global store, created in `src/app/store/index.ts` with `create<AppStore>()`. Its type is the union of four slice interfaces (`src/app/store/types.ts`).

### 4.1 Middleware order

```ts
devtools(
  persist(
    immer((set, get, api) => ({
      catalog: createCatalogSlice(...),
      editor:  createEditorSlice(...),
      ui:      createUISlice(...),
      status:  createStatusSlice(...),
    })),
    { name: 'lumen-store', partialize, merge }
  ),
  { name: 'lumen' }
)
```

- **immer** (innermost) lets each slice mutate a draft (`s.ui.theme = ...`) while producing immutable updates.
- **persist** wraps immer, so only the state persist chooses to write is serialized to `localStorage['lumen-store']`.
- **devtools** (outermost) exposes the store under the name `lumen`.

### 4.2 The four slices

| Slice       | Creator              | Concern                                                                                                                                                                                                                                                                                                         |
| ----------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **catalog** | `createCatalogSlice` | The project: `projectId`, images, collections & smart collections, presets/export presets, selection, filter, sort, catalog `view`, `gridThumbSize`, and `thumbSigs` (which thumbnail generation exists on disk, kept _out_ of the `images` array so a regeneration doesn't force ~44 grid cells to re-render). |
| **editor**  | `createEditorSlice`  | The Develop session: active image, `editSettings`, masks, history/undo-redo, snapshots, zoom/pan, `renderVersion`, `beforeAfter`, active tool/panel.                                                                                                                                                            |
| **ui**      | `createUISlice`      | Appearance and layout: `theme`, `accentColor`, `density`, panel/sidebar/filmstrip visibility, `openPanels`, dialogs, `lightsOut`, plus transient mobile UI state.                                                                                                                                               |
| **status**  | `createStatusSlice`  | Ephemeral progress: `operations[]` (import/export/AI progress) and `dbSaveStatus` (`idle`/`saving`/`saved`/`error`).                                                                                                                                                                                            |

### 4.3 Persistence: transient vs persisted

`persist` uses `partialize` to write **only UI preferences plus one catalog field** to `localStorage`. Everything else is either transient or lives in the project database (§6), not in `localStorage`.

Persisted keys (from `store/index.ts`):

- `ui`: `theme`, `accentColor`, `density`, `defaultExportQuality`, `cropGuide`, `sidebarOpen`, `panelOpen`, `filmstripVisible`, `openPanels`
- `catalog`: `gridThumbSize`

Everything else is **transient** and rebuilt each session: the entire `editor` and `status` slices, all catalog _data_ (images, collections, presets — these load from the project DB), and transient UI such as `mobileSidebarOpen`, `mobileBottomSheet`, dialog-open flags, `settingsSection`, and `lightsOut` (deliberately never restored — a small screen should open on the photos, not a menu).

**`merge`** runs on hydration: it shallow-merges the persisted `ui`/`catalog` subsets over the current defaults, then normalizes the theme via `normalizeTheme()`. This is the migration path for the retired `'system'` theme — any value that isn't `'light'` resolves to `'dark'`, matching `theme-init.js` exactly so hydration never causes a light↔dark flash. The shipped preference defaults live in `DEFAULT_PREFERENCES` in `ui-slice.ts`, which "Reset to Defaults" replays.

Project data is **not** in `localStorage`; it is persisted separately and debounced by `db-sync.ts` (§6.3).

---

## 5. Render pipeline

The Develop viewer is driven by a multi-pass GPU engine behind a backend-agnostic `Renderer` interface (`engine/renderer.ts`). `createRenderer(canvas, preference)` is async and returns the **WebGL2** backend (`webgl-renderer.ts`, the `LumenRenderer` class) or the **WebGPU** backend (`webgpu-renderer.ts`, `WebGPURenderer`, a WGSL port of the same passes in `webgpu-shaders.ts`), chosen by `Settings ▸ Performance ▸ GPU rendering` (Auto / WebGL2 / WebGPU; Auto prefers WebGPU when an adapter exists and falls back to WebGL2 on any failure). The same factory serves the live preview, thumbnail regeneration and export. It is orchestrated by the React hook `useRenderPipeline` (`src/features/image-processing/lib/use-render-pipeline.ts`). Shader names below (`FRAG_*`) are the WebGL2 spelling; the WebGPU port mirrors each pass.

### 5.1 Pass order

```
source ─▶ GEOMETRY (crop · rotate · flip · keystone · distortion · CA)
       ─▶ ADJUST   (WB · exposure · tone · HSL · color grading · dehaze · B&W · LUT)
       ─▶ MASK×N   (per-mask local Light & Color, brush / linear / radial / AI;
                    compound groups first fold Add/Subtract/Intersect components
                    in a coverage pass — FRAG_COVERAGE)
       ─▶ BLUR     (half-res separable H+V gaussian, feeds clarity / NR)
       ─▶ FINISH   (clarity · sharpen · NR · vignette · grain) ─▶ screen / export
```

Each pass is its own fragment shader (`FRAG_GEOMETRY`, `FRAG_ADJUST`, `FRAG_MASK`, `FRAG_COVERAGE`, `FRAG_BLUR`, `FRAG_FINISH`, `FRAG_COPY` in `engine/shaders.ts`) drawn over a full-screen quad.

### 5.2 Float16 targets and resource pooling

The context is requested with `preserveDrawingBuffer: true` and no antialias. When `EXT_color_buffer_float` is available, intermediate targets are `RGBA16F` with `HALF_FLOAT` storage — a float pipeline that preserves highlight/shadow precision through the pass chain and feeds 16-bit export directly. If the extension is missing, targets degrade to `RGBA8`/`UNSIGNED_BYTE`.

Targets are pooled, not allocated per frame: **three full-resolution ping-pong targets** for GEOMETRY→ADJUST→MASK→FINISH, plus **two half-resolution targets** for the separable blur. A dedicated scratch texture unit (`SCRATCH_UNIT = 7`) is reserved for uploads so binding a brush/AI-mask texture mid-pass can't evict the source or ping-pong textures. AI mask bitmaps registered from `@features/masking` are converted to textures via an `OffscreenCanvas`.

### 5.3 The rAF loop in `useRenderPipeline`

The hook wires the store to the canvas:

1. **Renderer lifecycle** — a renderer is created (async, via `createRenderer`) when the `<canvas>` mounts and disposed on unmount; `gpuAvailable` reflects `renderer.isAvailable`.
2. **Bitmap load** — when `image.id` changes, `loadEditBitmap` fetches the edit-resolution bitmap; completion bumps `editor.renderVersion` to trigger a render.
3. **Coalesced render** — an effect keyed on `renderVersion`, `beforeAfter`, `activeTool`, `showMaskOverlay`, `activeMaskId`, and `loading` cancels any pending frame and schedules one via `requestAnimationFrame`. Inside the frame it computes cropped dimensions (`croppedDimensions`), resizes the canvas only when needed, lazily loads AI mask bitmaps, bakes retouch spots into the source texture (`applyRetouch`) only when the retouch key changes, uploads the LUT only when its key changes, then calls `renderer.render(editSettings, masks, options)`. The grain seed is derived from the image (`grainSeedFor`) so the preview, thumbnail regenerator, and export share one grain pattern (WYSIWYG).
4. **CPU fallback** — when neither WebGPU nor WebGL2 is available, it draws the (optionally cropped) bitmap with Canvas 2D and applies core adjustments via `applyAdjustmentsCPU` (`engine/cpu-renderer.ts`) — a reduced but functional preview.
5. **Histogram** — sampled throttled (~120 ms) from the _clean_, overlay-free render target (`renderer.sampleCleanOutput`), so painting a red mask overlay never skews the RGB histogram.

### 5.4 On-device AI (`features/ai-enhance`, `features/masking`)

All models are ONNX files in `public/models/`, run by `AISessionManager` (`features/ai-enhance/api/ai-session.ts`) on `onnxruntime-web` (wasm EP, worker-proxied), fetched lazily on first use and cached `CacheFirst` (see §8.3). No image data leaves the browser.

| Model                              | Used by                                                | Role                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `picodet-s.onnx` + `u2netp.onnx`   | `masking/api/ai-mask.ts`                               | Select Subject / Background: person detection, then segmentation of that crop (or the whole photo) into a soft coverage map                                                                                                                                                                                                                                                                          |
| `superres-x4.onnx`, `denoise.onnx` | `ai-enhance/api/ai-image-ops.ts`, `enhance-image.ts`   | Tiled inference (`runTiledImageModel`) behind the right-click ▸ Enhancement dialog; result baked into a best-effort `.dng`                                                                                                                                                                                                                                                                           |
| `auto-enhance-cnn.onnx`            | `ai-enhance/lib/auto-enhance-cnn.ts`, `LightPanel.tsx` | **Auto ▸ AI Refine**: after the instant histogram heuristic, a 224×224 MobileNetV3-Small regresses 10 Light/Color parameters; the result is tweened onto the sliders (~400 ms) and committed as its own history entry, `"AI Refine"`. Never throws — any failure leaves the heuristic result. Model output is untrusted: non-finite values are dropped and each value is clamped to its slider range |

The CNN is trained outside the app (`training/auto-enhance-cnn/`, PyTorch) through a differentiable port of the Light+Color shader, so the parameters it predicts drive the same transform at inference; only the exported `.onnx` crosses into `src/`. See [AUTO_ENHANCE_CNN_PROPOSAL.md](AUTO_ENHANCE_CNN_PROPOSAL.md).

---

## 6. Storage

All feature code goes through the storage facade `src/shared/api/storage.ts`; it never touches a backend directly. Two backends sit behind it, chosen once at startup.

### 6.1 Two persistence modes

**Directory mode (File System Access API)** — `src/shared/api/filesystem-api.ts`. The user picks a real folder (`showDirectoryPicker`, id `lumen-project`); LUMEN scans it for importable images and keeps the `FileSystemDirectoryHandle` in IndexedDB so the folder reconnects across sessions (re-prompting for permission on a user gesture via `ensureHandlePermission`). The project database is a single `.lumen-db.json` **written into the picked folder itself** (never sharded in this mode); optional `.lumen.json` (and Lightroom-compatible `.xmp`) sidecars can be written next to each original. Originals stay in the user's folder — LUMEN never copies them.

**OPFS / IndexedDB fallback** — `src/shared/api/opfs-client.ts` (primary) and `idb-client.ts` (fallback). Browsers without File System Access, or import-copy projects, store everything in the Origin Private File System. `initStorage()` probes OPFS writability (some browsers expose OPFS but not `createWritable`) and falls back to IndexedDB otherwise. OPFS layout per project:

```
/<projectId>/project-db.json
/<projectId>/thumbnails/{sm|md|lg}/<imageId>.jpg
/<projectId>/previews/preview/<imageId>.jpg
/<projectId>/originals/<imageId>.<ext>     (fallback-mode projects only)
```

The IndexedDB fallback uses two databases, `lumen-files` (files store) and `lumen-kv` (key-value store), keyed by joining the same path segments. A blob→object-URL cache (with concurrent-read de-duplication) backs `assetUrl`, so the grid mounting ~44 cells at once doesn't mint and orphan duplicate URLs.

### 6.2 Atomic writes and sharding

**Atomic writes.** Both backends write defensively so a crash mid-write is recoverable:

- Directory mode (`atomicWriteJSONInDirectory`): back up the current file to `<name>.bak`, then write the new content; File System Access commits on `close()` (a swap-file rename). A failed main write throws so the save is flagged `error`.
- OPFS (`atomicWriteJSON`): write `<name>.tmp`, copy the existing file to `<name>.bak`, write the main file, delete the `.tmp`. Reads (`readJSON` / `readJSONFromDirectory`) recover from the `.bak` if the main file is corrupt.

**Sharding at scale.** In OPFS/IDB mode, a catalog over `SHARD_THRESHOLD` (1000) images splits its `images` array into `images-NNN.json` chunks of `SHARD_SIZE` (500). The main DB stores a marker (`images: "__lumen_sharded__"`, plus `imageChunks`) and a per-chunk content cache skips rewriting unchanged shards — so a single rating change on a 10k-image catalog doesn't rewrite one ~20MB JSON. Dropping back below the threshold cleans up stale chunk files. Directory mode never shards (one file, atomic main + `.bak`).

### 6.3 Debounced project sync

`src/app/store/db-sync.ts` owns project persistence so slices don't import storage directly. Slices call `scheduleProjectSave()` after mutations; it debounces (`AUTOSAVE_DEBOUNCE_MS = 1000`, stretched ×2 above 2000 images and ×3 above 5000 to keep slider work off the main thread), builds a `ProjectDB` snapshot from catalog state (`buildProjectDB`), and writes via the facade. `flushProjectSave()` (wired to `beforeunload` in `init.ts`) commits any pending write immediately. Directory-mode saves resolve the folder handle through a registered resolver; if the folder is unreachable (permission revoked, drive removed) the project goes **read-only** and reports `dbSaveStatus: 'error'` rather than silently diverging into OPFS.

Nothing in this layer touches the network. Every byte — originals, database, thumbnails, previews, sidecars — stays on the device.

---

## 7. Naming & storage identifiers

The product is **LUMEN** end-to-end: the visible brand _and_ every persistence identifier share the `lumen` stem. Persistence keys are lookup addresses, so they are gathered here in one place — they are the app's contract with the data on a user's device, and `theme-init.js` must read the same `lumen-store` key the store writes.

### 7.1 The identifiers

| Identifier                      | Where                                                                    | Data it protects                                                                        |
| ------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `lumen-store`                   | `localStorage` key (`store/index.ts`; read pre-paint by `theme-init.js`) | Persisted UI preferences (theme, accent, density, layout)                               |
| `lumen`                         | devtools store name (`store/index.ts`)                                   | Dev-tooling label (cosmetic, kept for consistency)                                      |
| `lumen-files`                   | IndexedDB database (`idb-client.ts`)                                     | Fallback-mode files: thumbnails, previews, originals, project DB                        |
| `lumen-kv`                      | IndexedDB database (`idb-client.ts`)                                     | Key-value state: recent projects, persisted directory handles                           |
| `.lumen-db.json` (+ `.bak`)     | In-folder project DB (`constants.ts`, `PROJECT_DB_FOLDER_FILENAME`)      | The entire catalog for directory-mode projects — edits, ratings, collections            |
| `.lumen.json`                   | Sidecar next to originals (`constants.ts`, `SIDECAR_EXTENSION`)          | Per-photo edit sidecars                                                                 |
| `__lumen_sharded__`             | Shard marker in the DB (`storage.ts`, `IMAGES_SHARDED_MARKER`)           | Distinguishes a sharded catalog from an inline one; wrong marker → images read as empty |
| `.lumen-probe`                  | OPFS writability probe file (`opfs-client.ts`)                           | Transient; cosmetic                                                                     |
| `lumen-project`                 | `showDirectoryPicker({ id })` (`filesystem-api.ts`)                      | The picker's remembered start location                                                  |
| `lumen-ai-assets`, `lumen-wasm` | Workbox runtime cache names (`vite.config.ts`)                           | Offline WASM/ONNX caches                                                                |

The leading dot on `.lumen-db.json` / `.lumen.json` is also load-bearing: `scanDirectory` skips dot-prefixed names, so the database and its sidecars are never re-imported as photos.

### 7.3 Migrating data from an older build

Persistence keys are lookup addresses, and there is no automatic aliasing across a rename. A build that predates this rename wrote its data under a different stem, so a freshly-renamed build reads the new `lumen` keys and sees an empty catalog until the data is moved across. **This build ships no automatic migration** — reopen or re-import affected projects, or run a one-time migration that copies the old records/files to the new names:

- **`localStorage`**: copy the old preferences blob into `lumen-store` (`persist`'s `merge` is the natural hook — it already migrates the retired `'system'` theme).
- **IndexedDB**: open the old file/kv databases, copy every record into `lumen-files` / `lumen-kv`, then delete the old ones.
- **In-folder DB & sidecars**: on opening a directory project, if `.lumen-db.json` is missing, read the old-named DB, then write `.lumen-db.json` (the `readJSONFromDirectory` main → `.bak` fallback-chain is the model to extend). Rename each `.lumen.json` sidecar likewise.

Originals themselves are never touched by any of this — only the LUMEN-managed catalog/preference data carries the stem.

---

## 8. Security & delivery

The security posture follows from the privacy goal: lock down what the page can do, and prove it in `preview`, not `dev`.

### 8.1 Content-Security-Policy — a build-time `<meta>` tag

The CSP is defined once in `vite.config.ts` and injected into the built `index.html` as a `<meta http-equiv="Content-Security-Policy">` by the `cspMetaPlugin` (build-only). A static bundle has no server of its own, so the meta tag is what actually travels to whatever host serves `dist/`. The policy:

```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval';
style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:;
connect-src 'self'; font-src 'self'; worker-src 'self' blob:;
manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'
```

Notable choices: `connect-src 'self'` is the guarantee that no image data leaves the origin; `script-src` has **no** `'unsafe-inline'` (hence the external `theme-init.js` and the CSS-only boot splash); `'wasm-unsafe-eval'` is present for WebAssembly instantiation; `style-src 'unsafe-inline'` is what lets the boot splash and Tailwind's runtime styles work.

**Why it's build-only.** `@vitejs/plugin-react` injects its React Refresh preamble as an _inline_ script in dev; a policy without `'unsafe-inline'` would block it and the dev app would be blank. A dev-only CSP could exist only by weakening it with `'unsafe-inline'` — a _different, weaker_ policy than production's, which is worse than none because it would pass while the real one fails. **`pnpm preview` is the CSP check.**

**The RAW-decoding worker trap.** A dedicated worker fetched over http(s) takes its CSP from _its own_ response headers, not the page's. So the CSP must be scoped to **documents** (navigations), never sent with every response. The `<meta>` tag does this by construction. In `preview`, `previewCspHeaderPlugin` sets the CSP header **only when the request `Accept`s `text/html`** — worker and asset fetches don't. If a host blanket-applied the CSP to `/*`, `/workers/*.js` would inherit `script-src 'self' 'wasm-unsafe-eval'`, and libraw's Emscripten glue (which calls `new Function`) would be forbidden — every RAW would then fail as "Format not supported" with nothing in the console. The fix is scoping, not `'unsafe-eval'` (which would weaken the whole app for one dependency's glue).

### 8.2 Cross-origin isolation for WASM

`vite.config.ts` sends, in both `server` and `preview`, the headers required to make the app cross-origin isolated (needed for the WASM + `SharedArrayBuffer` RAW/AI path):

```
Cross-Origin-Opener-Policy:  same-origin
Cross-Origin-Embedder-Policy: require-corp
Cross-Origin-Resource-Policy: cross-origin
```

A production host must send COOP/COEP too — the meta CSP cannot carry them, so without them the deployed site is **not** cross-origin isolated and RAW/threaded-WASM decode hard-fails. **`firebase.json` now ships the full set** on `source: "**"`: COOP/COEP/CORP, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (denying camera/mic/geolocation/USB/serial/…), `Strict-Transport-Security`, and **`X-Frame-Options: DENY`** for clickjacking. The last is header-only because the CSP's `frame-ancestors` directive is ignored when delivered via `<meta>` (and is intentionally omitted from the policy string for that reason); it is safe on `**` because it is inert on non-document responses. These mirror `securityHeaders` in `vite.config.ts` (dev/preview). A CSP is deliberately **not** placed on `**` — it must stay document-scoped (§8.1), so it travels only via the meta tag. See [SECURITY.md](SECURITY.md).

### 8.3 PWA / offline delivery

`VitePWA` (registered in `init.ts` in production only, `registerType: 'autoUpdate'`) drives Workbox:

- **Precache** — `globPatterns: **/*.{js,css,html,ico,png,svg,woff2}` (note `woff2`: the self-hosted variable fonts are cached so the app is fully styled offline), with `maximumFileSizeToCacheInBytes: 50MB`.
- **Runtime cache** — `CacheFirst` for `/(models|ort)/*.{onnx,wasm,mjs}` (cache `lumen-ai-assets`) and for any `*.wasm` (cache `lumen-wasm`), so LibRaw and ONNX assets are fetched once and then available offline.
- **Manifest** — name/short_name **LUMEN**, standalone display, dark theme/background `#0a0a0d`, with 192/512 and maskable icons.

The net effect: after the first successful load, the entire application shell, fonts, and heavy WASM/AI runtimes are served from the cache, and the app runs with no network at all — which is exactly what a tool that promises "nothing leaves your device" should require of the network: nothing.
