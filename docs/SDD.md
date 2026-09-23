# System & Technical Design Document (SDD/TDD)

**Product:** LUMEN v2 (revamp of v1.3.0) · **Document status:** Draft 0.1 · 2026-09-23 · Owner: LUMEN maintainer (single-developer project, PRD A-03)
**Related:** [README](revamp/README.md) · [PRD](PRD.md) · [UI/UX](UIUX-Spec-and-Design-System.md) · [SRS](SRS.md) · [Test Plan](Test-Plan-and-QA.md) · [Principles](Engineering-Principles.md) · [Security](Security.md)

> **Reading note.** This SDD describes the **target design** and the **migration path** from the running v1.3.0 code. It was written from `PRODUCT_KNOWLEDGE.md` and a code graph, **not from the source tree**. Paths and names of existing files are therefore marked _(confirm in P0 audit)_ (risk R-10). Where the code and this document differ, the code wins for _current_ behaviour and this document wins for the _target_.
> TypeScript snippets are **illustrative contracts**, not final code.

---

## 1. Introduction

### 1.1 Purpose and scope

Defines architecture, module structure, data and runtime design, build/CI, and the migration plan for the revamp. It satisfies the SRS (§18 traceability). Out of scope: visual design (doc 03), test cases (doc 06), security controls in depth (doc 08).

### 1.2 Design drivers (in priority order)

1. **Performance** on mid-to-low devices (REQ-PRF-*).
2. **Maintainability and handover** for a single developer (REQ-ARC-_, REQ-DEV-_).
3. **Appearance and accessibility** (REQ-DSN-_, REQ-A11Y-_).
4. **Zero regression and zero data loss** for production users (REQ-DAT-*, REQ-TST-001).

### 1.3 Locked constraints

React 19.3 · TypeScript strict · Tailwind 4 · Zustand · shadcn 4.21.0 on Base UI · **no Radix, no TanStack** · feature-based structure · WCAG 2.2 AA · client-only · strangler migration · CSP as document-scoped `<meta>` · cross-origin isolation (README D-01…D-19, SRS-CON-*).

### 1.4 Quality attributes and how the design serves them

| Attribute        | Design response                                                                                                                  | Section  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Performance      | Hot paths outside React; per-parameter selectors; rAF-coalesced render; virtual grid; workers; code splitting; one font; no blur | 5, 6, 12 |
| Maintainability  | Feature modules with public APIs, React-free engine, lint-enforced boundaries, ADRs, single-implementation utilities             | 3, 4     |
| Testability      | Engine has no DOM framework; pure cores (virtual grid, migrations, mappers); golden images; ports/adapters for storage           | 6, 9, 16 |
| Accessibility    | Shared a11y infrastructure (announcer, roving focus, focus management); accessible control contracts                             | 10       |
| Reliability      | Atomic writes, backups, forward-only migrations, read-only fallbacks, graceful GPU degradation                                   | 9, 6.7   |
| Security/privacy | Same-origin only, integrity-checked models, bounded parsers, Trusted Types (report-only first)                                   | 14       |
| Portability      | Capability detection with fallbacks (WebGPU → WebGL2 → CPU; FS Access → OPFS; OPFS → IndexedDB)                                  | 7, 9     |

## 2. Architecture overview

### 2.1 Runtime view

```mermaid
flowchart TB
  subgraph Tab["Browser tab (cross-origin isolated)"]
    subgraph Main["Main thread"]
      UI["React UI (features + shared/ui)"]
      ST["Zustand store (cross-feature slices)"]
      RC["RenderController (engine, no React)"]
      PS["Persistence (app/persistence)"]
    end
    subgraph Workers["Workers"]
      W1["raw.worker: LibRaw WASM"]
      W2["ai.worker: ONNX Runtime"]
      W3["export.worker: engine renderer + encoders"]
    end
    GPU["GPU: WebGPU / WebGL2"]
  end
  subgraph Store["Browser storage"]
    FS["File System Access folder"]
    OP["OPFS / IndexedDB"]
    CA["Cache Storage (models, wasm, shell)"]
    LS["localStorage (UI prefs only)"]
  end
  UI --> ST
  ST --> RC
  RC --> GPU
  ST --> PS
  PS --> FS
  PS --> OP
  UI --> W1
  UI --> W2
  UI --> W3
  W3 --> GPU
  CA --> UI
  UI --> LS
```

### 2.2 Layering

Four top-level source areas with a strict, lint-enforced direction (SRS-ARC-001…004):

```mermaid
flowchart LR
  app["app"] --> features["features/*"]
  app --> shared["shared"]
  app --> engine["engine"]
  features --> shared
  features --> engine
  shared --> engine
```

| Area         | Responsibility                                                                | May import                                                                                                   | Must not import                                   |
| ------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `engine`     | Pure, React-free core: domain model, rendering, codecs, AI, platform adapters | `engine` only                                                                                                | `react`, `react-dom`, `shared`, `features`, `app` |
| `shared`     | Cross-feature UI kit, store slices, i18n runtime, a11y helpers, config        | `engine`, `react`, libraries                                                                                 | `features`, `app`                                 |
| `features/*` | One folder per user-facing capability                                         | `shared`, `engine`, and other features **only via their public API and only along the allowed graph (§3.4)** | `app`, another feature's internals                |
| `app`        | Bootstrap, providers, routes, persistence wiring, PWA controller, styles      | everything                                                                                                   | —                                                 |

### 2.3 Engine sub-layering

```mermaid
flowchart LR
  util["engine/util"] --> domain["engine/domain"]
  domain --> color["engine/codec/color"]
  domain --> platform["engine/platform"]
  color --> codec["engine/codec"]
  domain --> render["engine/render"]
  color --> render
  domain --> ai["engine/ai"]
  platform --> ai
  render --> workers["engine/workers"]
  codec --> workers
  ai --> workers
```

Engine code never produces user-facing strings: it throws or returns **typed error codes** (§14.1) and the UI translates them (REQ-I18-001).

## 3. Code structure

### 3.1 Target tree

```
src/
├── app/
│   ├── main.tsx  init.ts  App.tsx
│   ├── routes/           route-table.ts, use-route.ts, screens.ts (lazy)
│   ├── providers/        ThemeProvider, I18nProvider, AnnouncerProvider, ErrorBoundary
│   ├── persistence/      db-sync.ts, project-io.ts (wires store ⇄ engine/platform)
│   ├── pwa/              register-sw.ts, update-controller.ts
│   └── styles/           tokens.css, theme.css, globals.css, fonts.css
├── features/
│   ├── welcome/   projects/   import/   library/   compare/   catalog/   metadata/
│   ├── develop/   masking/    history/  presets/   ai/        export/    settings/
│   ├── shortcuts/ shell/      help/
│   └── <feature>/  components/  hooks/  api/  lib/  model/  index.ts   (tests and stories colocated)
├── shared/
│   ├── ui/          shadcn (Base UI) components + custom primitives (Slider, NumberField, …)
│   ├── store/       slices (catalog, editor, prefs, status), typed hooks, selectors
│   ├── i18n/        runtime, locales/en.ts, locales/id.ts, pseudo-locale
│   ├── a11y/        announcer, roving-focus, focus-return, skip-link
│   ├── hooks/       generic hooks (useMedia, useDebounced, useRaf, …)
│   ├── lib/         cn, Intl formatters, UI-adjacent helpers
│   └── config/      constants, breakpoints, flags
└── engine/
    ├── util/        clamp, deepClone, fnv1a, lru, debounce, result
    ├── domain/      edit-settings, masks, image-record, project-db, schema/migrations, hydrate, param-meta, smart-collections, keyword-tree, xmp-map
    ├── render/      renderer.ts, create-renderer.ts, webgl2/, webgpu/, cpu/, shaders/, passes/, histogram, lut, crop-math, brush-raster, retouch, thumbnails, controller/
    ├── codec/       decode/ (raw, tiff, browser, phash), encode/ (jpeg, png16, tiff16, icc, dng, exif), color/ (conversions, ICC profile)
    ├── ai/          session-manager, model-manifest, tiled-runner, auto-enhance/, ai-mask/, upright/
    ├── platform/    storage (opfs, idb, fs-access), atomic-write, caps (capability detection), cache
    └── workers/     raw.worker.ts, ai.worker.ts, export.worker.ts
```

