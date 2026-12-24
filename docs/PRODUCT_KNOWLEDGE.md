# RONA — Product Knowledge

A complete, self-contained description of the RONA project: what the product is, how it works, how the code is
organised, how data flows, and the rules the codebase lives by. You can read it on its own; it does not depend on
any other document. It reflects the code as of 2026-12-17 (version 2.14.0).

---

## 1. The product

RONA is a professional photo editor that runs entirely in the browser, on desktop, tablet and phone. It is fully
client-side. It has:

- a RAW-aware catalog;
- a non-destructive Develop pipeline on the GPU;
- on-device AI;
- an installable, offline-first PWA.

**The promise:** your photos never leave your device. There are no uploads, no cloud, no account and no telemetry.
Decoding, editing, AI inference and export all run locally. An end-to-end test records every network request
across a full import → edit → AI → export journey to prove it.

**Who it is for:** photographers who want professional cataloguing and editing without a subscription or a
cloud, on any device with a modern browser.

**Languages:** English and Indonesian, switchable at any time.

**Accessibility floor:** WCAG 2.2 Level AA:

- every drag tool has a keyboard alternative;
- focus is always visible;
- there is a skip link;
- screen-reader semantics are correct;
- target sizes are checked.

### 1.1 The user journey

```
Welcome ──▶ Project ──▶ Import ──▶ Library ──▶ Develop ──▶ Export
```

1. **Welcome.** Create a project in browser storage (works everywhere; the browser is asked to keep that storage
   permanently), or bind a real folder on disk. **Open folder** only appears where the browser has the File System
   Access API (Chrome and Edge on desktop). A folder that already holds a RONA project (`.rona-db.json`) is
   restored as it is, including when it was copied from another device: edits, history, presets and collections come
   back, photos gone from disk stay listed as missing, and only unknown files are imported. Recent projects reopen with one tap and are deleted from their menu.
2. **Import.** Drop in photos or folders, or pick them. In a folder project, a photo from outside the folder is copied into it (nothing there is written over; a folder that cannot be written to refuses the photo). A second import waits for the first, and leaving a project during an import asks first. RAW files decode on-device with LibRaw compiled to
   WebAssembly. The camera's embedded preview is used for speed (the Library shows it at once, as the camera shot it).
   The full demosaic for editing happens when the photo is opened (editable at once on the preview meanwhile), and the
   RAW then keeps the camera's look (ADR-0031–0033); only RAWs that arrive with edits are prepared in the background.
   At most 20 decoded RAWs are kept per project. The Import dialog closes as soon as the import starts; progress, time left and a cancel are in the status
   bar. HEIC is
   decoded natively in Safari and by libheif elsewhere. Import also:
   - reads EXIF;
   - builds thumbnails in three sizes;
   - hashes each photo for duplicate detection;
   - reads back existing camera-raw `.xmp` and `.rona.json` sidecars as one undo step.
3. **Library.** Browse a virtualised grid (on desktop, **Import Photos** sits next to Export in the top bar):
   - rate, flag and colour-label photos;
   - add hierarchical keywords;
   - build collections and rule-based smart collections;
   - search, and compare two to four photos side by side or as an overlay.
4. **Develop.** Every edit is a set of numbers, never baked-in pixels. The GPU re-renders the original on every
   change, and each change is a labelled undo step.
5. **Export.** A batch queue renders and encodes in a Web Worker, with size, sharpening, colour space, watermark,
   metadata and filename options.

Projects save automatically with atomic writes and backup recovery.

**On desktop**, Develop has the Navigator and the Info · History · Sets · Snapshots tabs (Info first) on the left,
and on the right the histogram, a centred tool row (Edit · Crop & Straighten · Masking · Presets) and the edit sections
in the phone's order: Light · Color · Effects · Detail · Optics · Healing · Profile. Geometry sits inside Crop and LUTs
inside Presets.

**On phones and tablets** (below 1024 px, or any touch-first device), Develop is full-screen:

- the photo fills the screen under a transparent top bar;
- a frosted glass stack floats at the bottom: the tool panel, the tool row and the bottom bar (Edit · Masks ·
  Presets · Crop);
- opening a panel slides the photo up so it stays in view;
- browser Back closes an open sheet before it leaves the screen.

### 1.2 Features

**AI agent over MCP (desktop, opt-in)**

- Settings > MCP lets a local MCP server drive the open tab for any AI agent that supports MCP: mark, apply presets,
  adjust, reset, undo and export (destructive actions are confirmed through MCP elicitation; every call is logged to
  `.rona-mcp-log.jsonl`). The section shows a copyable `npx -y <origin>/mcp` config and an accordion grouped by config format
  (`mcpServers`: Claude Code, Claude Desktop, Cursor, Windsurf, Gemini CLI; VS Code; Codex CLI): where to put it per
  agent and a copyable config per format.
  README "Using with an AI agent (MCP)", ADR-0047.

**Library**

- **Two project kinds.** A real folder (originals stay where they are), or browser storage (OPFS, with an
  IndexedDB fallback).
- **Formats.**
  - RAW: CR2/CR3, NEF/NRW, ARW, RAF, ORF, RW2, DNG (including iPhone DNG and DNG with JPEG XL data), PEF, X3F, GPR
    and older formats (CRW, SR2, SRF, ERF, MRW, MEF, MOS, DCR, KDC).
  - HEIC/HEIF/HIF, JPEG XL, JPEG 2000, JPEG, PNG, WebP, AVIF, GIF, BMP and TIFF. More than 8 bits are kept (ADR-0059).
  - When a RAW's data cannot be read on the device, RONA uses the camera's embedded JPEG preview and says so in Develop
    and the info panel; edits and export use that JPEG.
- **Scale.** Virtualised grid and filmstrip, stress-tested with a 10,000-photo catalog.
- **Organising.** Star ratings (0–5), colour labels, pick/reject flags, collections and smart collections (for
  example `ISO ≥ 3200`, `Rating ≥ 4`).
- **Keywords.** Hierarchical keywords (`Trip/Bali/Ubud`) with a keyword tree, auto-suggest and keyword sets;
  full-text search.
- **Compare.** Side-by-side survey, or overlay with opacity blend or split reveal.
- **Mobile.** Sort, Select mode, and long-press multi-select with Remove / Copy Edit / Paste Edit.

**Develop** (fully non-destructive)