### 3.2 Module template and public API

Every feature contains `components/ hooks/ api/ lib/ model/` as needed and **exports only from `index.ts`**. Rules:

- `index.ts` exports components, hooks and types intended for other modules; nothing else.
- `lib/` is pure; `api/` performs I/O or orchestrates engine calls; `model/` holds types/constants; `hooks/` binds them to React.
- Tests (`*.test.ts(x)`) and stories (`*.stories.tsx`) live next to the file they cover.
- Path aliases: `@app/*`, `@features/*`, `@shared/*`, `@engine/*` (replace `@pages`, `@widgets`, `@entities`, `@helpers`).

### 3.3 Naming and conventions

Files `kebab-case`; components `PascalCase` function declarations; hooks `useX`; engine classes `PascalCase`, functions `camelCase`; constants `SCREAMING_SNAKE`; types `PascalCase`; error codes `E_AREA_REASON`. i18n keys `feature.area.name` (e.g. `develop.light.exposure`). Comments explain **why** (v1.3.0 rule retained).

### 3.4 Allowed feature dependency graph

Cross-feature imports are **public-API only** and follow this DAG (any other edge fails lint; SRS-ARC-003):

```mermaid
flowchart LR
  welcome --> projects
  importer["import"] --> catalog
  library --> catalog
  library --> metadata
  library --> compare
  library --> presets
  library --> ai
  library --> exporter
  library --> importer
  compare --> catalog
  metadata --> catalog
  develop --> catalog
  develop --> metadata
  develop --> masking
  develop --> history
  develop --> presets
  develop --> ai
  presets --> catalog
  ai --> catalog
  exporter["export"] --> catalog
  settings --> shortcuts
  shell --> settings
  shell --> help
  shell --> exporter
  shell --> projects
```

`catalog`, `history`, `masking`, `projects`, `shortcuts`, `help` are leaves. The graph is stored in `features.graph.json`; a script generates the ESLint restriction and fails CI if the JSON contains a cycle.

### 3.5 Enforcement (lint and CI)

| Rule                                                              | Tool                                                                                                                              | SRS                      |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Layer direction (`engine ← shared ← features ← app`)              | `eslint-plugin-boundaries` (element types)                                                                                        | SRS-ARC-003/004          |
| Feature public API only; allowed cross-feature edges              | `no-restricted-imports` patterns generated from `features.graph.json`                                                             | SRS-ARC-002/003          |
| No cycles                                                         | `import/no-cycle` + `madge --circular` in CI                                                                                      | SRS-ARC-005              |
| No `radix-ui`, `@radix-ui/*`, `@tanstack/*`, `asChild`            | `no-restricted-imports`, `no-restricted-syntax`, CI script on lockfile                                                            | SRS-ARC-013, SRS-UIK-003 |
| No `innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function` | ESLint rules                                                                                                                      | SRS-ARC-015              |
| No colour literals in components                                  | Custom regex rule / stylelint on `*.tsx`, `*.css`                                                                                 | SRS-UIK-006              |
| No string literals in JSX text / a11y attributes                  | `eslint-plugin-i18next` (`no-literal-string`) or a custom rule                                                                    | SRS-I18-001              |
| File/function size, complexity                                    | `max-lines`, `max-lines-per-function`, `complexity`                                                                               | SRS-ARC-009              |
| Accessibility lint                                                | `eslint-plugin-jsx-a11y`                                                                                                          | SRS-A11-001              |
| Duplicate code                                                    | Not adopted as a CI percentage gate (no `jscpd`); enforced by the `ponytail:` single-definition-plus-re-export pattern and review | SRS-ARC-008              |

## 4. Migration map (v1.3.0 → v2)

The migration follows the strangler approach (PRD §9.1): move code behind stable seams, keep tests green, one seam at a time. _Paths marked (confirm) come from the product knowledge and graph._

### 4.1 File and module map