- **RAW rendering (Process Version 2):** RAWs open close to the camera's own look — linear 16-bit decode, camera
  matrix, as-shot white balance and a camera **Profile** (RONA Color, RONA Neutral, Linear; Amount 0–200) at the
  top of the Light panel. Develop shows the photo's thumbnail instantly and crossfades to the full render. A RAW whose
  editing source (Smart Preview, stored lossless in the browser) is cached opens straight from it and can be edited at
  once. A RAW opened for the first time shows its camera picture with the edit panel locked ("Preview — loading the
  RAW…"), becomes editable on a half-size decode ("Refining…") and switches to the full decode without a colour jump;
  on desktop the next and previous photos are prepared in the background. Zooming past the preview shows full-resolution
  detail drawn like the export (phones: up to 24 MP with 6 GB of memory; otherwise a "Preview detail" label).
- **Light:**
  - Exposure, Contrast, Highlights, Shadows, Whites, Blacks (on RAW they act in linear light, before the profile);
  - a live RGB histogram with clipping indicators and keyboard-operable tonal zones;
  - **Auto**, which blends an instant histogram estimate with an on-device CNN in one undo step.
  - **Curve** (tone curve): point curves for RGB, Red, Green and Blue and a parametric curve (Shadows, Darks, Lights,
    Highlights with three movable splits), applied the same in Develop, thumbnails and export, read from and written to
    camera-raw XMP (ADR-0052). Inline in the panel on desktop, with round icon tabs for the modes; on the phone a full-screen Curve mode (graph over the photo, Curve
    bar with round channel buttons and Done).
- **Color:**
  - Temp/Tint, Vibrance (skin-tone protected), Saturation, Auto white balance, B&W;
  - Color Mix (HSL for eight ranges);
  - Color Grading (shadow/midtone/highlight wheels plus a Global wheel, Blending, Balance; Blending and Balance do not
    apply to Global);
  - LUTs (`.cube`/`.3dl`).
- **Responsiveness.** While a slider, wheel, curve point or crop/mask handle is dragged, the canvas renders at half size
  (ADR-0056); render targets, geometry output and mask coverage are cached between frames (ADR-0055); a RAW's linear
  conversion and Smart Preview cache run in a worker (ADR-0057).
- **Effects and Detail:** Clarity, Dehaze, Vignette, Film Grain, Sharpening, luminance and colour Noise Reduction.
- **Geometry and Optics:**
  - crop with aspect presets and six composition guides;
  - free and 90° rotation, flip;
  - keystone, distortion, chromatic aberration and vignetting correction;
  - Auto and Guided Upright.
- **Local adjustments:** Brush, Linear and Radial masks (up to 8 per photo), each with its own Light, Color and
  Effects settings, combined with Add / Subtract / Intersect.
- **AI, on-device:**
  - Select Subject and Select Background (PicoDet-S detection + U²-Net segmentation, fully automatic);
  - AI Enhancement for RAW photos: denoise, or 2×/4× super-resolution, saved as a best-effort DNG.
- **Retouching:** Healing, Clone and Red Eye.
- **History:** full labelled history with undo/redo (up to 200 steps per photo), snapshots. A batch edit
  (Sync, Paste, Match Exposure) adds one entry to each target photo.
- **Presets:**
  - a built-in pack, partial presets, and JSON import/export;
  - `.lrtemplate`/`.xmp` preset import;
  - a thumbnail gallery on mobile;
  - Sync, Auto-Sync and Match Total Exposures across selected photos. The source is the active photo (the last one
    clicked or opened). Every target thumbnail re-renders at once with a status badge, and Library offers one-level
    Undo (toast button or Ctrl/Cmd+Z) that restores the targets; photos edited since are left alone (the message says how many), and marks given since are kept.
- **XMP sidecars:** in folder projects, camera-raw (`crs:`) `.xmp` (plus `.rona.json`) are written next to the
  originals.

**Export**

- **Formats and colour.** JPEG, PNG and TIFF in sRGB, Adobe RGB or Display P3, with the ICC profile embedded. 8- or
  16-bit PNG/TIFF straight from the float pipeline.
- **The dialog.** Labelled sections with a one-line hint each: File, Size (with "Output ≈ W × H px"), Output
  sharpening (default None), Metadata, Watermark, Save to, File name (tap a token to insert it). Presets are a
  dropdown in the header; a sticky footer shows the live summary next to Cancel and Export.
- **Watermark.** Text or logo, opacity and size, edited in a second view inside the dialog: a live preview on the
  first photo and a 3×3 grid of dots that sets one of nine positions. Back returns focus to Edit.
- **Resolution.** No PPI field: each file keeps its source PPI (from EXIF XResolution), or 240 when it has none.
- **Metadata privacy.** EXIF is written for every format. Copyright (and caption/title) is always written. **Camera
  info** (camera, lens, exposure, date) and **Location (GPS)** are independent switches; GPS is off by default and
  warns when a photo has it.
- **Batch.** Rendered tile by tile in a Web Worker and written by streaming encoders, so memory does not grow with the
  photo (ADR-0026). Progress, ETA and cancel in the status bar. On phones and tablets each finished photo goes out
  through Share / Save and an interrupted batch can be resumed. Quick export with ⌘⇧E / Ctrl⇧E. A second export waits for the first. An export never replaces an original: with the same name and format beside it, the new file gets a number (`photo-1.jpg`).

**Platform**

- **PWA.**
  - Installable, and offline after the first load.
  - An "Update now" notice appears but never reloads in the middle of an edit.
  - On desktop, the top bar doubles as the window's title bar (Window Controls Overlay).
- **Appearance.** Light and dark themes, three accent colours (Teal, Ember and Blue; Ember, the brand colour, by default; ADR-0035, ADR-0039).
- **Input.**
  - Keyboard shortcuts, which can be rebound (for example G, D, F, L, 1–5 or Shift+1–5, Shift+0, 6–9 or Shift+6–9, P/X/U, `\`, R, Q,
    K, M).
  - Touch gestures: pinch zoom, swipe, edge-swipe drawer, long-press, hold to see the original.
- **Copy diagnostics.** An allow-listed, reviewed-before-copy text bundle for bug reports; nothing is collected
  automatically.

### 1.3 Browser support

| Browser                      | Project storage     | Editing       | HEIC    | Install            |
| ---------------------------- | ------------------- | ------------- | ------- | ------------------ |
| Chrome / Edge 120+           | Real folder or OPFS | WebGPU/WebGL2 | libheif | Yes                |
| Firefox 121+                 | Browser storage     | WebGL2        | libheif | No install UI      |
| Safari 17+ (macOS/iOS)       | Browser storage     | WebGL2        | Native  | Add to Home Screen |
| Chrome Android 120+ / iPadOS | Browser storage     | WebGL2        | Yes     | Yes                |

Without WebGPU or WebGL2, the app falls back to a CPU preview of the core adjustments.

---

## 2. Technology

| Area      | Choice                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| UI        | React 19 with the React Compiler, TypeScript (strict), Tailwind CSS 4 (token-first `@theme`)                |
| UI kit    | Components owned in-repo, generated with the shadcn CLI in its Base UI flavour (`@base-ui/react`)           |
| State     | Zustand 5 `vanilla` stores with immer, persist and devtools middleware, bound to React in one place         |
| Routing   | wouter (about 2 KB) with one typed path builder                                                             |
| Build     | Vite 8 (Rolldown), vite-plugin-pwa (Workbox)                                                                |
| Rendering | WebGL2 and WebGPU behind one `Renderer` interface, with a CPU fallback                                      |
| Decoding  | Native `createImageBitmap`, vendored LibRaw, JPEG XL, JPEG 2000 and VC-5 WASM, libheif-js, UTIF, exifreader |
| AI        | ONNX Runtime Web; five bundled models, each SHA-256 verified before use                                     |
| Storage   | OPFS, IndexedDB (`idb-keyval`), File System Access API                                                      |
| Tests     | `bun test`, Testing Library, happy-dom, Playwright                                                          |
| Tooling   | bun (package manager; runtime in Docker), oxlint, `bun fmt`, lefthook pre-commit                            |

**Deliberately forbidden dependencies:** Radix (and its forks), TanStack (Router, Query, Form, Table, Store,
Virtual), and the `asChild` prop. A guard fails the build if any of them returns. Virtualisation is an in-repo core
of roughly 40 lines, and composition uses Base UI's `render` prop.

**Bundled AI models** (in `src/core/ai/models/`):

| Model              | Purpose                                        |
| ------------------ | ---------------------------------------------- |
| `picodet-s`        | Person/subject detection for AI masks          |
| `u2netp`           | Subject/background segmentation                |
| `denoise`          | AI denoise for RAW                             |
| `superres-x4`      | AI super-resolution                            |
| `auto-enhance-cnn` | Light ▸ Auto estimate (trained in `training/`) |

The model manifest (`src/core/ai/model-manifest.data.json`) records each model's name, version, size, SHA-256
and licence. It is embedded into the build. An unlisted or tampered model is treated as unavailable, never silently
used. Each model is kept once on the device (Cache Storage, under its name and SHA-256; copies from earlier releases are
reused), so an update downloads only the model that changed. The ONNX Runtime is fetched on first AI use.

The `training/` folder is a standalone PyTorch project that trains the Auto-Enhance CNN. It is outside the Vite build;
only the exported `.onnx` ships.

---

## 3. Repository layout

```
rona/
├── src/
│   ├── app/        orchestrator and app-wide configuration
│   ├── features/   one folder per feature (route or modal)
│   ├── core/       headless engine: no React, no app code
│   ├── shared/     code used by two or more features
│   └── test/       bun test setup (preload, DOM, mock helpers), factories, store test utils, compat oracle (frozen v1.3.0), fixtures, fuzz
├── mcp/            the MCP server for any AI agent (Node, stdio, outside src and the bundle) and its tests
├── e2e/            cross-cutting Playwright suites (a feature's own specs: `src/features/<x>/tests/e2e-test/`): flows, headless, pwa, golden, perf, soak, visual, xbrowser, deploy
├── scripts/        guard scripts, barrel and split tools, generators (TypeScript run by Node or bun, tested with `bun test`)
├── public/         static assets, icons, screenshots
├── oxlint/         the local lint rules (boundaries, core door, structure, JSDoc) and their tests
├── training/       standalone PyTorch project for the Auto-Enhance CNN (not part of the app build)
└── docs/           requirements, design, test plan, security (ADRs are kept outside the repository)
```

### 3.1 The four source areas

- **`src/app/`**
  - Bootstrap: `main.tsx`, `App.tsx`, and `services/` (init, `configureCore`, storage boot, PWA update controller, Trusted Types policy, MCP bridge).
  - Providers: theme, error boundary, and a per-route error boundary (`RouteErrorBoundary`: "Try again", or "Reload" after a failed chunk load).
  - Router `app/router/`:
    - `paths.ts` is the only URL builder;
    - `constants/routes.constants.ts` collects every feature's `routes.ts` (and rejects a duplicate path);
    - `services/route-sync.service.ts` keeps the store and the URL in step;
    - `helpers/guards.helpers.ts` handles restore on refresh;
    - `layouts/` holds the AppShell: top navbar, banners, status bar, global shortcuts.
  - Modal host `app/modals/`.
  - App-wide stores (`app/stores/`, including `persistence/`).
  - Config: `*.config.ts`, i.e. app limits, breakpoints, the shortcut registry, security headers.
  - `i18n/`, which merges every `locales/` part found by glob into one chunk per locale.
  - `styles/`, holding the design tokens and globals.
- **`src/features/`**
  - Pages (with a route): `welcome`, `library`, `develop`.
  - Modals: `settings`, `import`, `export`, `diagnostics`, `shortcuts-help`, `enhance`, `preset-sync`, `suite-workflow`.
- **`src/core/`** — the headless engine (ADR-0058): no React, no app code, no translations and no bundler syntax. It
  is type-checked on its own (`tsconfig.core.json`), most of it is safe inside a Web Worker, and `configureCore`, run
  once at start, hands it what only the app knows (model folder, ONNX Runtime addresses, words for a failed write).
  Five engines, each with an `index.ts` door that code outside `core/` imports from:
  - `edit/`: history, batch edits and their revert, snapshots, masks and single values as pure functions.
  - `render/`: the renderers and shaders, histogram, LUT, crop maths, brush raster, retouch, the render controller
    and renderer lease, previews, thumbnails, caches and photo match.
  - `export/`: the export turn queue, batch loop, worker client, jobs, tiled rendering, watermark, dimensions, file
    names and targets.
  - `project/`: open and save (journal replay, the save queue with its lock and version check), the shared catalog
    and the import pipeline.
  - `ai/`: ONNX sessions, the model store, manifest and integrity, the bundled models, image ops, enhance,
    auto-enhance and subject-mask inference.

  Without a door:
  - `entities/`: the data model and the trust-boundary guards (edit settings, masks, image record, project database
    and its migrations, presets, XMP).
  - `codecs/`: decode (RAW, HEIC, TIFF, JPEG XL, JPEG 2000, browser formats, thumbnails, perceptual hash), encode (PNG16, TIFF16, DNG,
    ICC), EXIF.
  - `color/`, and `workers/`: `export.worker.ts`, `codec.worker.ts` (JPEG XL, JPEG 2000, 16-bit files, DNG expansion), `linear.worker.ts` (RAW linear conversion and the Smart Preview
    cache codec) and `photo-match.worker.ts` (the colour match to the camera's JPEG).
  - `storage/`: the OPFS, IndexedDB and File System Access clients behind one `storage` facade, and the edit journal.
  - `stores/` (stage timing), `constants/`, `types/`, and `helpers/` (clamp, deepClone, serial queue, error messages;
    the app reaches them through `shared/helpers`).

- **`src/shared/`**
  - `components/`:
    - pure primitives in `ui/`, `a11y/` and `rating/`;
    - complex shared components such as `photo-menu/`, `ModalFrame/` and `sync-status/` (the thumbnail sync badge).
  - `services/`: store-bound services that wire the app store to the engine (project, import, delete, batch undo,
    thumbnails, post-sync thumbnail refresh, preview and processing, LUT store, AI enhancement).
  - `events/`: the typed event bus.
  - `constants/`, `types/`, `helpers/` (including `bind-store`, the one place a store meets React), `hooks/`.
  - `i18n/`: the runtime, formatting, the pseudo-locale, and the shared words.

### 3.2 The shape of a feature

```
features/<name>/
├── routes.ts        page features: `export const routes: RouteEntry[]`
├── index.ts         modal features: `export const modal: ModalEntry`
├── README.md        public API, structure, dependencies, tests, removing the feature
├── pages/           `<Name>Page.tsx` — the page (or the modal's dialog), composition only
├── components/      the feature's components; a complex one gets its own PascalCase subfolder
├── constants/ types/ helpers/ hooks/ services/ stores/
├── locales/en.ts, locales/id.ts   the keys only this feature uses
└── tests/           unit-test/<kind>/, integration-test/, e2e-test/
```

Every kind folder and component folder has an `index.ts` with explicit named exports (no `export *`); code outside
imports that barrel, not a file inside it.

A component folder with its own logic (for example `develop/components/viewer/`) repeats the same kind folders
inside it, and exposes itself through an `index.ts`.

---

## 4. Architecture rules

These rules are enforced by tooling, not left to taste. A violation fails `bun run check` or `bun run lint`.

### 4.1 Import boundaries

Across areas you import only through the `@/` alias (`@/` → `src/`). Relative imports are for files inside the
same unit.

| From                                 | May import                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `app/`                               | Everything; a feature only through its `routes.ts` / `index.ts`               |
| `app/stores`, `app/config`           | `core`, `shared` — never a module                                             |
| `features/<f>`                       | Itself, `app/stores`, `app/config`, `app/router/paths`, `core`, `shared`      |
| `core/`                              | `core` (the data model is `core/entities`)                                    |
| `shared/components/{ui,a11y,rating}` | `shared`, `core/entities` — pure primitives: props in, UI out; no store       |
| `shared/components/<complex>`        | `shared`, `core`, `app/stores` (a complex component may use the global store) |
| `shared/services`                    | `shared`, `core`, `app/stores`                                                |
| `shared/` (the rest)                 | `shared`, `core`                                                              |

- **The engine has five doors** (`rona/core-door`). Code outside `core/` imports `@/core/{edit,render,export,project,ai}`,
  never a file inside one (a dynamic `import()` of a file stays allowed for code splitting).
- **Features never import each other.** They communicate only through the app-wide store (`app/stores`), by
  opening a modal with `ui.openModal(id)`, or through the typed event bus in `shared/events`.
- **Code starts inside a feature.** It moves to `shared/` only once a second module actually uses it.
- **Import cycles are not allowed.** A cycle usually means two declarations belong in the same kind file, or that
  a dependency should be passed in as a parameter.

### 4.2 One kind of code per file

Every unit keeps its declarations in kind folders. A unit is a feature, a component folder, a core area or a shared
area.

| Kind      | File                       | Holds                                                                              |
| --------- | -------------------------- | ---------------------------------------------------------------------------------- |
| view      | `pages/XPage.tsx`          | **Composition only:** JSX that places components. No hooks, handlers or functions. |
| component | `components/…/Name.tsx`    | React components (the UI logic; may call hooks)                                    |
| constants | `constants/x.constants.ts` | `const` values and tables                                                          |
| types     | `types/x.types.ts`         | `type` and `interface` only, component props included                              |
| helpers   | `helpers/x.helpers.ts`     | Pure functions                                                                     |
| hooks     | `hooks/useX.ts`            | React hooks                                                                        |
| services  | `services/x.service.ts`    | Classes, facades, I/O, module-level state and its module-load setup                |
| stores    | `stores/x.store.ts`        | `zustand/vanilla` stores, bound to React with `bindStore`                          |

The classifier behind these rules (`scripts/check-separation.ts`) reads every top-level declaration with the
TypeScript compiler API:

- A `.tsx` file may hold only components.
- An empty `{}`, `[]`, `new Map()` or `new Set()` filled at runtime is **state**, so it belongs in a service or a
  store. A SCREAMING_CASE name (`const NONE = {}`) marks a real constant.
- A lower-case object of functions (`storage = { read() {…} }`) is a service facade.
- A view (`pages/XPage.tsx`) may not call any hook.

**Files that keep their own role:** `index.ts`, `routes.ts`, `locales/{en,id}.ts`, `*.config.ts`, `*.worker.ts`,
`*.d.ts`, `app/router/paths.ts` (a boundaries element) and tests.

The baseline is **zero violations**, so any new mixed file fails the build. `bun scripts/split.ts <file>` moves
misplaced declarations into their kind files and rewrites every importer.

### 4.3 Composition-only pages

A page decides _what_ is on the screen; components decide _how_ it behaves. For example, Develop's page places:

- `DevelopEffects` — wiring with no UI: follow the active photo, keep up with catalog events, take the editor
  shortcuts and the edge swipe;
- `DevelopGate` — the empty state when no photo is open;
- `DevelopViewerMain` — owns the single render pipeline;
- the desktop panels, `DevelopMobileChrome`, and the mobile info dialog.

A modal page composes the shared `ModalFrame` (its open flag comes from the global UI store) with its own header,
body and footer components. State that several components share lives in the module's `stores/`.

### 4.4 Who owns which state

| Store                                             | Holds                                                                                                                                                                         | Persisted                                               |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `app/stores` — `useAppStore` (global)             | project, catalog (images, selection, collections, filters, presets data), status (operations, save state), ui (view, modal flags, lights out, update flags), preferences, mcp | Preferences, grid thumbnail size, MCP opt-in and port   |
| `features/develop/stores/editor.store`            | The editing session: editing photo, working settings and masks, tools, zoom/pan, before/after, render version                                                                 | No — every edit is written back into the catalog record |
| `features/develop/stores/develop-ui`              | Mobile sheet, photo-info dialog, mobile chrome (tab, tool, tucked panel, stack height), last spot tool                                                                        | No                                                      |
| `features/develop/stores/guide-upright`           | Guided Upright lines                                                                                                                                                          | No                                                      |
| `features/library/stores/library-ui`              | Selection mode, mobile sidebar                                                                                                                                                | No                                                      |
| Modal stores (`import`, `enhance`, `preset-sync`) | Each dialog's shared state                                                                                                                                                    | No                                                      |
| `features/welcome/stores/welcome`                 | Busy flag, recent projects                                                                                                                                                    | No                                                      |

- **Persisted preferences** are stored under the localStorage key `rona-store`, currently at version 4. They are
  theme, accent colour, locale, default export quality, crop guide, GPU backend, notify-on-export, sidebar/panel
  visibility, filmstrip, open panels, shortcut overrides, single-key shortcuts, reduced motion, shortcut hints and the phone
  histogram. The persisted shape is frozen
  byte-for-byte by a snapshot oracle test.
- **Everything else in the global store is session state.** Photos, edits and collections are saved per project
  (see §6), not in localStorage.

### 4.5 How features talk: the event bus

`shared/events` is a typed bus with three calls:

- `on(name, listener)`: subscribe;
- `emit(name, payload)`: notify every listener;
- `request(name, payload)`: ask listeners in turn, stopping at the first one that returns true.

| Event            | Sent by                                                   | Meaning                                                                                                     |
| ---------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `images-changed` | Catalog sync, paste settings, Match Exposures, batch undo | Saved settings of these photos changed; an open editor reloads them, and their thumbnails re-render at once |
| `image-replaced` | AI Enhancement                                            | A photo's pixels were replaced; an open editor reopens it                                                   |
| `images-removed` | Remove photos, close project                              | These photos (or all) are gone; the editor closes them                                                      |
| `photo-marked`   | Rating, label and flag actions                            | Shows the on-screen confirmation of the mark                                                                |
| `adjusting`      | The MCP bridge (a `request`)                              | An open editor answers true while a control is being dragged, so agents are told RONA is busy               |
| `shortcut`       | The global keyboard handler                               | An editor key (undo, redo, zoom, tools, before/after); Develop handles it while mounted                     |
| `back`           | Route sync on browser Back                                | An open sheet or drawer closes itself and reports it handled                                                |

**Opening a photo in Develop** never touches Develop's internals. The caller makes the photo active
(`catalog.focusImage(id)`) and switches the view (`ui.setView("develop")`). Develop follows the active photo: it
opens it on mount (resetting zoom and tools), and again whenever the active photo changes.

---

## 5. Navigation and screens

### 5.1 URLs

| URL                                | Screen                                |
| ---------------------------------- | ------------------------------------- |
| `/welcome`                         | Welcome                               |
| `/p/<projectId>/library`           | Library (`?view=compare` for Compare) |
| `/p/<projectId>/develop/<imageId>` | Develop on one photo                  |

- **Building URLs.** Always use `paths` (`paths.library(id)`, `paths.develop(id, imageId)`); never hardcode one.
- **Store is the source of truth.** The route-sync service mirrors the store's screen into the URL. Switching
  photos inside Develop replaces the history entry instead of adding one.
- **Refresh.** A browser-storage project reopens silently. A folder project whose permission has lapsed shows a
  "Resume" screen, and one click re-asks the browser for access. An unknown project goes to Welcome with a notice.
  Old `#/…` URLs and the bare root open Welcome.
- **Back and Forward.** They move between screens, but an open overlay (a modal, a mobile sheet, the drawer)
  closes first and the screen stays.

### 5.2 Registering screens

- **Page features.** Each exports `routes` from its `routes.ts`: `{ path, view, page, navbarActions? }`.
  - `app/router` collects all of them with `import.meta.glob`; nothing else needs registering.
  - `navbarActions` is a lazy component the top navbar shows for that screen. Develop uses it for Undo, Redo,
    Before/After and the phone info button.
- **Modal features.** Each exports `modal` from its `index.ts`: `{ id, page, preload?, keepMounted? }`.
  - Nothing lists it: the modal host collects every `src/features/*/index.ts` that exports `modal` and registers the ids, so a menu hides the item of a removed feature.
  - It opens with `ui.openModal(id, options?)` and closes with `ui.closeModal(id)`.
  - Modals every project screen needs (settings, import, export, enhance) stay mounted after the first open and
    are preloaded once a project is open.
- **Lazy loading.** Pages and modals are lazy chunks. Welcome is the only eager page, because it is the first
  paint.

---

## 6. Data and persistence

### 6.1 Where things live

- **Originals** stay in the user's own folder (folder projects) or in OPFS (browser-storage projects). RONA never
  modifies an original.
- **Import copies.** A photo added to a folder project from outside its folder is copied into it, with its sidecars.
- **The project database** holds every image record with its edit settings, masks, history, snapshots, ratings
  and keywords, plus collections, presets and the rest:
  - `.rona-db.json` inside the folder (folder projects);
  - OPFS (browser projects);
  - IndexedDB when OPFS is unavailable.
- **Sidecars** (optional, folder projects): `.rona.json` and camera-raw (`crs:`) `.xmp` next to each original.
- **Thumbnails and previews** are cached per project, in three display sizes plus an editor preview.
- **Preferences** live in localStorage (`rona-store`, see §4.4).

### 6.2 Saving

`app/stores/persistence` subscribes to the store and hands every change to the saver in `core/project`. It is wired
when the first project loads, so the saver and the journal stay out of the first download.

- it debounces for about one second (adaptive), builds the database from the catalog, and writes it through the
  storage facade;
- every finished edit is noted in a journal at once, so it survives a tab that dies before the save;
- writes are atomic, with a `.bak` backup for recovery;
- large catalogs are sharded, with a checksum per shard; a catalog that cannot be read whole opens read-only;
- two tabs on one project never overwrite each other: the later one asks, and the version not used is kept as a file
  beside the project;
- "Saved" is shown only once the newest edit is written;
- opening or closing a project is not an edit and does not save; selection, filters, sort and view changes never
  save.

### 6.3 Schema evolution

The project database schema (`DB_VERSION` 1.0.0) only ever grows **additively**: a migration may add an optional
field with a default, never rename or remove one. Two guarantees follow:

- a database written by an earlier version still opens (data saved under the old LUMEN name is not read, ADR-0034);
- dropping the new fields recovers the v1.3.0 shape exactly.

Before the first migration write, exactly one pre-migration backup is kept. A frozen v1.3.0 hydrate and snapshot
corpus in `src/test/compat/` guards this.

### 6.4 Trust boundaries

Everything read from disk, a sidecar, a preset, a LUT, a URL or localStorage is **untrusted input**:

- **Normalised onto safe values.** It goes through a guard before it reaches app state: `applyPartialSettings` for
  edit settings, `hydrateMasks` for masks, and `normalizeTheme` / `normalizeAccent` / `normalizeLocale` for
  preferences. An unknown or retired value resolves to a safe default and never throws.
- **Parsers are capped.** Every parser has size and depth limits: TIFF, XMP, LUT, presets, masks (at most 8 per
  photo), and drag-and-drop depth and entry counts.
- **Rendered as text.** File names, EXIF and keywords are always rendered as text, never as markup.

---

## 7. The engine

### 7.1 Render pipeline

The pipeline runs per frame on WebGL2 or WebGPU behind one `Renderer` interface, with a CPU fallback:

```
source ─▶ GEOMETRY (crop · rotate · keystone · distortion · CA)
       ─▶ ADJUST   (RAW prologue: matrix · WB · exposure · linear tone · camera profile ─▶ then
                    white balance · exposure · tone · HSL · grading · dehaze · B&W · LUT)
       ─▶ MASK × N (local adjustments per mask: brush, linear, radial, AI; Add/Subtract/Intersect groups)
       ─▶ BLUR     (half-resolution gaussian for clarity and noise reduction)
       ─▶ FINISH   (clarity · sharpen · noise reduction · vignette · grain) ─▶ canvas or export
```

- **One pipeline per screen.** Develop owns a single render pipeline instance, whose render controller coalesces
  requests into one frame per animation frame.
- **Re-rendering is driven by the editor store.** A frame is requested when the render version, before/after, the
  tool, the mask overlay, the selected mask, or the open panel changes.
- **The histogram lives outside React state.** It updates several times a second, so only the components that
  subscribe to it re-render.
- **The GPU backend is chosen at startup.** It follows the user's preference (auto, WebGL2, WebGPU) plus a
  capability check; WebGPU initialisation is asynchronous.
- **The backends are equivalent.** All of them pass the same golden-image test suite, including the PV2 RAW cases
  and a WebGL2 = WebGPU = CPU parity check.

### 7.2 Decoding

`core/codecs/decode/` tries, in order:

1. native `createImageBitmap`;
2. UTIF for TIFF (the IFD chain is validated first);
3. LibRaw for RAW, in its own worker, with timeouts (45 s import, 120 s full) and a fallback to the largest
   embedded JPEG. RAWs use Process Version 2 (ADR-0022): LibRaw returns 16-bit camera RGB, which `core/color/` turns
   into a linear half-float `LinearImage` with its camera matrix, as-shot white and baseline exposure; the renderer
   applies the matrix, white balance and exposure in linear light, then the photo's camera profile (ADR-0023:
   RONA Color by default: one camera-neutral global profile anchored on middle grey, per-maker baseline exposure;
   the data and math live in `core/color/profiles/`). For RAW, Highlights, Shadows, Whites,
   Blacks and Contrast are exposure gains in linear light before the profile, calibrated to behave like on a JPEG,
   with a per-maker baseline exposure (ADR-0024, ADR-0025);
4. libheif for HEIC outside Safari (up to 512 MP).
5. RONA's own decoders for JPEG XL and JPEG 2000 (up to 512 MP). A DNG or GPR whose raw data is JPEG XL or VC-5 is first
   rewritten in memory as an uncompressed DNG, all other bytes unchanged, and then read by LibRaw like any RAW. CMYK JPEG
   2000 becomes sRGB through its embedded profile, or a plain conversion without one; CMYK with alpha is not converted.

RONA's LibRaw build runs its slow steps on up to four threads, with the same pixels as on one. Opening a RAW for the
first time opens the file once: the half-size decode leaves it open for the full one.

TIFF, HEIF, JPEG XL and JPEG 2000 files with more than 8 bits also give a half-float display image: the edit maths of
an 8-bit photo at the precision of the file (about 11 significant bits, like the RAW path).

The large WebAssembly decoders load only when a file needs them. LibRaw needs shared WebAssembly memory, so the app
runs cross-origin isolated (COOP/COEP).

### 7.3 Export

Export renders entirely in `core/workers/export.worker.ts` (ADR-0026); the queue and batch loop are in `core/export`.
One export runs at a time. The main thread only gathers the job (source,
masks, LUT, watermark, metadata, source PPI). Per photo the worker decodes into a tile cache (RAW streams out of LibRaw
in row strips), renders tile by tile with the same pipeline, and writes band by band through streaming encoders:

- JPEG via libjpeg-turbo (WASM);
- 8- or 16-bit PNG/TIFF with in-repo row and strip writers;
- an embedded ICC profile (sRGB, Adobe RGB, Display P3);
- written EXIF: copyright always, camera info and GPS as chosen, the source PPI (240 fallback).

The dialog closes immediately and the batch runs in the background, with progress and cancel in the status bar.

---

## 8. Security and privacy

- **Zero egress.** No image data or telemetry ever leaves the device. An e2e test proves it, and it pairs the
  network check with a CSP-violation listener, because a CSP-blocked request never reaches Playwright's request
  event. The one exception is opt-in: Settings > MCP opens a WebSocket to `127.0.0.1:41173` (the CSP allows
  exactly `ws://127.0.0.1:41173` and `ws://localhost:41173`) so the local MCP server (`mcp/`, ADR-0047) can drive the
  open tab; while it is off the app opens no socket at all.
- **Content Security Policy.**
  - A strict CSP is injected into `index.html` at build time as a `<meta http-equiv>` tag, so it applies on any
    host. It is absent in `bun run dev` (React Refresh needs an inline preamble); validate it with `bun run preview`.
  - **Never add a site-wide CSP header.** A dedicated worker takes its CSP from its own response headers. A
    blanket header forbids the `new Function` in LibRaw's Emscripten glue, and every RAW file then fails to import
    with nothing in the console. Do not "fix" that with `'unsafe-eval'`.
- **Production headers.** COOP `same-origin`, COEP `require-corp`, CORP, `X-Frame-Options: DENY`,
  `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS. Firebase Hosting is pre-configured;
  another host must mirror the header set defined in `src/app/config/security-headers.config.ts`.
- **Trusted Types** run in report-only mode with a default policy; the report-only header is sent on HTML
  documents only.
- **Code-level rule:** the app source uses no `innerHTML`, `dangerouslySetInnerHTML`, `eval` or `new Function`.
- **No native dialogs.** Confirmations and name prompts use the in-app `confirmDialog` / `promptDialog`; only the
  browser's own permission prompts (folder access, persistent storage) are native.
- **AI models** are verified by SHA-256 before a session is created.
- **Copy diagnostics** collects an allow-listed bundle, shows it for review, and copies only when the user presses
  Copy.
- **Supply chain.** `bun audit` is kept clean through bounded `overrides`. Dependency build scripts are blocked
  unless explicitly allowed. `bun run sbom` generates a CycloneDX SBOM.

---

## 9. Internationalisation and accessibility

**Message catalogue**

- Typed TypeScript parts, not JSON:
  - one `locales/{en,id}.ts` per owner, at the deepest unit that uses the keys (42 parts): shared words in `shared/locales/`, the shell in `app/locales/`, a feature's in `features/<f>/locales/`, and so on;
- `app/i18n/catalogues/{en,id}.ts` merge every part by `import.meta.glob` into one chunk per locale; only `app/i18n` may import a `locales/` folder.
- A key missing from the Indonesian part is a type error, and a key declared in two parts fails the i18n guard.
- Keys follow `feature.component.key`.

**User-visible text**

- Every string goes through `useT()` (or the non-hook `t()` in services).
- A literal string in JSX text, an accessibility attribute, or a copy property (`label`, `title`, `description`)
  fails the i18n guard.
- Engine data labels (slider names, crop presets) stay English in data and are translated at render with
  `labelOf`.

**Accessibility**

- Every drag interaction has a keyboard alternative:
  - crop handles, mask gizmos and healing spots move with arrow keys and number fields;
  - histogram tonal zones are keyboard-operable.
- The grid has one tab stop with roving focus. Screen-reader announcements go through two live regions (polite and
  assertive).
- axe runs in e2e on every screen. Contrast and target sizes are checked.

---

## 10. Quality gates

### 10.1 The local gate

`bun run ci` is the whole quality gate. There is no hosted CI, so it must be green before any change is
considered done. It runs:

```
lint → typecheck → test:coverage → check:coverage → check → build → check:dist → check:size
```

`bun run check` runs every guard script:

| Guard              | Fails when                                                                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check:deps`       | A forbidden dependency (Radix, TanStack) or `asChild` appears                                                                                       |
| `check:cycles`     | A new import cycle appears                                                                                                                          |
| `check:layout`     | `src/` holds anything but app/features/core/shared/test, a feature has no `routes.ts`/`index.ts`, or a core test sits outside its module's `tests/` |
| `check:separation` | A file holds a declaration outside its kind, or a view calls a hook (baseline 0)                                                                    |
| `check:tokens`     | A new colour literal appears instead of a design token                                                                                              |
| `check:i18n`       | User-facing text is not in the catalogue, or catalogue parts disagree                                                                               |
| `check:models`     | The model manifest does not match the files, licences or attributions                                                                               |
| `check:contrast`   | A theme colour pair falls below its contrast target                                                                                                 |
| `check:files`      | A file grows past 400 lines (two shader source files are baselined; lint caps code files at 300)                                                    |
| `check:trace`      | Requirement traceability (SRS ↔ tests) breaks                                                                                                       |
| `test:guards`      | A guard stops firing (each guard has self-tests)                                                                                                    |
| `test:lint`        | A local lint rule stops firing                                                                                                                      |

**Other gates in `bun run ci`:**

- `check:coverage` compares per-area line coverage (engine, shared-lib, stores, hooks, ui, feature logic, other)
  against `scripts/coverage-baseline.json`. Coverage may never regress; baselines are raised, not lowered, by
  review.
- `check:size` enforces per-chunk gzip budgets (`scripts/size-budget.json`) and an initial-JS budget. It also
  fails when a budgeted chunk no longer exists, so a renamed chunk cannot slip past unchecked.
- `check:dist` rejects development code leaking into the production build.

Several ratchets are keyed by file path or chunk name: coverage areas, colour literals, i18n literals, sizes. After
moving files, compare the totals before re-recording a baseline, and never let a guard swallow a missing input. A
guard that silently finds nothing passes everything.

### 10.2 Test suites

| Suite                  | Tool                         | What                                                                                                                                                      |
| ---------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit                   | `bun test` + Testing Library | Pure helpers first, then stores, hooks and components; in each unit's `tests/unit-test/<kind>/`                                                           |
| Integration            | `bun test` + Testing Library | Several units together; in each unit's `tests/integration-test/` (`bun run test:integration`)                                                             |
| Compat                 | `bun test`                   | Frozen v1.3.0 oracle in `src/test/compat/`: hydrate, snapshots, upgrade rehearsal                                                                         |
| Persisted-store oracle | `bun test`                   | The exact `rona-store` shape and strings for v1.3.0, v2 and first visit                                                                                   |
| Fuzz                   | `bun test`                   | TIFF, XMP, LUT, presets and masks parsers                                                                                                                 |
| Guards                 | `bun test`                   | Every guard script fires on bad input                                                                                                                     |
| E2E flows              | Playwright                   | User journeys on the dev server (`bun run test:flows`, `bun run test:e2e`); a feature's own specs in `tests/e2e-test/`, cross-cutting ones in `e2e/flows` |
| PWA                    | Playwright                   | Offline journey, zero egress, Trusted Types, on the production build                                                                                      |
| Headless               | Playwright                   | The engine in a page without React: open a photo, apply a preset, undo, export (`e2e/headless/`)                                                          |
| Golden                 | Playwright + SwiftShader     | Deterministic render output per backend                                                                                                                   |
| Perf                   | Playwright                   | Production performance baseline and main-thread long tasks                                                                                                |
| Visual                 | Playwright                   | 60 screenshots: 5 screens × 3 widths × 2 themes × 2 languages                                                                                             |
| Cross-browser          | Playwright                   | Firefox and WebKit                                                                                                                                        |
| Deploy                 | `bun run verify:deploy`      | Live headers, isolation, model hashes                                                                                                                     |

**Testing conventions**

- Import the unit under test with a relative path, not through the module's entry point.
- Reset a store with `store.setState(store.getInitialState(), true)`.
- Use `src/test/factories.ts` (`makeImageRecord`) and `src/test/store-test-utils.ts` (`resetStore`).
- Use fake timers for anything driven by `requestAnimationFrame`.

---

## 11. Working in the repository

### 11.1 Setup

- **Tools.** Node.js 22.23.4 or newer (`engines`) and bun 1.5.0 or newer (`packageManager`). The Docker images use bun only. Chrome or Edge
  120+ is recommended for development (folder binding).
- **Run it.** `bun install`, then `bun run dev` (http://localhost:5173, with COOP/COEP already configured).
- **Environment.** `.env.example` lists the `VITE_*` variables (models base URL, maximum catalog size); the
  defaults work for development.
- **bun settings.** They live in `package.json`: security `overrides` with explicit upper bounds, and
  `trustedDependencies`, the only dependencies whose install script runs.

### 11.2 Everyday scripts

| Script                                     | Purpose                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `bun run dev` / `build` / `preview`        | Dev server / production build / serve the build (CSP validated here)                       |
| `bun run test` / `test:watch`              | Unit tests                                                                                 |
| `bun run lint` / `lint:fix` / `format`     | oxlint / `bun fmt`                                                                         |
| `bun run typecheck`                        | TypeScript (`src/core` also on its own)                                                    |
| `bun run check`                            | All guards                                                                                 |
| `bun run ci`                               | The whole gate (`bun ci` alone is a frozen install)                                        |
| `bun run test:flows` / `test:e2e`          | Playwright journeys                                                                        |
| `bun run test:headless`                    | The engine without the app or React                                                        |
| `bun run test:golden` / `test:visual`      | Golden renders and screenshots, on the dev server                                          |
| `bun run test:perf` / `test:pwa`           | Performance and offline suites, on the production build                                    |
| `bun run models:manifest` / `check:models` | Recompute / verify the AI model manifest                                                   |
| `bun audit` / `sbom`                       | Vulnerabilities / CycloneDX SBOM                                                           |
| `bun run check:adr`                        | Reviewer aid: a structural change with no documentation change                             |
| `bun run sonar`                            | SonarQube in Docker: coverage, then scan (kept at 0 issues); `sonar:setup`, `sonar:export` |     |

### 11.3 Commits and branches

- **Branching.** `main` is the release line; work happens on `develop` or a short-lived branch and reaches `main` by
  pull request. Flags cover anything that must land before it is finished.
- **Messages.** Conventional Commits: `type(scope): subject`, with types `feat`, `fix`, `docs`, `test`, `chore`,
  `perf` and `refactor`. No attribution footers.
- **Pre-commit.** A lefthook hook runs format-check, lint and typecheck.
- **SonarQube.** `bun run sonar` stays at zero issues. A rule that is wrong for a case gets `// NOSONAR: <reason>` on the
  exact reported line (in JSX, the opening-tag line).
- **Documentation.** Documents are written in English; project communication is in Indonesian.
- **Keep docs in step.** Structural or security changes update the documentation (and an architecture decision
  record when a decision changes) in the same change.
- **JSDoc.** New or changed functions carry a description, `@param` for each parameter and `@returns` when they
  return a value. Types are left to TypeScript. Components and inline callbacks are exempt.

### 11.4 Adding a feature

1. Create `features/<name>/` with `pages/<Name>Page.tsx` (and `pages/index.ts`), plus `routes.ts` (a page) or `index.ts` (a modal).
2. Keep the page composition only: put the logic in components, pure logic in `helpers/`, I/O in `services/`,
   React lifecycle in `hooks/`, and shared screen state in `stores/`. Give each kind folder an `index.ts` barrel.
3. For a page, export `routes` with its path pattern from `app/router/paths`; the router picks it up
   automatically. For a modal, export `modal` and add its id to `ModalId` in the global store types; the modal host
   finds it by glob.
4. Add `locales/en.ts` and `locales/id.ts`; nothing to register, the catalogue merge finds them.
5. Put tests in `tests/unit-test/<kind>/` (and `tests/integration-test/`, `tests/e2e-test/` when needed).
6. Write the feature `README.md` (Public API, Structure, Dependencies, Tests, Removing this feature; template in `CONTRIBUTING.md` §4.1).

### 11.5 Adding a UI component

- **Primitives first.** Compose from the existing `@/shared/components/ui` primitives (Button, Dialog, Select,
  Switch, …) before adding a dependency.
- **Where it lives.** A component used by one feature lives in that feature. One used by two or more features moves
  to `shared/components/`:
  - a pure primitive in `ui/`;
  - a complex component in its own folder, laid out like a feature and allowed to use the global store.
- **Text.** Every visible string comes from the catalogue.
- **Styling.**
  - Class names go through `cn()` (clsx + tailwind-merge).
  - Colours come from design tokens, never literals.
  - Variants use `cva`.
- **Tests.** Non-trivial keyboard or focus behaviour gets a Testing Library test that queries by role.

### 11.6 Adding app-wide state

Add a slice file in `app/stores/` using `SliceCreator<MySlice>`, add its shape to the store types, and wire it
into the root store. Only state that more than one module needs belongs here.

A **persisted preference** needs three more things:

- a default in `DEFAULT_PREFERENCES`, which "Reset to Defaults" and Copy diagnostics read;
- a normaliser for its stored value;
- an entry in `partialize`, and, if its meaning changes, a new step in the preferences migration registry with the
  version raised.

The persisted-store oracle must stay green.

### 11.7 Updating an AI model

1. Replace the `.onnx` file in `src/core/ai/models/` (same name).
2. Run `bun run models:manifest`. It recomputes size and SHA-256 and bumps the version when the hash changes.
3. Run `bun run check:models`. It checks the file, the licence and the attribution.
4. Commit the updated `src/core/ai/model-manifest.data.json`.

---

## 12. Deployment

- **Docker.** `docker compose up -d --build` serves the production build on nginx (port 8080) with the same headers;
  the development profile adds the dev server, a tools image, the WASM toolchains and SonarQube.
- **Hosting.** Static hosting is enough (Firebase, Vercel, Netlify, Pages, nginx). Serve `dist/` with an SPA
  fallback **and** the cross-origin isolation headers:

  ```
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  ```

- **Firebase Hosting is turnkey.** Its configuration sends the full production header set on every response, and
  the Trusted Types report-only header on HTML documents only.
- **Other hosts** must mirror the same headers and keep the CSP in the `<meta>` tag (see §8).
- **After a deploy,** `bun run verify:deploy <url>` checks the live headers, cross-origin isolation, and the AI model
  hashes.

---

## 13. Known pitfalls

- **`core/` imports only `core/`** (`tsconfig.core.json` checks it without JSX or Vite types). A constant the engine needs is defined in `core/` and
  re-exported from `app/config/app.config.ts`, never the other way round.
- **`vite.config.ts` and `src/` are separate TypeScript projects.** To share a constant (such as the CSP string),
  put it in its own file under `src/app/config/`, import it from `vite.config.ts`, and add that one file to
  `tsconfig.node.json`. Keep anything `vite.config.ts` imports free of dependencies.
- **A dedicated worker takes its own CSP** (see §8). A site-wide CSP header breaks RAW import silently.
- **Schema changes are additive only** (see §6.3).
- **Transitive vulnerabilities** are fixed with bounded `overrides` (`>=patched <nextMajor`). An unbounded override
  can jump a major version.
- **One-shot tools** run through `bunx`, not as new dependencies.
- **Stores and immer.** Store state is frozen by immer, so tests cannot spy on store methods; assert on the
  resulting state instead.
- **i18n scanning.** The i18n scanner parses `.ts` as TypeScript and `.tsx` as TSX, because a generic arrow reads
  as JSX in TSX mode. Engine label tables live in `features/develop/constants/labels.constants.ts`, which the scanner
  reads to recognise translated labels.

---

## 14. Glossary

| Term            | Meaning                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------- |
| Catalog         | The photos of the open project and their records (settings, masks, history, ratings, keywords) |
| Image record    | One photo's entry in the catalog                                                               |
| Edit settings   | The numeric develop parameters of one photo; the whole edit is these numbers                   |
| Editing session | Develop's working copy of the edited photo (editor store), written back on every change        |
| Active photo    | The catalog's current photo; Develop follows it                                                |
| Sidecar         | A `.xmp` or `.rona.json` file next to an original, holding its edits                           |
| OPFS            | Origin Private File System, the browser's private storage                                      |
| Folder project  | A project bound to a real folder through the File System Access API                            |
| Unit            | A feature, component folder, core area or shared area, with its own kind folders               |
| View            | A `pages/XPage.tsx` (or a complex shared component's entry): composition only                  |
| Modal feature   | A dialog that is its own feature, opened with `ui.openModal(id)`                               |
| Navbar actions  | A route's lazy component shown in the top navbar for that screen                               |
| Ratchet         | A baseline a guard may only improve, never regress                                             |
| Golden image    | A reference render the pipeline output is compared against                                     |