| v1.3.0 location (confirm)                                                                          | v2 location                                                                                  | Notes                                                                  |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `features/image-processing/lib/engine/{renderer,webgl-renderer,webgpu-renderer,cpu-renderer}`      | `engine/render/{renderer.ts, webgl2/, webgpu/, cpu/}`                                        | Interface first; backends move unchanged                               |
| `…/engine/{shaders,webgpu-shaders}`                                                                | `engine/render/shaders/` (+ `passes/`)                                                       | One file per pass; shared coverage GLSL kept single-sourced            |
| `…/engine/{retouch,crop-math,lut,histogram,brush-raster}`                                          | `engine/render/{retouch,crop-math,lut,histogram,brush-raster}.ts`                            | Pure modules                                                           |
| `features/image-processing/lib/use-render-pipeline.ts`                                             | `engine/render/controller/` + `features/develop/hooks/use-render-controller.ts`              | Split into controller (engine) and thin hook                           |
| `…/api/{thumbnail-service,preview-render,render-image}`                                            | `engine/render/thumbnails.ts`, `engine/render/preview.ts`; UI glue in `features/catalog/api` | Single renderer-lifecycle helper (kills duplicate `ensureRenderer`)    |
| `entities/adjustment/model/{types,defaults}`                                                       | `engine/domain/edit-settings/`                                                               | + param metadata (`LIGHT_PARAMS`, …) as single source of ranges        |
| `entities/mask`, `features/masking/lib` (`mask-model`)                                             | `engine/domain/masks/`                                                                       | Mask-kind registry (§5.4)                                              |
| `entities/{image,project,preset}`                                                                  | `engine/domain/{image-record,project-db,preset}/`                                            | Schema + migrations under `project-db/`                                |
| `features/masking/api/ai-mask.ts`                                                                  | `engine/ai/ai-mask/`                                                                         | UI trigger stays in `features/masking`                                 |
| `features/ai-enhance/api/{ai-session,ai-image-ops,enhance-image}`                                  | `engine/ai/{session-manager,tiled-runner}` + `features/ai/api`                               | Split AI Image Ops per operation (denoise, super-res)                  |
| `features/ai-enhance/lib/{auto-enhance,auto-enhance-cnn}`                                          | `engine/ai/auto-enhance/`                                                                    | Contract test with training `param_spec.json`                          |
| `helpers/image-decoders`                                                                           | `engine/codec/decode/`                                                                       | RAW worker entry in `engine/workers/raw.worker.ts`                     |
| `helpers/image-encoders` (16-bit PNG/TIFF, ICC, DNG)                                               | `engine/codec/encode/`                                                                       | `u16` writers consolidated                                             |
| `helpers/exif-parser` (read + write)                                                               | `engine/codec/exif/`                                                                         | JPEG APP1 helpers single-sourced                                       |
| Colour conversion, ICC embedding, colour math                                                      | `engine/codec/color/`                                                                        | One `clamp01`                                                          |
| `shared/api/{storage, OPFS/IDB clients, filesystem-api}`                                           | `engine/platform/`                                                                           | Ports/adapters (§9.4)                                                  |
| `shared/config/{constants,shortcuts,breakpoints}`                                                  | `shared/config/`; shortcut registry → `features/shortcuts`                                   | —                                                                      |
| `shared/ui/*` (Radix wrappers)                                                                     | `shared/ui/*` (Base UI / native / custom)                                                    | Component-by-component (§10.1)                                         |
| `shared/lib/{cn,debounce,formatters,deepClone}`                                                    | `shared/lib` and `engine/util`                                                               | Pure helpers → `engine/util`; UI helpers → `shared/lib`                |
| `app/store/{types,slices/*}`                                                                       | `shared/store/slices/*`                                                                      | Four slices retained (§5)                                              |
| `app/store/db-sync.ts`                                                                             | `app/persistence/db-sync.ts`                                                                 | Subscribes to the store; slices no longer import it                    |
| `app/{main,init,App}.tsx`, `app/styles`                                                            | `app/…`                                                                                      | Routing by state → typed route table                                   |
| `pages/{welcome,library,develop}`                                                                  | `features/{welcome,library,develop}` screens                                                 | Pages become feature entry components                                  |
| `widgets/image-viewer`                                                                             | `features/develop/components/viewer/` (+ `crop/`, `masks/`, `retouch/`)                      | Decomposed per tool (§4.2)                                             |
| `widgets/adjustment-panel`                                                                         | `features/develop/components/edit-panel/` (one file per section)                             | §4.2                                                                   |
| `widgets/{masking-panel}`                                                                          | `features/masking/components/`                                                               | —                                                                      |
| `widgets/{histogram,filmstrip,side-toolbar,develop-left-panel,develop-toolbar-mobile}`             | `features/develop/components/…`                                                              | Tool rail replaces side toolbar                                        |
| `widgets/{image-grid,catalog-sidebar,metadata-panel,compare-view}`                                 | `features/{library,metadata,compare}/components/`                                            | Grid on the in-repo virtual core                                       |
| `widgets/{import-dialog,export-dialog,sync-dialog,status-bar,top-navbar}`                          | `features/{import,export,presets,shell}/components/`                                         | —                                                                      |
| `features/{catalog,rating-labeling,photo-actions,history,presets,export,crop-transform,shortcuts}` | `features/{catalog,metadata,history,presets,export,develop,shortcuts}`                       | `crop-transform` → `develop/lib/crop`; `photo-actions` → `catalog/api` |
| `features/catalog/api/demo-seed*` (Demo Seeding)                                                   | `dev-tools/` (excluded from `dist`) or dynamic import behind `import.meta.env.DEV`           | SRS-ARC-010                                                            |
| `public/models/*`, `MODEL_VERSIONS`                                                                | `public/models/` + `manifest.json`                                                           | §8.3                                                                   |

### 4.2 Hotspot decomposition plans

| Hotspot (cohesion)                     | Split into                                                                                                                                                                                                                                                       |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ImageViewer` (0.06)                   | `Viewer` (canvas host, zoom/pan) · `CropOverlay` · `MaskGizmos` · `RetouchOverlay` · `TransformPulse` · `use-viewer-input` (pointer/keyboard/touch) · `use-render-controller`; each tool owns its keyboard and numeric alternatives                              |
| `AdjustmentPanel` (0.06)               | `EditPanel` shell · `LightSection` · `ColorSection` (+ `ColorMix`, `Grading`, `Lut`) · `EffectsSection` · `DetailSection` · `OpticsSection` · `GeometrySection` · shared `ParamRow`/`AdjustmentSlider`; `sampleActiveImageData` → `engine/ai/auto-enhance` input |
| `xmp.ts` cluster (0.06)                | `engine/domain/xmp-map` (key mapping, both directions) · `features/presets/lib/{lrtemplate,xmp-import}` · `features/export/model` (export types) · built-in presets in `features/presets/model`                                                                  |
| AI Image Ops (0.05)                    | `engine/ai/tiled-runner` · `features/ai/api/{denoise,super-resolution}` · progress/cancel in `features/ai/hooks`; `clamp01`, `get2d`, `computeTileGrid` consolidated                                                                                             |
| Store cluster (0.06)                   | `shared/store/slices/*` (state + actions) · `app/persistence/db-sync` · `engine/domain/project-db` (build/hydrate/migrate)                                                                                                                                       |
| Brush rasterisation / renderer options | `engine/render/brush-raster.ts` and `RenderOptions` in `renderer.ts`; `combineCode` stays with the mask shader pass                                                                                                                                              |

### 4.3 Seams used for the strangler

| Seam                          | Stable contract kept while internals change                        | Guard                         |
| ----------------------------- | ------------------------------------------------------------------ | ----------------------------- |
| `Renderer` / `createRenderer` | Same method set; golden images identical                           | Golden suite (TC-097, TC-098) |
| Store selectors/actions       | Existing action names kept until each caller migrates              | Store unit tests              |
| `ProjectDB` JSON              | Additive schema; frozen v1.3.0 hydrate                             | Compat corpus (TC-105…113)    |
| Feature public APIs           | New `index.ts` re-exports old internals first, then internals move | Lint boundaries               |
| UI primitives (`shared/ui`)   | Same component names/props; implementation swapped Radix → Base UI | Storybook + axe               |

## 5. State management

### 5.1 Decision

One **Zustand** store composed from **four cross-feature slices** in `shared/store` (catalog, editor, prefs, status). Feature-local state stays inside the feature (local `useReducer`/vanilla store). State needed by more than one feature is shared; everything else is not (ADR-0003).

| Slice     | Holds (unchanged from v1.3.0 unless noted)                                                                                                   |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog` | project reference/mode, images, collections, smart collections, keyword sets, filters, sort, selection, active image, recents                |
| `editor`  | editing image, `editSettings`, masks, history + undo/redo, snapshots, zoom/pan, `renderVersion`, before/after, active tool, brush settings   |
| `prefs`   | theme, accent, density, **locale (new)**, GPU backend, preview size, shortcut overrides, panel state, **single-key-shortcuts enabled (new)** |
| `status`  | `operations[]`, `dbSaveStatus`, **update-ready (new)**, **announcements are not stored here** (a11y service, §10.5)                          |

Rules: middleware order immer → persist (prefs only, `partialize` + versioned `merge` migration) → slices; `deepClone` inside actions (SRS-CON-009); actions stay synchronous; async work orchestrates plain per-frame updates.

### 5.2 Live vs committed values (hot path)

```mermaid
sequenceDiagram
  participant S as AdjustmentSlider
  participant ST as store.editor
  participant RC as RenderController
  participant H as History (commit)
  participant PS as Persistence
  S->>S: local value (ref + CSS variable) during drag
  S->>ST: setLiveAdjustment(path, value)  (no history, no re-render of siblings)
  ST-->>RC: subscribe(selectRenderInputs) → requestRender()
  RC->>RC: one rAF-coalesced render per frame
  S->>ST: commitAdjustment(path, value, label)
  ST->>H: push one labeled entry (cap 200)
  ST->>PS: schedule debounced save
```

- **Per-parameter selectors:** `useEditorStore(selectParam(path))` with strict equality — a slider re-renders only when _its_ value changes.
- **Render subscription is outside React:** `RenderController` subscribes to the store directly (`store.subscribe(selector, listener)`); React is not involved in per-frame work (SRS-NFR-003/008, SRS-ENG-008).
- **Commit** re-applies the last live value before committing (property-tested, SRS-CTL-002).
- **Histogram** samples on its own throttled timer (≈ 120 ms) and updates a canvas imperatively (SRS-CTL-010).
- **React Compiler:** adopted only after P1 measurement shows a gain and the test suite passes (SRS-NFR-008); manual `memo`/selectors remain the primary tool for hot paths.

### 5.3 Selectors and typed hooks

`shared/store` exports typed hooks (`useCatalog`, `useEditor`, `usePrefs`, `useStatus`) that take a selector; components never read the whole store. Cross-slice derived data uses memoised selectors in the slice module. Store creation is a function (`createAppStore()`), so tests build isolated stores.

### 5.4 Registries instead of switch statements (Open/Closed)

| Registry               | Purpose                                                                                                                                         | Extension without editing callers                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Mask-kind registry     | hydrate, rasterise/evaluate, combine, UI for `brush`, `linear`, `radial`, `ai-subject`, `ai-background`, later `range-color`, `range-luminance` | Add a kind = one module + register (SRS-FTR-010) |
| Migration registry     | ordered forward-only DB migrations                                                                                                              | Add `2→3` as a new entry                         |
| Preference migrations  | versioned `prefs` migrations                                                                                                                    | —                                                |
| Shortcut registry      | actions, default keys, contexts, overrides                                                                                                      | Feature registers its own shortcuts              |
| Panel-section registry | Edit panel sections with default open/closed                                                                                                    | New section = one module                         |

## 6. Rendering engine design

### 6.1 Contract

```ts
// engine/render/renderer.ts  (illustrative)
export type GpuPreference = "auto" | "webgl2" | "webgpu"
export type Backend = "webgpu" | "webgl2" | "cpu"

export interface RenderOptions {
  readonly cropped?: boolean
  readonly overlay?: MaskOverlay | null
  readonly grainSeed: number // derived from the image (grainSeedFor)
  readonly outputSize: { w: number; h: number }
}

export interface Renderer {
  readonly backend: Backend
  readonly isAvailable: boolean
  setSource(source: ImageBitmap, key: string): void
  uploadMaskTexture(id: string, data: ImageBitmap | ImageData): void
  uploadLut(key: string, lut: Lut3D | null): void
  render(settings: EditSettings, masks: readonly Mask[], options: RenderOptions): void
  readPixels(target: "display" | "clean", format: "rgba8" | "rgba16f"): Promise<PixelBuffer>
  dispose(): void
}

export function createRenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  preference: GpuPreference
): Promise<Renderer> // async: awaited by preview, thumbnails, export (SRS-CON-013)
```

The three backends implement `Renderer` and share pass definitions, `RenderOptions`, and the mask-coverage code (SRS-ARC-006, SRS-ENG-001).

### 6.2 Pass graph and resources

`GEOMETRY → ADJUST → MASK×N → BLUR → FINISH → screen/export` (SRS-ENG-001). Targets are `RGBA16F` when `EXT_color_buffer_float` exists (else `RGBA8`), pooled as 3 full-resolution and 2 half-resolution textures; programs and uniform locations cached; scratch unit 7 reserved for uploads; Y flip inside the geometry pass (SRS-CON-011, SRS-ENG-006). Adding a pass requires an ADR and golden updates.

### 6.3 RenderController (framework-free)

```ts
export interface RenderController {
  attach(canvas: HTMLCanvasElement): Promise<void> // creates renderer via createRenderer
  setImage(bitmap: ImageBitmap, imageId: string): void
  requestRender(): void // coalesced to one call per animation frame
  readonly onHistogram: (cb: (h: HistogramData) => void) => () => void // throttled ≈ 120 ms, from the clean target
  dispose(): void
}
```

Responsibilities moved out of `use-render-pipeline`: renderer lifecycle, bitmap swap, retouch baking only when the retouch key changes, LUT upload only when the LUT key changes, AI-mask texture upload, canvas resize only when needed, CPU fallback, context-loss recovery. The React hook `useRenderController` only creates the controller, wires the canvas ref, and subscribes it to the store.

### 6.4 Thumbnails and preview

A single `RendererLease` helper owns the shared thumbnail/preview renderer (create once, dispose on idle) and replaces the two duplicated `ensureRenderer` implementations (SRS-ARC-008). Thumbnail file name = `${id}.${sig}.jpg` with `sig` = FNV-1a of settings + masks + isRaw + **engine version** (SRS-ENG-007). Regeneration is lazy and queued off the interaction path.

### 6.5 Export worker

`engine/workers/export.worker.ts` builds a renderer over an `OffscreenCanvas`, renders each queued item with the same passes and grain seed, converts colour space, encodes and posts back the blob. Protocol (typed messages):

| Message (main → worker)           | Reply (worker → main)                                                |
| --------------------------------- | -------------------------------------------------------------------- |
| `init { caps }`                   | `ready` or `unsupported` (→ in-process fallback)                     |
| `render { job, settings, masks }` | `progress { job, pct }`, `done { job, blob }`, `error { job, code }` |
| `cancel { job }`                  | `cancelled { job }`                                                  |

Sources are transferred (`ImageBitmap`/`ArrayBuffer`), never copied; cancellation uses per-job flags checked between passes.

### 6.6 Large images (REQ-FTR-004)

Tiled processing with overlap sized by the largest blur radius; preview always uses the downscaled bitmap; export streams tiles into the encoder (TIFF/PNG writers accept row bands). Parity is tested against the untiled path (SRS-FTR-031).

### 6.7 Failure handling

GPU context loss → dispose and recreate the renderer, re-render the last committed state; renderer creation failure → next backend in the degradation order; export worker unsupported → in-process encoder. No path throws an unhandled exception to the UI (§14.1).

## 7. Codecs, colour and workers

| Concern           | Design                                                                                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Decode            | Capability-detected decoders; RAW in `raw.worker` (LibRaw WASM, embedded preview first); TIFF through header-validated UTIF; pHash; thumbnails                                |
| Untrusted headers | Declared dimensions and IFD chains are validated **before** allocation (limits in doc 08 §7)                                                                                  |
| Encode            | JPEG, PNG (8/16-bit via `CompressionStream`), TIFF (8-bit UTIF, 16-bit hand-written IFD), DNG best-effort, ICC and EXIF writers; shared byte-writers (`u16`, `u32`) live once |
| Colour            | sRGB / Adobe RGB / Display P3 via primaries matrix + gamma; ICC profile builder; TIFF stays sRGB (unchanged)                                                                  |
| Worker protocol   | Typed request/response messages, `AbortSignal` mapped to cancel messages, transferables for buffers, structured error codes                                                   |
| Memory            | Object-URL LRU cache (`MAX_URL_CACHE`); revoke after use; bitmap cache with eviction; texture pool bounded                                                                    |

## 8. AI subsystem

### 8.1 Session manager and runner

`engine/ai/session-manager` owns ONNX Runtime Web (wasm EP, threads via cross-origin isolation, worker-proxied), lazy model fetch, and session reuse. `tiled-runner` implements tiling, seam blending, progress and early `ModelMissingError`. Cancellation propagates through `AbortSignal`.

### 8.2 Auto and AI Refine

Unchanged behaviour (SRS-BL-008, SRS-CON-006/007): heuristic first, CNN in the background, ≈ 400 ms tween through per-frame live updates, one separate "AI Refine" history entry, results dropped if the image changed. Non-finite outputs are dropped and values clamped to slider ranges.

### 8.3 Model manifest and integrity (REQ-FTR-009, REQ-SEC-004)

```jsonc
// public/models/manifest.json (illustrative)
{
  "schema": 1,
  "models": [
    {
      "name": "auto-enhance-cnn",
      "file": "auto-enhance-cnn.onnx",
      "version": "1",
      "sizeBytes": 2600000,
      "sha256": "<hex>",
      "license": "in-house"
    },
    {
      "name": "denoise",
      "file": "denoise.onnx",
      "version": "1",
      "sizeBytes": 29900000,
      "sha256": "<hex>",
      "license": "CC-BY-4.0",
      "attribution": "1xDeNoise_realplksr_otf by Philip Hofmann"
    }
  ]
}
```

Flow: fetch manifest (same-origin, cached) → fetch model by versioned URL (`?v=`) → verify SHA-256 with `crypto.subtle.digest` → create session; mismatch = model unavailable (fail closed, UI message, heuristic fallback). `MODEL_VERSIONS` derives from the manifest; the update runbook is: replace file → update manifest → bump version → deploy → verify cache refresh. A contract test compares `PARAM_ORDER`/`PARAM_SPEC` with `param_spec.json` exported by the training project (SRS-CON-005).

## 9. Data and persistence

### 9.1 Project database v2 (additive)

`ProjectDB` gains `schemaVersion: number` (absent ⇒ 1). All changes in v2.x are **additive** (new optional fields with defaults); nothing is renamed or removed (SRS-DAT-005).

```ts
// engine/domain/project-db/migrate.ts  (illustrative)
export const CURRENT_SCHEMA = 2

export interface Migration {
  readonly from: number
  readonly to: number
  up(db: Record<string, unknown>): Record<string, unknown> // pure, idempotent
}

export const MIGRATIONS: readonly Migration[] = [
  { from: 1, to: 2, up: db => ({ ...db, schemaVersion: 2 /* + defaults for new optional fields */ }) }
]

export function migrate(raw: unknown): { db: ProjectDB; from: number; applied: number[] } {
  /* validate → run chain → hydrate */
}
```

Order of operations on open: **read → recover from `.bak` if corrupt → detect version → (if older) write pre-migration backup → migrate → hydrate through trust boundaries → hydrate store.** A version newer than `CURRENT_SCHEMA` opens read-only (SRS-DAT-004).

### 9.2 Hydration and trust boundaries

`hydrateEditSettings` (merge onto trusted defaults), `hydrateMasks` (per-kind validation), `applyPartialSettings` (finite-check, `Object.hasOwn`) remain the **only** ways untrusted data enters state (SRS-CON-010). Numeric coercion happens once, at the boundary.

### 9.3 Storage layout and atomicity

| Data                                 | Location                                | Notes                                                              |
| ------------------------------------ | --------------------------------------- | ------------------------------------------------------------------ |
| Project DB                           | `.lumen-db.json` (folder) or OPFS       | Atomic write: swap file + `.bak`; > 1,000 images sharded 500/chunk |
| Pre-migration backup                 | `.lumen-db.v1.bak` (or OPFS equivalent) | Kept until N = 3 successful v2 opens (SRS-DAT-003)                 |
| Assets (masks, previews, thumbnails) | OPFS / IndexedDB / project folder       | Content-addressed thumbnails                                       |
| Preferences                          | `localStorage` (`lumen.*`)              | Only UI prefs; versioned migrations (SRS-DAT-009)                  |
| Models, WASM, shell                  | Cache Storage / SW caches               | `lumen-models`, `lumen-ai-assets`, `lumen-wasm` (names unchanged)  |

### 9.4 Ports and adapters (`engine/platform`)

```ts
export interface StoragePort {
  read(path: string): Promise<Uint8Array | null>
  write(path: string, data: Uint8Array | string): Promise<void> // atomic where supported
  remove(path: string): Promise<void>
  list(prefix: string): Promise<string[]>
}
```

Adapters: `FileSystemAccessStorage`, `OpfsStorage`, `IdbStorage`, plus an `InMemoryStorage` for tests. `caps` reports what the browser supports and drives fallbacks. Persistence code depends on `StoragePort` only (Dependency Inversion).

### 9.5 Persistence orchestration

`app/persistence/db-sync.ts` subscribes to the store, debounces (≈ 1 s adaptive), builds the DB via `engine/domain/project-db`, and writes through `StoragePort`; it reports `dbSaveStatus` to the `status` slice and flushes on `beforeunload`/`visibilitychange`. Slices never import persistence (SRS-ARC-007).

### 9.6 XMP read-back (REQ-FTR-001)

```mermaid
flowchart TD
  A["Import finds original"] --> B{"NAME.lumen.json exists"}
  B -- "Yes" --> C["Use LUMEN sidecar (wins)"]
  B -- "No" --> D{"NAME.xmp exists and option enabled"}
  D -- "No" --> E["Default settings"]
  D -- "Yes" --> F["Size cap, regex-based parse (linear-time patterns)"]
  F --> G["Map crs:* keys via engine/domain/xmp-map (inverse of writer)"]
  G --> H["Coerce, finite-check, clamp (applyPartialSettings)"]
  H --> I["Create history entry: Imported from XMP"]
```

The reader is the existing regex-based parser (no DOM/XML parser, so no XXE) with input-size limits and patterns tested against pathological input (doc 08 §7).

## 10. UI architecture

### 10.1 Component layers

`shared/ui` (primitives: shadcn on Base UI, native, custom) → feature components (compose primitives, own behaviour) → screens (compose feature components; lazy routes). Composition uses Base UI's `render` prop or wrapper components; `asChild` is banned. The ownership matrix (SRS Appendix A, doc 03 §4.1) is implemented one component at a time, leaf components first.

### 10.2 Theming and styling

Tokens in `app/styles/tokens.css`; Tailwind 4 `@theme inline` mapping (doc 03 §3.10); `data-theme` on `<html>` set pre-paint by `public/theme-init.js`; `normalizeTheme()` shares the resolution logic (SRS-CON-016). No colour literals in components. One font (Inter Variable). No `backdrop-filter`, no animated shadows.

### 10.3 Internationalisation runtime

Decision (ADR-0007): a **small typed catalogue** plus `Intl`, chosen for size and simplicity with two locales.

```ts
// shared/i18n  (illustrative)
export const en = {
  "develop.light.exposure": "Exposure",
  "import.summary": "{count, plural, one {# photo} other {# photos}} imported"
} as const
export type MessageKey = keyof typeof en
export const id: Record<MessageKey, string> = {/* compile-time completeness: missing key = type error */}

export function t(key: MessageKey, params?: Record<string, string | number>): string
```

- English is the source of truth; Indonesian is typed as `Record<MessageKey, string>` so a missing key **fails typecheck**; a script also flags unused keys (SRS-I18-005).
- Plural/select through a tiny formatter over `Intl.PluralRules`; numbers/dates/sizes through `Intl` (SRS-I18-007).
- Locale chunks are dynamic imports, precached by the service worker; switching locale updates a store value and `<html lang>`; no reload (SRS-I18-003/004).
- A pseudo-locale (+40%, accented) is generated for development (SRS-I18-006).
- Engine returns error codes; `t('error.<code>')` renders them.
- If plural/gender rules ever outgrow this, ADR-0007 is revisited (evaluate Lingui or FormatJS).

### 10.4 Interaction controls

Implemented per SRS §6: `AdjustmentSlider` (custom, on a native range input or Base UI Slider), `NumberField`, histogram zones, crop and gizmo handles, reorder menus. Shared behaviour lives in hooks: `usePointerDrag` (pointer capture, Esc cancel), `useLiveCommit` (live/commit contract), `useNumericEntry`.

### 10.5 Accessibility infrastructure (`shared/a11y`)

| Piece            | Design                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `announcer`      | Two visually hidden live regions (polite, assertive); `announce()` debounced ≈ 250 ms for repeated values; localised strings only |
| `useRovingFocus` | Roving tabindex for grid, filmstrip, tool rail, menus; supports virtualised collections by focusing an item _index_               |
| `useFocusReturn` | Restores focus to the trigger after dialogs/popovers close                                                                        |
| `SkipLink`       | First focusable element on every screen                                                                                           |
| `scroll-padding` | CSS variables reflect sticky heights so focused items are never obscured (SRS-A11-009)                                            |
| `shortcuts`      | Registry with contexts; disabled while typing or when the user turns single-key shortcuts off                                     |

### 10.6 Virtualisation core (REQ-ARC-010)

```ts
// shared/lib/virtual-grid.ts  (illustrative; pure, no React)
export interface GridInput {
  count: number
  viewportWidth: number
  viewportHeight: number
  scrollTop: number
  minItemWidth: number
  gap: number
  aspect: number // width / height, e.g. 1.5
  paddingX: number
  paddingY: number
  overscanRows: number
}
export interface GridLayout {
  columns: number
  itemWidth: number
  itemHeight: number
  rowHeight: number
  totalHeight: number
  firstRow: number
  lastRow: number
  items: ReadonlyArray<{ index: number; x: number; y: number }>
}
export function computeGrid(i: GridInput): GridLayout {
  const cols = Math.max(1, Math.floor((i.viewportWidth - 2 * i.paddingX + i.gap) / (i.minItemWidth + i.gap)))
  const itemWidth = (i.viewportWidth - 2 * i.paddingX - i.gap * (cols - 1)) / cols
  const itemHeight = itemWidth / i.aspect
  const rowHeight = itemHeight + i.gap
  const rows = Math.ceil(i.count / cols)
  const first = Math.max(0, Math.floor((i.scrollTop - i.paddingY) / rowHeight) - i.overscanRows)
  const last = Math.min(
    rows - 1,
    Math.ceil((i.scrollTop + i.viewportHeight - i.paddingY) / rowHeight) + i.overscanRows
  )
  const items = []
  for (let r = first; r <= last; r++)
    for (let c = 0; c < cols && r * cols + c < i.count; c++)
      items.push({ index: r * cols + c, x: i.paddingX + c * (itemWidth + i.gap), y: i.paddingY + r * rowHeight })
  return {
    columns: cols,
    itemWidth,
    itemHeight,
    rowHeight,
    totalHeight: i.paddingY * 2 + rows * rowHeight - i.gap,
    firstRow: first,
    lastRow: last,
    items
  }
}
```

The React hook `useVirtualGrid` measures the container (`ResizeObserver`), reads `scrollTop` on scroll (passive, rAF-throttled), and renders absolutely positioned items. It exposes `scrollToIndex`, keeps the focused index mounted, and provides `aria-rowcount`/`aria-rowindex` for grid semantics (SRS-LIB-004). Property tests: no overlap, monotonic ranges, index bounds, stable under resize.

### 10.7 Routing (REQ-ARC-009)

A typed route table (`welcome | library | develop | compare`) plus overlays; `history.pushState` on transitions; `popstate` closes an open overlay first, then navigates; screens are `React.lazy`. The route state lives in `prefs`-independent store state and is restored on reload only if the project can be re-opened, otherwise Welcome. No router dependency (ADR-0004).

### 10.8 Error boundaries and toasts

`GlobalErrorBoundary` (baseline) plus per-screen boundaries with a recovery action; toasts use the announcer and never steal focus.

## 11. PWA, service worker and updates

- Workbox precache: shell, self-hosted font, locale chunks; runtime CacheFirst for `models|ort` and `*.wasm` (SRS-PWA-001).
- **Update controller** (`app/pwa/update-controller.ts`): new SW installs and **waits**; `status.updateReady = true`; UI shows the notice; activation (`skipWaiting` + reload) happens on the next project open or explicit action, never during an active editing session (SRS-PWA-002). Old caches are cleaned only after the new SW is active and no client uses them (SRS-PWA-004).
- Security-critical updates may use an "urgent" flag in `version.json` to prompt more prominently (still user-confirmed) — proposal in doc 08 §12.

## 12. Performance design

### 12.1 Budgets and measurement

Budgets are those in SRS §14.1 (values fixed in P0). Measurement harness (Playwright + Chromium DevTools protocol): CPU throttle 4×, Slow-4G network, scripted scenarios — _open project_, _scroll grid 10k_, _drag Exposure 5 s_, _switch photo_, _export 24 MP_ — collecting INP, long tasks, scripting time per frame, heap; results compared to committed baselines with a tolerance band (median of N runs, p95 reported).

### 12.2 Techniques

| Area      | Technique                                                                                                                                                                         |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React     | Per-parameter selectors, stable props, no inline objects in hot components, React Compiler only after measurement, `useDeferredValue`/transitions for histogram/thumbnail updates |
| Render    | rAF coalescing, texture pool, program cache, no readbacks on the frame path, histogram from a throttled clean target                                                              |
| Lists     | In-repo virtual grid, thumbnails at three sizes, decode off the main thread, object-URL LRU                                                                                       |
| Loading   | Route-level code splitting; lazy ORT, LibRaw, UTIF, exifreader; locale chunks; models fetched on first use                                                                        |
| CSS/fonts | One font file family; no blur/backdrop; transitions on `opacity`/`transform` only; `content-visibility: auto` where safe                                                          |
| Workers   | RAW decode, AI inference and export off the main thread; typed protocol; transferables                                                                                            |
| Memory    | Bounded caches; downscaled preview as the working source; tiled path for very large images                                                                                        |

### 12.3 Chunk plan (sizes fixed in P0)

`entry` (shell + Welcome) · `route-library` · `route-develop` · `vendor-react` · `vendor-ui` (Base UI parts) · `engine-render` · `dialog-export` · `dialog-settings` · `locale-en` · `locale-id` · lazily `lib-libraw` (in worker), `lib-ort`, `lib-utif`, `lib-exifreader`. `size-limit` enforces per-chunk budgets (SRS-NFR-005).

## 13. Feature designs (new)

| Feature                     | Design summary                                                                                                                                                            | SRS             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| XMP read-back               | §9.6; reuses the writer's mapping table inverted; option checkbox on Import; precedence LUMEN sidecar > XMP                                                               | SRS-FTR-001…005 |
| Range masks (after R4)      | New mask kinds in the registry; GPU evaluation from source colour/luminance with tolerance/feather; picker by canvas click or numeric input; golden tests                 | SRS-FTR-010…012 |
| Lens profiles (conditional) | Compact JSON profile database built at build time from an open-licensed source; lazy chunk; EXIF match; manual override                                                   | SRS-FTR-020/021 |
| Tiled rendering (after R4)  | §6.6                                                                                                                                                                      | SRS-FTR-030/031 |
| Diagnostics                 | `features/help` builds a text bundle from `caps`, build info and a bounded in-memory error ring buffer (no file names); review dialog then clipboard write on user action | SRS-FTR-040/041 |
| Model manifest              | §8.3                                                                                                                                                                      | SRS-FTR-050…052 |

## 14. Cross-cutting concerns

### 14.1 Error model

Engine functions return `Result<T, EngineError>` or throw `EngineError` with `code` (`E_RAW_DECODE`, `E_TIFF_LIMIT`, `E_MODEL_MISSING`, `E_MODEL_INTEGRITY`, `E_STORAGE_FULL`, `E_PERMISSION`, `E_GPU_LOST`, …), never strings for users. The UI maps codes to localised messages and recovery actions. Every `catch` either handles, converts to a code, or rethrows; no silent swallow (OWASP A10:2025).

### 14.2 Observability without telemetry

No network telemetry (A-11). Development: console logger behind `import.meta.env.DEV`. Production: an in-memory ring buffer (last N sanitised events) feeding **Copy diagnostics** only.

### 14.3 Feature flags

Build-time flags (`VITE_FLAG_*` → constants in `shared/config/flags.ts`) so disabled code is removed from the bundle; runtime user-facing options live in `prefs`.

### 14.4 Security design summary

Same-origin only; CSP as document-scoped `<meta>`; COOP/COEP/CORP and other headers from hosting; Trusted Types trial (report-only); model integrity; bounded parsers; forbidden-dependency guard. Details and threat model: [Security](Security.md).

## 15. Build, CI/CD and environments

| Item          | Design                                                                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bundler       | Vite; plugins retained: React, PWA (Workbox), CSP `<meta>` injector, ORT alias                                                                                                                                            |
| Scripts (new) | `check:deps` (forbidden deps), `check:cycles`, `check:i18n`, `check:tokens` (contrast + literals), `test:golden`, `test:a11y`, `test:e2e`, `size`, `perf`, `sbom`                                                         |
| Pre-commit    | lefthook: ESLint (staged), Prettier check, typecheck (unchanged)                                                                                                                                                          |
| CI stages     | **Fast (every push, ≤ 10 min):** lint, typecheck, unit, i18n, deps, cycles, tokens · **Slow (PR/nightly):** golden (Chromium, software GL), e2e + axe (Chromium; smoke on Firefox/WebKit), visual, size, perf, audit/SBOM |
| Environments  | Local dev (headers on) · **Preview channel** per PR (Firebase Hosting preview) · Canary URL (opt-in testers) · Production · Previous-build URL (rollback, N = 2 releases)                                                 |
| Release       | SemVer; Conventional Commits; `CHANGELOG.md`; tag; deploy; post-deploy check (`crossOriginIsolated`, RAW decode smoke, headers)                                                                                           |
| Artifacts     | Traces, screenshots, golden diffs, bundle report attached to CI runs                                                                                                                                                      |

An illustrative CI outline (platform-agnostic; adapt to the chosen CI):

```yaml
jobs:
  fast:
    {
      steps:
        [
          install --frozen-lockfile --ignore-scripts,
          lint,
          typecheck,
          test:unit,
          check:deps,
          check:cycles,
          check:i18n,
          check:tokens
        ]
    }
  slow: { needs: fast, steps: [build, test:golden, test:e2e, test:a11y, size, perf, audit, sbom] }
  deploy: { needs: slow, if: main, steps: [firebase deploy --only hosting, post-deploy-check] }
```

## 16. Testability design

Seams for testing: engine without DOM framework; `InMemoryStorage`; `createAppStore()` per test; pure cores (virtual grid, migrations, mappers, formatters) with property tests; deterministic seeds (grain); software-GL reference for golden images; frozen v1.3.0 hydrate for compatibility tests; announcer with a test double. Details in [Test Plan](Test-Plan-and-QA.md).

## 17. Delivery plan (work packages)

Effort in person-days (5 days/week). Totals match PRD §9.2: P0 ≈ 15, P1 ≈ 59, P2 ≈ 88, P3 ≈ 36, P4 ≈ 29 (≈ 227 days ≈ 45 weeks).

| WP          | Deliverable                                                                                           | Days | Depends on | SRS / REQ                        |
| ----------- | ----------------------------------------------------------------------------------------------------- | ---- | ---------- | -------------------------------- |
| **P0**      |                                                                                                       |      |            |                                  |
| WP-0.1      | Golden-image suite from v1.3.0 (both backends, software GL)                                           | 4    | —          | SRS-ENG-002/003, REQ-TST-001     |
| WP-0.2      | Compatibility corpus + frozen v1.3.0 hydrate                                                          | 2    | —          | SRS-DAT-001/005                  |
| WP-0.3      | Baseline measurements and low-end profile; fix TBC budgets                                            | 3    | —          | SRS-NFR-001…007                  |
| WP-0.4      | CI guards: cycles, forbidden deps, tokens, size, axe smoke                                            | 2    | —          | SRS-ARC-005/013, SRS-NFR-005     |
| WP-0.5      | Code audit vs docs; reconcile paths/names; update this SDD                                            | 2    | —          | R-10                             |
| WP-0.6      | Verify shadcn 4.21.0 + Base UI part availability; ADRs 0001–0015 accepted/rejected                    | 2    | —          | SRS-UIK-001/002                  |
| **P1 (R1)** |                                                                                                       |      |            |                                  |
| WP-1.1      | Scaffolding: folders, aliases, lint boundaries, `features.graph.json`                                 | 3    | WP-0.4     | SRS-ARC-001…004                  |
| WP-1.2      | Backfill tests for BL behaviours before moving (test-before-move)                                     | 5    | WP-0.1/0.2 | SRS-BL-013                       |
| WP-1.3      | Engine extraction (render, codec, color, platform), `RenderController`, `RendererLease`               | 12   | WP-1.1/1.2 | SRS-ARC-004/006/008, SRS-ENG-*   |
| WP-1.4      | Store split into `shared/store` + `app/persistence`; schema version + migrations                      | 8    | WP-1.2     | SRS-ARC-007, SRS-DAT-001…006     |
| WP-1.5      | Deduplicate utilities; demo seeding out of prod                                                       | 3    | WP-1.3     | SRS-ARC-008/010                  |
| WP-1.6      | Decompose ImageViewer, AdjustmentPanel, xmp cluster, AI ops                                           | 10   | WP-1.3/1.4 | SRS-ARC-009                      |
| WP-1.7      | In-repo virtual grid + filmstrip; scroll restore                                                      | 5    | WP-1.1     | SRS-ARC-012, SRS-LIB-001…003/006 |
| WP-1.8      | Typed route table + history integration                                                               | 3    | WP-1.1     | SRS-ARC-011                      |
| WP-1.9      | Performance foundation: selectors, hot-path isolation, React Compiler evaluation                      | 5    | WP-1.6     | SRS-NFR-003/008                  |
| WP-1.10     | R1 release: parity green, perf gain shown                                                             | 5    | all P1     | REQ-PRF-006                      |
| **P2 (R2)** |                                                                                                       |      |            |                                  |
| WP-2.1      | Tokens, font swap, brand assets, theme script                                                         | 4    | WP-1.10    | SRS-UIK-006, SRS-DSN-001/007     |
| WP-2.2      | Primitives (Button, Input, Checkbox, Switch, Select, Tabs, Toggle, Accordion)                         | 10   | WP-2.1     | SRS-UIK-001…003                  |
| WP-2.3      | Overlays (Dialog/Sheet, Popover, Tooltip, Menu, ContextMenu) + a11y infra                             | 8    | WP-2.2     | SRS-CTL-018, SRS-A11-006/008     |
| WP-2.4      | AdjustmentSlider family + NumberField + live/commit hooks                                             | 12   | WP-2.2     | SRS-CTL-001…009                  |
| WP-2.5      | Domain controls (ColorWheel, Histogram, tool rail, filmstrip items)                                   | 8    | WP-2.4     | SRS-CTL-010                      |
| WP-2.6      | Panels (Edit sections per IA, Library sidebar, Info panel, history/snapshots tabs)                    | 12   | WP-2.4/2.5 | SRS-DSN-008                      |
| WP-2.7      | Screens and dialogs (Welcome, Library, Develop, Compare, Import, Export, Sync, Enhancement, Settings) | 16   | WP-2.6     | SRS-DSN-001/003                  |
| WP-2.8      | i18n infrastructure + string extraction (en) + pseudo-locale                                          | 8    | WP-2.2     | SRS-I18-001…010                  |
| WP-2.9      | Storybook (narrowed if needed), screenshot baselines, axe in e2e                                      | 8    | WP-2.7     | SRS-UIK-005, SRS-NFR-024/025     |
| WP-2.10     | Preference migration, PWA update controller, canary, R2 release                                       | 2    | WP-2.7     | SRS-DSN-005, SRS-PWA-002         |
| **P3 (R3)** |                                                                                                       |      |            |                                  |
| WP-3.1      | Accessible spatial tools (crop, gradients, clone/heal, reorder, zoom/swipe alternatives), announcer   | 14   | WP-2.7     | SRS-CTL-011…017, SRS-A11-010     |
| WP-3.2      | Grid semantics and roving focus in virtualised lists                                                  | 3    | WP-1.7     | SRS-LIB-004                      |
| WP-3.3      | Performance tuning on low-end profile; soak test                                                      | 8    | WP-2.7     | SRS-NFR-002…006                  |
| WP-3.4      | Indonesian completion, glossary, owner review; completeness gate                                      | 4    | WP-2.8     | SRS-I18-005/011/012              |
| WP-3.5      | WCAG 2.2 AA audit, AT matrix, cross-browser run                                                       | 7    | WP-3.1     | SRS-A11-001…017, SRS-NFR-023/027 |
| **P4 (R4)** |                                                                                                       |      |            |                                  |
| WP-4.1      | XMP read-back                                                                                         | 10   | WP-1.4     | SRS-FTR-001…005                  |
| WP-4.2      | Diagnostics; model manifest and integrity; contract test                                              | 5    | WP-1.3     | SRS-FTR-040…052, SRS-CON-005/018 |
| WP-4.3      | Trusted Types report-only; SBOM, audit, CI hardening; export privacy                                  | 5    | WP-0.4     | SRS-NFR-010…019                  |
| WP-4.4      | Upgrade/rollback rehearsal; docs and handover drill; release                                          | 9    | all        | SRS-DAT-010, SRS-ARC-016/018     |

Branching: trunk-based, short-lived branches, flags for unfinished work; each WP ends in a shippable state.

## 18. Traceability (SRS → SDD)

| SRS area | SDD sections                         |
| -------- | ------------------------------------ |
| CON      | §1.3, §3.5, §6, §8.3, §9, §10.2, §11 |
| BL       | §4, §16, §17 (WP-1.2)                |
| ARC      | §2, §3, §4, §5, §17                  |
| UIK, DSN | §10.1, §10.2, §4.1                   |
| CTL      | §5.2, §10.4, §10.5                   |
| A11      | §10.4, §10.5, §10.6                  |
| LIB      | §10.6, §10.5                         |
| ENG      | §6                                   |
| DAT      | §9                                   |
| I18      | §10.3                                |
| PWA      | §11                                  |
| FTR      | §6.6, §8.3, §9.6, §13                |
| NFR      | §12, §14, §15, [08 Security]         |

## 19. Architecture decision records (index)

All fifteen were accepted or amended in P0 (WP-0.6); the full records are in [`docs/adr/`](../adr/README.md). Amendments from measurement: ADR-0003 (slice stays `ui`), 0006 (CLI command, `cn`, Base UI behaviour differences), 0008 (`version` string exists), 0009 (per-backend goldens), 0013 (ratchet).

| ADR      | Decision                                                                                            |
| -------- | --------------------------------------------------------------------------------------------------- |
| ADR-0001 | Feature-based structure with `app / features / shared / engine`                                     |
| ADR-0002 | React-free `engine`; errors as codes; no user strings                                               |
| ADR-0003 | One store composed from four cross-feature slices; feature-local state stays local                  |
| ADR-0004 | Routing by typed route table + history; no router dependency                                        |
| ADR-0005 | In-repo virtualisation core                                                                         |
| ADR-0006 | UI kit: shadcn on Base UI + native + custom domain controls; no Radix                               |
| ADR-0007 | Small typed i18n catalogue + `Intl`; revisit if rules outgrow it                                    |
| ADR-0008 | Additive schema evolution with a frozen v1.3.0 hydrate for compatibility tests                      |
| ADR-0009 | Golden images rendered on a deterministic software GL; tolerance from measurement                   |
| ADR-0010 | Single font family (Inter Variable) with tabular numerals                                           |
| ADR-0011 | Model manifest with SHA-256 verification                                                            |
| ADR-0012 | Trusted Types in report-only mode first                                                             |
| ADR-0013 | Forbidden-dependency guard (Radix, TanStack) in CI                                                  |
| ADR-0014 | React Compiler adopted only after P1 measurement                                                    |
| ADR-0015 | Storybook (narrowed) for component docs and interaction checks; screenshot baselines via Playwright |

## 20. Risks and open items

| ID   | Item                                                                                            | Mitigation                                  |
| ---- | ----------------------------------------------------------------------------------------------- | ------------------------------------------- |
| R-10 | Design written from a summary and graph, not source                                             | WP-0.5 audit; update this SDD               |
| D-01 | Some Base UI parts may lack a needed behaviour (e.g. context-menu touch, select virtualisation) | Spike in WP-0.6; custom fallback per matrix |
| D-02 | Software-GL golden references may differ from real GPUs                                         | Tolerance from measurement; real-GPU smoke  |
| D-03 | Slider on a native range input vs Base UI Slider — pick in WP-2.4 by prototype                  | Prototype both; choose by a11y + perf       |
| D-04 | Trusted Types vs LibRaw/ORT dynamic code                                                        | Report-only first; targeted policy          |

## 21. Revision history

| Version | Date       | Change                                             |
| ------- | ---------- | -------------------------------------------------- |
| 0.1     | 2026-09-19 | First draft aligned to PRD 0.3, SRS 0.2, UI/UX 0.1 |
