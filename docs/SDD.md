# System & Technical Design Document (SDD/TDD)

**Product:** RONA v2 (revamp of v1.3.0) · **Document status:** 1.0 · 2026-09-23 · Owner: RONA maintainer (single-developer project, PRD A-03)
**Related:** [README](README.md) · [PRD](PRD.md) · [UI/UX](UIUX-Spec-and-Design-System.md) · [SRS](SRS.md) · [Test Plan](Test-Plan-and-QA.md) · [Principles](Engineering-Principles.md) · [Security](Security.md)

> **Reading note.** This SDD began as the **target design** and the **migration path** from the v1.3.0 code, written from `PRODUCT_KNOWLEDGE.md` and a code graph. Since then the sections on structure (§2, §3), state (§5), rendering (§6), workers, UI runtime, PWA, build and the ADR index have been brought in line with the source tree; §4 (migration map) and §17 (delivery plan) stay as the historical record of the revamp and name paths that no longer exist. Where the code and this document differ, the code wins.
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
      UI["React UI (features + shared/components)"]
      ST["Zustand store (app/stores slices)"]
      RC["RenderController (engine, no React)"]
      PS["Persistence (app/stores/persistence, saver in core/project)"]
    end
    subgraph Workers["Workers"]
      W1["libraw-wasm worker (LibRaw WASM, its own)"]
      W2["ONNX Runtime wasm.proxy worker"]
      W3["export.worker: engine renderer + encoders"]
      W4["linear.worker: RAW to linear image (ADR-0057)"]
      W5["codec.worker: JPEG XL, JPEG 2000, 16-bit files, DNG expansion (ADR-0059)"]
      W6["photo-match.worker: colour match to the camera's JPEG (ADR-0032)"]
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
  UI --> W4
  W3 --> GPU
  CA --> UI
  UI --> LS
```

### 2.2 Layering

Four top-level source areas (plus `src/test/`) with a strict, lint-enforced direction (SRS-ARC-001…004, ADR-0020; folder layout ADR-0053, `modules/` is now `features/`):

```mermaid
flowchart LR
  app["app"] --> modules["features/* (routes.ts / index.ts only)"]
  app --> core["core"]
  app --> shared["shared"]
  modules --> stores["app/stores · app/config · app/router/paths"]
  modules --> core
  modules --> shared
  shared --> core
  core --> entities["core/entities"]
```

| Area         | Responsibility                                                                                          | May import                                                                                            | Must not import                      |
| ------------ | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `core`       | React-free engine: data model, edit rules, render, codecs, color, ai, export, project, workers, storage | `core` only (own typecheck: `tsconfig.core.json`)                                                     | `react`, `app`, `features`, `shared` |
| `shared`     | Code used by 2+ features: components, hooks, helpers, services, events, i18n runtime                    | `shared`, `core`; `shared/services/<name>` and a complex `shared/components/<name>` also `app/stores` | `app` (else), `features`             |
| `features/*` | One folder per feature (route or modal)                                                                 | itself, `app/stores`, `app/config`, `app/router/paths`, `core`, `shared`                              | another feature, the rest of `app`   |
| `app`        | Bootstrap, providers, router, AppShell, modal host, global stores, config, i18n merge                   | everything; a feature only through `routes.ts` / `index.ts`                                           | a module's internals                 |

### 2.3 Engine sub-layering

```mermaid
flowchart LR
  util["core/helpers"] --> domain["core/entities"]
  domain --> color["core/color"]
  color --> codec["core/codecs"]
  domain --> render["core/render"]
  color --> render
  domain --> edit["core/edit"]
  domain --> ai["core/ai"]
  render --> exp["core/export"]
  storage["core/storage"] --> project["core/project"]
  edit --> project
```

Engine code never produces user-facing strings: it throws or returns **typed error codes** (§14.1) and the UI translates them (REQ-I18-001). Since ADR-0058, `core` also knows nothing about the bundler or the interface language (lint: `rona/no-bundler-syntax`, restricted imports): `app/services/configure-core.service.ts` hands it, once at start, the model folder and ONNX Runtime addresses (`configureAi`), the words for a failed browser-storage write, and the dev-build profiler. File pickers, downloads, `debounce` and the crop menu labels live in `shared` and `features`. The edit rules (history, undo, batch edits and their revert, snapshots, masks, setting one value) are pure functions in `core/edit`: they take a photo's record and return only the fields they change, and the stores assign them.

**Where the work lives (ADR-0058).** The modules this document names under `shared/services`, `features/*/services` and `app/stores/persistence` keep their paths and exports, but they are wiring: they read the store, word errors, show progress and hand the engine what it needs. The work is in `core`: previews, thumbnails, caches, LUTs and photo match in `core/render`; the export queue, jobs, file names and targets in `core/export`; AI inference and the model store in `core/ai`; the journal, the save queue with its project lock and version check, the shared catalog, open and save, and import in `core/project`.

**The five doors.** `core/{edit,render,export,project,ai}/index.ts` are the only static way into those engines from outside `core` (lint `rona/core-door`); a dynamic `import()` of a file stays allowed for code splitting, and workers and engines import each other directly. `core`'s general helpers reach the app through `shared/helpers/core.helpers.ts`. Every zustand store is a `zustand/vanilla` store; `shared/helpers/bind-store.helpers.ts` is the one place that turns it into a React hook. `e2e/headless/` proves the engine with no React on the page (`bun run test:headless`): import, decode, preset, undo, export. Since ADR-0020, AI session/inference lives in `core/ai/` and the storage adapters (OPFS/IDB/File System Access) in `core/storage/`. ADR-0018 still holds: RAW decode and AI inference already run off the main thread (libraw-wasm's own internal Web Worker; ONNX Runtime Web's `wasm.proxy` worker). RONA authors two worker files: `core/workers/export.worker.ts` and, since ADR-0057, `core/workers/linear.worker.ts` (a RAW's pixels to its linear image, the Smart Preview cache codec; main-thread fallback).

## 3. Code structure

### 3.1 Target tree

Restructured in 2026-09 (ADR-0020, ADR-0021) and reshaped into a feature-based layout in 2026-12 (ADR-0053: `modules/` → `features/`, kind-folder barrels, `locales/` per owner, tests beside their unit). The earlier trees are in ADR-0001/0017/0020.

```
src/
├── app/
│   ├── main.tsx  App.tsx  theme-init.ts   services/ (init, pwa, update-controller, runtime-errors, trusted-types-policy,
│   │                  mcp-start, mcp-bridge/, configure-core, storage-boot, ort-wasm)
│   ├── router/        index.tsx (wouter switch + boot restore gate), paths.ts (the only URL builder),
│   │                  constants/routes.constants.ts (collects every /src/features/*/routes.ts; assertUniquePaths),
│   │                  services/route-sync, helpers/guards, screens/ResumeProject.tsx,
│   │                  layouts/ (AppShell.tsx, navbar/ — renders the route's navbarActions, banners/, status-bar/,
│   │                  hooks/useGlobalShortcuts.ts)
│   ├── modals/        ModalHost.tsx (renders modal features from ui flags), constants/modal-host.constants.ts
│   │                  (glob of /src/features/*/index.ts → `modal`)
│   ├── stores/        index.ts (one zustand store, `rona-store`: catalog, ui, status, mcp slices): project/catalog/status/ui/preferences/mcp .store.ts,
│   │                  catalog/*.store.ts, persistence/, services/modal-registry (registerModals / hasModal),
│   │                  constants/ helpers/ types/ — app-wide state only
│   ├── config/        *.config.ts (app, breakpoints, shortcuts, security-headers, i18n)
│   ├── i18n/          catalogues/{en,id}.ts (merge every src/**/locales part via import.meta.glob), index.ts
│   ├── locales/       the shell's own parts (shell, PWA, errors)
│   ├── providers/     ThemeProvider, ErrorBoundary, RouteErrorBoundary (one per route)
│   ├── styles/        tokens.css, globals.css
│   └── tests/{unit-test,integration-test}/
├── features/
│   ├── welcome/  library/  develop/                          (pages: routes.ts exports `routes`)
│   ├── settings/  import/  export/  diagnostics/  shortcuts-help/  enhance/  preset-sync/  suite-workflow/   (modals: index.ts `modal`)
│   └── <feature>/ routes.ts|index.ts  README.md  pages/<Name>Page.tsx  components/  constants/ types/ helpers/ hooks/ services/ stores/
│                  locales/{en,id}.ts  tests/{unit-test/<kind>,integration-test,e2e-test}/
├── core/              entities/  edit/  render/  codecs/{decode,encode,exif}/  color/  ai/  export/  project/  workers/
│                      storage/  helpers/  constants/  stores/  types/
│                      entities: edit-settings, masks, image-record, project-db, project-db-view, catalog, preset, xmp, mcp-bridge
│                      — each module with its own constants/ types/ helpers/ services/ and tests/{unit-test,integration-test,e2e-test}/
├── shared/
│   ├── components/    ui/ a11y/ rating/ shortcut-key/ (primitives); photo-menu/ ModalFrame/ export-queue/ sync-status/
│   │                  catalog-ambiguity/ ActionHud/ PanelToggle/ ShortcutLegend/ ShortcutsPanel/ (complex, may use the store)
│   ├── services/      catalog/ processing/ enhance/ (store-bound catalog services) + app-wide services (error-log, export-trace, ...)
│   ├── events/        typed bus: on / emit / request (ADR-0021)
│   ├── constants/ types/ helpers/ hooks/
│   ├── i18n/          runtime (registerCatalogues), format, pseudo-locale
│   └── locales/{en,id}.ts   shared words
└── test/              setup.ts, factories.ts, store-test-utils.ts, fake browser/canvas/GPU/IndexedDB helpers,
                       csp-snapshot.test.ts, compat/ (frozen v1.3.0 oracle), fixtures/, fuzz/, support/
```

Every kind folder and component folder has an `index.ts` barrel with explicit named exports (no `export *`).
Playwright specs owned by a feature or a `core` module live in its `tests/e2e-test/`; cross-cutting ones in `e2e/flows`.

The AI model manifest (size/SHA-256/version per bundled `.onnx`) lives in code at
`src/core/ai/helpers/model-manifest.helpers.ts`, verified against the live files by
`src/core/ai/services/model-integrity.service.ts` — there is no separate `manifest.json` beside the models
artifact.

### 3.2 Feature template and public API

A feature **exports only from its entry** (`rona/entry-point`; only `app/i18n` may read `locales/*`):

- A page feature's `routes.ts` exports `routes: RouteEntry[]` (from `@/app/router/paths`), optionally with a lazy
  `navbarActions`. A modal feature's `index.ts` exports `modal: ModalEntry` (from `@/app/stores`). Nothing else.
- Features never import each other. They share app-wide state through `app/stores`, open modals with
  `ui.openModal(id)`, and talk through `shared/events`.
- **One kind per file** (ADR-0021): `constants/x.constants.ts`, `types/x.types.ts` (props included),
  `helpers/x.helpers.ts` (pure), `hooks/useX.ts`, `services/x.service.ts` (classes, facades, I/O, feature
  state), `stores/x.store.ts`; a `.tsx` holds components only. `pages/<Name>Page.tsx` is **composition only**: no hooks, no
  functions (at most 120 lines; other files 300).
- **Barrels** (ADR-0053): every kind folder and component folder has an `index.ts` with explicit named exports; code outside
  the folder imports the barrel, not a file inside (`rona/no-deep-import`, baseline `oxlint/deep-import-baseline.json`).
  Direct imports stay for same-folder files, worker-reachable files, lazy pages, dynamic `import()` and name clashes.
- **Modals and routes are discovered, not registered.** `app/router` globs `/src/features/*/routes.ts`; `app/modals` globs
  `/src/features/*/index.ts` for `modal` and fills a registry in `app/stores` (`registerModals` / `hasModal`), so a menu hides
  the items of a removed feature. Each route sits in a `RouteErrorBoundary` (DS `EmptyState`, `role="alert"`, "Try again";
  "Reload" after a chunk-load failure). `scripts/check-feature-removal.ts` proves a feature can be deleted.
- **Messages** live in `locales/{en,id}.ts` at the deepest unit that uses the keys (42 parts). `app/i18n/catalogues/{en,id}.ts`
  merge them by `import.meta.glob` (one lazy chunk per locale; a duplicate key throws in dev/tests); `app/config/i18n.config.ts`
  holds the locales and fallback, handed to the shared runtime through `registerCatalogues`.
- State only this feature reads lives in its `stores/` (never persisted).
- Code used by a second feature moves to `shared/`. A complex shared component gets its own `shared/components/<name>/`
  folder, laid out like a feature, which may use the global store (ADR-0020).
- Tests live in `<unit>/tests/unit-test/<kind>/`, `<unit>/tests/integration-test/` and (features, `core` modules)
  `tests/e2e-test/`; a test of a `core` module lives in `src/core/<module>/tests/` (`check:layout`);
  component docs live in the suite design system's Storybook, outside this repository. `bun run test:unit`, `test:integration`, `test:all`.
- One path alias: `@/` → `src/`.

### 3.3 Naming and conventions

Files `kebab-case` with a kind suffix (`x.helpers.ts`, `x.constants.ts`, `x.service.ts`, …); component files and component
folders that have a same-named entry `PascalCase` (`pages/DevelopPage.tsx`); hooks `hooks/useX.ts`; engine classes `PascalCase`,
functions `camelCase`; constants `SCREAMING_SNAKE`; types `PascalCase`;
error codes `E_AREA_REASON`. i18n keys `feature.area.name` (e.g. `develop.light.exposure`). Comments explain **why**
(v1.3.0 rule retained). `rona/filename-convention` checks the file names.

### 3.4 Dependency rules

The feature graph (`features.graph.json`) was removed with ADR-0020: there are no feature-to-feature edges at all.
Direction is `features → app/stores, app/config, app/router/paths, shared, core`; `shared → core`
(`shared/services` and complex shared components also `app/stores`); `core → core` only. The full table is in CONTRIBUTING §2.

### 3.5 Enforcement (lint and CI)

| Rule                                                                          | Tool                                                                                                                                   | SRS                      |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Layer direction (`core ← shared ← features ← app`), feature entry points only | custom oxlint rules `rona/element-types`, `rona/entry-point`, `rona/no-deep-import`, `no-restricted-imports` for `src/core`            | SRS-ARC-003/004          |
| Engine reached through its five doors (ADR-0058)                              | custom oxlint rule `rona/core-door`                                                                                                    | SRS-ARC-004              |
| `core` knows no bundler, React or DOM globals                                 | `rona/no-bundler-syntax`, `no-restricted-globals` (not `core/storage`), `bun check` over `tsconfig.core.json`                          | SRS-ARC-004              |
| Source layout and where `core` tests live                                     | `scripts/check-layout.ts` (`bun run check:layout`)                                                                                     | SRS-ARC-001              |
| One kind per file; composition-only views (ADR-0021)                          | `scripts/check-separation.ts` (TypeScript API, baseline 0)                                                                             | SRS-ARC-002              |
| No cycles                                                                     | `scripts/check-cycles.ts` (Vite's parser, type-only imports ignored, lazy `import()` counted; baseline `scripts/guards-baseline.json`) | SRS-ARC-005              |
| No `radix-ui`, `@radix-ui/*`, `@tanstack/*`, `asChild`                        | `scripts/check-deps.ts` (`bun run check:deps`)                                                                                         | SRS-ARC-013, SRS-UIK-003 |
| No `innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function`             | No dedicated rule is configured today (`react/no-danger-with-children` only); held by review and the Trusted Types report-only trial   | SRS-ARC-015              |
| No colour literals in components                                              | `scripts/check-tokens.ts` (`bun run check:tokens`, ratchet baseline)                                                                   | SRS-UIK-006              |
| No string literals in JSX text / a11y attributes                              | `bun run check:i18n` (literal scanner)                                                                                                 | SRS-I18-001              |
| File size (300 code lines, pages 120; ratchet at 400)                         | oxlint `rona/max-lines`, `scripts/check-file-size.ts` (`bun run check:files`); no function-size or complexity rule is configured       | SRS-ARC-009              |
| Accessibility lint                                                            | oxlint `jsx-a11y`                                                                                                                      | SRS-A11-001              |
| Duplicate code                                                                | Not adopted as a CI percentage gate (no `jscpd`); enforced by the `ponytail:` single-definition-plus-re-export pattern and review      | SRS-ARC-008              |

## 4. Migration map (v1.3.0 → v2)

The migration follows the strangler approach (PRD §9.1): move code behind stable seams, keep tests green, one seam at a time. _Paths marked (confirm) come from the product knowledge and graph._

### 4.1 File and module map

> Historical: the v1 → v2 revamp map (P0–P1). The current layout is §3.1 (ADR-0020); the `features/…` targets below were later moved to `features/`, `core/` and `app/stores`.

| v1.3.0 location (confirm)                                                                          | v2 location                                                                                          | Notes                                                                                                            |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `features/image-processing/lib/engine/{renderer,webgl-renderer,webgpu-renderer,cpu-renderer}`      | `core/render/{renderer.ts, webgl2/, webgpu/, cpu/}`                                                  | Interface first; backends move unchanged                                                                         |
| `…/engine/{shaders,webgpu-shaders}`                                                                | `core/render/shaders/` (+ `passes/`)                                                                 | One file per pass; shared coverage GLSL kept single-sourced                                                      |
| `…/engine/{retouch,crop-math,lut,histogram,brush-raster}`                                          | `core/render/{retouch,crop-math,lut,histogram,brush-raster}.ts`                                      | Pure modules                                                                                                     |
| `features/image-processing/lib/use-render-pipeline.ts`                                             | `core/render/controller/` + `features/develop/hooks/use-render-controller.ts`                        | Split into controller (engine) and thin hook                                                                     |
| `…/api/{thumbnail-service,preview-render,render-image}`                                            | `core/render/thumbnails.ts`, `core/render/preview.ts`; UI glue in `shared/services/processing/api`   | Single renderer-lifecycle helper (kills duplicate `ensureRenderer`)                                              |
| `entities/adjustment/model/{types,defaults}`                                                       | `core/entities/edit-settings/`                                                                       | + param metadata (`LIGHT_PARAMS`, …) as single source of ranges                                                  |
| `entities/mask`, `features/masking/lib` (`mask-model`)                                             | `core/entities/masks/`                                                                               | Mask-kind registry (§5.4)                                                                                        |
| `entities/{image,project,preset}`                                                                  | `core/entities/{image-record,project-db,preset}/`                                                    | Schema + migrations under `project-db/`                                                                          |
| `features/masking/api/ai-mask.ts`                                                                  | `features/masking/api/ai-mask.ts` (unchanged)                                                        | `engine/ai` move deferred, not rejected — see ADR-0018                                                           |
| `features/ai-enhance/api/{ai-session,ai-image-ops,enhance-image}`                                  | `features/ai/api/{ai-session,ai-image-ops,enhance-image}`                                            | Renamed feature; `engine/ai` move deferred (ADR-0018)                                                            |
| `features/ai-enhance/lib/{auto-enhance,auto-enhance-cnn}`                                          | `features/ai/lib/{auto-enhance,auto-enhance-cnn}`                                                    | Contract test with training `param_spec.json`                                                                    |
| `helpers/image-decoders`                                                                           | `core/codecs/decode/`                                                                                | RAW decode runs inside libraw-wasm's own internal Web Worker, not a RONA-authored `engine/workers/raw.worker.ts` |
| `helpers/image-encoders` (16-bit PNG/TIFF, ICC, DNG)                                               | `core/codecs/encode/`                                                                                | `u16` writers consolidated                                                                                       |
| `helpers/exif-parser` (read + write)                                                               | `core/codecs/exif/`                                                                                  | JPEG APP1 helpers single-sourced                                                                                 |
| Colour conversion, ICC embedding, colour math                                                      | `core/color/`                                                                                        | One `clamp01`                                                                                                    |
| `core/storage/{storage, OPFS/IDB clients, filesystem-api}`                                         | `core/storage/` (unchanged)                                                                          | `engine/platform` move deferred, not rejected — see ADR-0018 (§9.4)                                              |
| `app/config/{constants,shortcuts,breakpoints}`                                                     | `app/config/`; shortcut registry → `features/shortcuts`                                              | —                                                                                                                |
| `shared/ui/*` (Radix wrappers)                                                                     | `shared/ui/*` (Base UI / native / custom)                                                            | Component-by-component (§10.1)                                                                                   |
| `shared/lib/{cn,debounce,formatters,deepClone}`                                                    | `shared/lib` and `core/lib`                                                                          | Pure helpers → `core/lib`; UI helpers → `shared/lib`                                                             |
| `app/store/{types,slices/*}`                                                                       | `app/stores/*.store.ts`                                                                              | Four slices retained (§5)                                                                                        |
| `app/store/db-sync.ts`                                                                             | `app/stores/persistence/db-sync.service.ts`                                                          | Subscribes to the store; slices no longer import it                                                              |
| `app/{main,init,App}.tsx`, `app/styles`                                                            | `app/…`                                                                                              | Routing by state → typed route table                                                                             |
| `pages/{welcome,library,develop}`                                                                  | `features/{welcome,library,develop}` screens                                                         | Pages become feature entry components                                                                            |
| `widgets/image-viewer`                                                                             | `features/develop/components/viewer/` (+ `crop/`, `masks/`, `retouch/`)                              | Decomposed per tool (§4.2)                                                                                       |
| `widgets/adjustment-panel`                                                                         | `features/develop/components/edit-panel/` (one file per section)                                     | §4.2                                                                                                             |
| `widgets/{masking-panel}`                                                                          | `features/masking/components/`                                                                       | —                                                                                                                |
| `widgets/{histogram,filmstrip,side-toolbar,develop-left-panel,develop-toolbar-mobile}`             | `features/develop/components/…`                                                                      | Tool rail replaces side toolbar                                                                                  |
| `widgets/{image-grid,catalog-sidebar,metadata-panel,compare-view}`                                 | `features/{library,metadata,compare}/components/`                                                    | Grid on the in-repo virtual core                                                                                 |
| `widgets/{import-dialog,export-dialog,sync-dialog,status-bar,top-navbar}`                          | `features/{import,export,presets,shell}/components/`                                                 | —                                                                                                                |
| `features/{catalog,rating-labeling,photo-actions,history,presets,export,crop-transform,shortcuts}` | `features/{catalog,metadata,history,presets,export,develop,shortcuts}`                               | `crop-transform` → `develop/lib/crop`; `photo-actions` → `catalog/api`                                           |
| `shared/services/catalog/dev/seed-demo` (Demo Seeding)                                             | `dev-tools/` (excluded from `dist`) or dynamic import behind `import.meta.env.DEV`                   | SRS-ARC-010                                                                                                      |
| `src/core/ai/models/*`, `MODEL_VERSIONS`                                                           | `core/ai/models/` (files) + `core/ai/helpers/model-manifest.helpers.ts` (manifest, in code not JSON) | §8.3                                                                                                             |

### 4.2 Hotspot decomposition plans

| Hotspot (cohesion)                     | Split into                                                                                                                                                                                                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ImageViewer` (0.06)                   | `Viewer` (canvas host, zoom/pan) · `CropOverlay` · `MaskGizmos` · `RetouchOverlay` · `TransformPulse` · `use-viewer-input` (pointer/keyboard/touch) · `use-render-controller`; each tool owns its keyboard and numeric alternatives                            |
| `AdjustmentPanel` (0.06)               | `EditPanel` shell · `LightSection` · `ColorSection` (+ `ColorMix`, `Grading`, `Lut`) · `EffectsSection` · `DetailSection` · `OpticsSection` · `GeometrySection` · shared `ParamRow`/`AdjustmentSlider`; `sampleActiveImageData` → `core/ai/auto-enhance` input |
| `xmp.ts` cluster (0.06)                | `core/entities/xmp/` (key mapping, both directions) · `features/develop/components/presets` · `core/export/types/export.types.ts` · built-in presets in `core/entities/preset`                                                                                 |
| AI Image Ops (0.05)                    | `core/ai/services/ai-image-ops.service.ts` (tiling, progress/cancel) · `core/ai/services/enhance.service.ts` (denoise, super-resolution); `clamp01`, `get2d`, `computeTileGrid` consolidated                                                                   |
| Store cluster (0.06)                   | `app/stores/*.store.ts` (state + actions) · `app/stores/persistence/db-sync` · `core/entities/project-db` (build/hydrate/migrate)                                                                                                                              |
| Brush rasterisation / renderer options | `core/render/helpers/brush-raster.helpers.ts` and `RenderOptions` in `renderer.ts`; `combineCode` stays with the mask shader pass                                                                                                                              |

### 4.3 Seams used for the strangler

| Seam                                   | Stable contract kept while internals change                        | Guard                         |
| -------------------------------------- | ------------------------------------------------------------------ | ----------------------------- |
| `Renderer` / `createRenderer`          | Same method set; golden images identical                           | Golden suite (TC-097, TC-098) |
| Store selectors/actions                | Existing action names kept until each caller migrates              | Store unit tests              |
| `ProjectDB` JSON                       | Additive schema; frozen v1.3.0 hydrate                             | Compat corpus (TC-105…113)    |
| Feature public APIs                    | New `index.ts` re-exports old internals first, then internals move | Lint boundaries               |
| UI primitives (`shared/components/ui`) | Same component names/props; implementation swapped Radix → Base UI | Storybook + axe               |

## 5. State management

### 5.1 Decision

One **Zustand** store (`useAppStore`, persisted as `rona-store`; like every store a `zustand/vanilla` store bound to React by `bindStore`, §2.3) composed from **four app-wide slices** in `app/stores` (`catalog`, `ui`, `status`, `mcp`). The editing session is a separate store, `useEditorStore` in `features/develop/stores` (ADR-0021), never persisted; other feature-local state stays inside its feature (`develop-ui`, `guide-upright`, `preset-sync`). State needed by more than one feature is shared; everything else is not (ADR-0003).

| Slice                                | Holds (unchanged from v1.3.0 unless noted)                                                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog`                            | project reference/mode, images, collections, smart collections, keyword sets, filters, sort, selection, active image, recents                             |
| `ui`                                 | theme, accent, locale, GPU backend, shortcut overrides, single-key shortcuts, panel state, modals and other preferences (built by `preferences.store.ts`) |
| `status`                             | `operations[]` (with progress, cancel), `dbSaveStatus`, `externalDbChange`; announcements are not stored here (a11y service, §10.5)                       |
| `mcp`                                | MCP bridge for AI agents (ADR-0047): `enabled`, `port`, live `status`; only `enabled` and `port` persist                                                  |
| `editor` (`useEditorStore`, develop) | editing image, `editSettings`, masks, history + undo/redo, snapshots, zoom/pan, `renderVersion`, `interactions` (running drags, ADR-0056), before/after   |

Rules: middleware `devtools(persist(immer(slices)))`; persist keeps UI preferences, `catalog.gridThumbSize` and `mcp.enabled`/`mcp.port` only (`partialize`), with `migrate: migratePrefs` and a `merge` that normalises theme, accent and locale; `deepClone` inside actions (SRS-CON-009); actions stay synchronous; async work orchestrates plain per-frame updates.

### 5.2 Live vs committed values (hot path)

```mermaid
sequenceDiagram
  participant S as AdjustmentSlider
  participant ST as useEditorStore
  participant RC as RenderController
  participant H as History (commit)
  participant PS as Persistence
  S->>S: local value (ref + CSS variable) during drag
  S->>ST: setAdjustment(path, value)  (no history, no re-render of siblings)
  ST-->>RC: subscribe(renderInputs) → requestRender()
  RC->>RC: one rAF-coalesced render per frame
  S->>ST: commitHistory(label)
  ST->>H: push one labeled entry (cap 200)
  ST->>PS: journal the finished edit, schedule debounced save
```

- **Per-parameter selectors:** a slider selects only its own value from `useEditorStore` with strict equality, so it re-renders only when _its_ value changes.
- **Render subscription is outside React:** `useRenderPipeline` subscribes to `useEditorStore` directly (`store.subscribe`) and asks `RenderController.requestRender` for a frame; React is not involved in per-frame work (SRS-NFR-003/008, SRS-ENG-008).
- **Drag = draft (ADR-0056):** a drag calls `beginInteraction`/`endInteraction` (`useInteractionScrub` over `shared/hooks/useScrubPair`), which move the `interactions` counter; while it is above 0 the frame is a draft.
- **Commit** re-applies the last live value before committing (property-tested, SRS-CTL-002).
- **Histogram** samples on its own throttled timer (≈ 120 ms, `useHistogram`) and updates a canvas imperatively (SRS-CTL-010).
- **React Compiler:** on in the build (`reactCompilerPreset()` through `@rolldown/plugin-babel` in `vite.config.ts`; `RONA_REACT_COMPILER=0` switches it off) per ADR-0014 (SRS-NFR-008); selectors remain the primary tool for hot paths.

### 5.3 Selectors and typed hooks

`app/stores` exports `useAppStore` and the slice types; components select the fields they need (`useAppStore(s => s.ui.theme)`) and never read the whole store. Tests seed and reset the stores through `src/test/store-test-utils.ts`.

### 5.4 Registries instead of switch statements (Open/Closed)

| Registry               | Purpose                                                                                                                                                               | Extension without editing callers                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Mask-kind registry     | hydrate, rasterise/evaluate, combine, UI for `brush`, `linear`, `radial`, `ai-subject`, `ai-background` (`range-color`, `range-luminance` are not built, SRS-FTR-010) | Add a kind = one module + register (SRS-FTR-010) |
| Migration registry     | ordered forward-only DB migrations                                                                                                                                    | Add `2→3` as a new entry                         |
| Preference migrations  | versioned `prefs` migrations                                                                                                                                          | —                                                |
| Shortcut registry      | actions, default keys, contexts, overrides                                                                                                                            | Feature registers its own shortcuts              |
| Panel-section registry | Edit panel sections with default open/closed                                                                                                                          | New section = one module                         |

## 6. Rendering engine design

### 6.1 Contract

```ts
// core/render/types/renderer.types.ts + services/renderer.service.ts  (abridged)
export type GpuPreference = "auto" | "webgl2" | "webgpu"
export type ResolvedBackend = "webgl2" | "webgpu"

export interface RenderOptions {
  applyCrop: boolean
  showOriginal?: boolean
  maskOverlayId?: string | null
  grainSeed?: number
  tile?: TileSpec // tiled export (ADR-0026)
  detailScale?: number // detail parameters scaled to the output (ADR-0049)
  outputSharpen?: number // export-only unsharp term
}

export interface Renderer {
  readonly backend: ResolvedBackend
  readonly isAvailable: boolean
  setImage(source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData | LinearImage): void
  setMaskBitmap(maskId: string, source: ImageBitmap | OffscreenCanvas | null): void
  hasMaskBitmap(maskId: string): boolean
  setLUT(lut: ParsedLUT | null): void
  render(settings: EditSettings, masks: Mask[], opts: RenderOptions): void
  sampleCleanOutput(maxDim?: number): Promise<ImageData | null> // histogram
  snapshot(): Promise<ImageBitmap | null>
  readFloatRGBA(): Promise<{ data: Float32Array; width: number; height: number } | null>
  supportsHighBitDepth(): boolean
  dispose(): void
}

export function createRenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  preference: GpuPreference
): Promise<Renderer | null> // async; null = no GPU backend, the caller uses the CPU path (SRS-CON-013)
```

The two GPU backends (`webgl-renderer.service.ts`, `webgpu-renderer.service.ts`) implement `Renderer` and share pass definitions, `RenderOptions`, and the mask-coverage code (SRS-ARC-006, SRS-ENG-001); the CPU fallback is `core/render/helpers/cpu-renderer.helpers.ts`, used when `createRenderer` returns `null`. On export its tiles also get the geometry pass (`warpTile`, `core/export/helpers/tile-warp.helpers.ts`); the on-screen CPU preview does not.

### 6.2 Pass graph and resources

`GEOMETRY → ADJUST → MASK×N → BLUR → FINISH → screen/export` (SRS-ENG-001). Targets are `RGBA16F` when `EXT_color_buffer_float` exists (else `RGBA8`), pooled as 3 full-resolution and 2 half-resolution textures per output size (at most two sizes, `render-cache.helpers.ts` and `gl-target.helpers.ts`, ADR-0055); programs and uniform locations cached; scratch unit 7 reserved for uploads; Y flip inside the geometry pass (SRS-CON-011, SRS-ENG-006). Adding a pass requires an ADR and golden updates. The geometry output (`t0`) is reused while geometry, crop, lens, defringe, tile, size and source are unchanged, and each mask group's coverage is cached (up to six groups, `R16F`) while its shapes are unchanged (ADR-0055). While a Develop control is dragged (editor store `interactions` above 0) the canvas renders a draft of half the size (`draftDimensions` in `draft-dimensions.helpers.ts`: never below 960 px on the long edge, full size when the long edge is 1280 px or less); CSS scales it up, the output size stays the full one, and the full frame follows on release (ADR-0056).

### 6.2.1 RAW Process Version 2 (ADR-0022…0024)

A RAW source is a `LinearImage` (linear camera RGB, as-shot WB, half floats) uploaded as `RGBA16F`/`rgba16float`.
ADJUST starts with a prologue that runs only for it:

```
camera RGB ─▶ camToWork (camera → linear Rec.2020) ─▶ × WB delta ─▶ × 2^(exposure + baseline)
          ─▶ tone gains (Highlights/Shadows/Whites/Blacks/Contrast as EV masks, linear)
          ─▶ camera profile (per-channel Hill curve in Rec.2020 → sRGB, gamut compress, look, Amount)
          ─▶ sRGB encode (once) ─▶ rest of ADJUST, MASK×N, BLUR, FINISH (display-referred, unchanged)
```

The prologue is spliced into `FRAG_ADJUST`/`MODULE_ADJUST` from `core/render/constants/pv2-shaders.constants.ts`; its
constants come from `core/color/` and the CPU references (`finishPv2`, `pv2ToneEv`) are the unit-tested truth. Any
other source keeps the bit-identical display-referred path. A shared offscreen `renderDisplayBitmap` produces the
as-shot 8-bit rendering used by import thumbnails, AI and Auto; without float targets the source falls back to it.

### 6.3 RenderController (framework-free)

```ts
// core/render/services/render-controller.service.ts
export class RenderController {
  constructor(deps: RenderControllerDeps) // loadLut, loadMaskBitmap, invalidate, onOutputSize, onHistogram, onBackend
  attach(canvas: HTMLCanvasElement, preference: GpuPreference): void // creates the renderer via createRenderer
  detach(): void
  setSource(bitmap: ImageBitmap | null, linear?: LinearImage | null): void
  setBitmap(bitmap: ImageBitmap): void
  requestRender(getFrame: () => RenderFrame): void // coalesced to one call per animation frame
  cancelPending(): void
  dispose(): void
}
```

A frame that waited for its LUT is dropped when a newer frame or another photo started meanwhile. Bitmaps are shared with caches, so whoever reads one across an `await` holds it (`holdBitmap`) and whoever owns it frees it with `closeBitmap` (`core/render/services/bitmap-hold.service.ts`), which waits for the last hold; the controller holds the one on screen.

Responsibilities held by the controller rather than the hook: renderer lifecycle, bitmap swap, retouch baking only when the retouch key changes, LUT upload only when the LUT key changes, AI-mask texture upload, canvas resize only when needed, CPU fallback, context-loss recovery. The React hook `useRenderPipeline` (`features/develop/hooks`) only creates the controller, wires the canvas ref, and subscribes it to the stores; the histogram reaches the UI through `deps.onHistogram`.

### 6.4 Thumbnails and preview

A `RendererLease` (`createRendererLease` in `core/render/services/renderer-lease.service.ts`, moved there by ADR-0055) owns one offscreen renderer per owner (thumbnails, settings previews, the as-shot display render): created once, retried after a pause when creation failed, and it replaces the duplicated `ensureRenderer` implementations (SRS-ARC-008). The thumbnail queue is `ThumbnailQueue` (`core/render`), wired to the store by `processing/services/thumbnail.service.ts`. Thumbnail file name = `${id}.${sig}.jpg` with `sig` = FNV-1a of settings + masks + isRaw + **engine version** (SRS-ENG-007). Regeneration is lazy and queued off the interaction path. A PV2 RAW regenerates from its cached linear preview (`<id>-pv2.lin`), so Library matches Develop. After a batch edit (`images-changed`), `sync-refresh.service.ts` renders every target at once, off-screen ones included: it decodes a never-opened RAW's preview first, then calls `renderThumbnailNow` (serialised with the idle queue on the one renderer), and publishes a per-photo status (`useSyncRefreshStore`) that the grid and filmstrip show as a badge.

A cell resolves the file of the generation recorded for its photo (`useThumbnail`) and watches that file (`storage.watchAsset`): `writeAsset` tells the watchers, so a file that appears or is rewritten under the same name shows at once, without a new generation. A project opened without its previews (ADR-0027) is rebuilt by `rebuildMissingAssets` (`shared/services/catalog/services/rebuild-assets.service.ts`): `importProfile().concurrency` workers each take the next photo, one whose file a mounted cell watches (`storage.watchedAssets`) before the rest in catalog order, asked again for every photo so the order follows the screen. For a CR2 or RW2, `rebuildThumbnails` first tries `decodeHeadPreview` (`core/codecs/decode/services/head-preview.service.ts`), which does not start LibRaw: it takes the first JPEG that begins in the file's first 1 MiB and is at least the preview size, turns it by its own EXIF (without one, the RAW's orientation is written into it) and lets `createImageBitmap` decode it. Every other RAW format (none is added before its result has been compared with LibRaw's on real files), no such JPEG, an unknown orientation, a decode failure or an aspect ratio more than 1% off the recorded photo's go to `decodeImageFile` instead.

### 6.5 Export worker

`core/workers/export.worker.ts` runs the whole export of one photo (ADR-0026): `exportPhoto` in `core/export/services/export-photo.service.ts`. The main thread only gathers the job — the source `Blob`, masks, AI-mask bitmaps (transferred), LUT, watermark, metadata and the target — and never decodes or renders: `runExportBatch` and `buildPhotoJob` (`core/export`) drive the batch, and `features/export/services/export.service.ts` supplies the sources, delivery, progress and traces. It also passes `sourcePpi` from the photo's EXIF (`ExifData.ppi`, read from XResolution/ResolutionUnit at import); when that is missing the worker reads it from the file, and falls back to `FALLBACK_PPI` (240). `settings.ppi` is kept in saved presets but ignored. The Exif block always carries copyright, description and Software; camera and exposure tags follow `metadata: "all"` (Camera info) and GPS follows `includeLocation`, independently. `watermarkOrigin` places the mark on a 3×3 grid (nine positions). There is no main-thread fallback; a worker crash fails that photo and the next photo respawns the worker. Batches run one at a time (`serialQueue`), each with its own `AbortController` and the project it was started in; `core/export/services/export-target.service.ts` places the files and never gives out the path of an original (a number is added), and ending the worker settles every job still waiting on it. A second instance of the same worker file serves full-resolution zoom (ADR-0051).

| Message (main → worker)      | Reply (worker → main)                                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `probe { id }`               | `probe { id, canRender }` (WebGPU, WebGL2 or a 2D canvas for the CPU path)                                             |
| `photo { id, job }`          | `progress { id, band, bands }`, `phase { id, event }` (trace), `result { id, result }` or `result { id, error: code }` |
| `cancel { id }`              | the photo aborts; its partial file and tile cache are deleted; `result { id, error: "cancelled" }`                     |
| `zoom-open { id, job }`      | `zoom-opened { id, ok, width, height }`, or `ok: false` with a reason                                                  |
| `zoom-tiles { id, request }` | one `zoom-tile { id, rect, bitmap }` per tile, then `zoom-done { id, ok }` (`cancel { id }` aborts)                    |
| `zoom-close { id }`          | `zoom-closed { id }`                                                                                                   |

Per photo: device profile (`resolveExportProfile`) → preflight (memory and storage estimate, auto-shrink of band then tile, translated failure codes) → decode into the source tile cache → retouch baked into the cache → tiled render (§6.6) → watermark and colour conversion per band → streaming encoder → `ByteSink`. Sinks: an OPFS sync access handle (`/.export-out/<job>/`, downloads and the phone share queue), the picked folder's writable stream, or a bounded memory sink. Encoders: libjpeg-turbo scanlines in WASM (`scripts/build-jpeg-wasm.sh`; quality 1:1 with `jpeg_set_quality`, 4:2:0, Exif APP1, chunked ICC APP2), a baseline TIFF strip writer (8/16-bit RGB, offsets up front) and a row-streaming PNG writer (`CompressionStream`, desktop). Every phase is traced (`preflight` … `cleanup`, with duration, estimated live bytes, backend, tile size, error code) into Copy diagnostics (last 20, no file names). Delivery on phones and tablets is the share queue (`shared/components/export-queue`): one Share button per finished file plus "Share next", download fallback, wake lock while exporting, and a sessionStorage checkpoint that offers Resume after a reload.

### 6.6 Large images (REQ-FTR-004)

Export is tiled on every device (ADR-0026); only the parameters differ (constrained: 512² tiles, 128-row bands, 150 MB budget; standard: up to 2048² tiles, 256-row bands, 512 MB). The decoded source lives in a per-photo tile cache of 1024² blocks (OPFS file via a sync access handle, else IndexedDB, else memory within budget), written strip by strip: RAW leaves LibRaw's worker in 1024-row strips (RONA's libraw-wasm build: `process()` + `imageRows()`, no full-size output buffer) and is converted to half-float strip by strip, JPEGs without an ICC profile are decoded by libjpeg scanlines straight into it (EXIF orientation applied), other formats are copied from their bitmap through 1024-row strips. The renderer draws one tile at a time: `RenderOptions.tile` places the target in the full frame and the shaders derive full-frame uv from the absolute pixel, so geometry, masks, vignette and grain are bit-identical to a whole-frame render; each tile uploads only the source region its edges map to through the geometry, plus a halo (`computeHaloPx`: the widest reach of any pass over intermediates, rounded to even for the half-resolution blur grid). Bands assemble full-width rows for the encoder. Parity (SRS-FTR-031, TC-133/TC-159): every golden case in 64² and 257² tiles on both GPU backends is within 1 LSB of the whole frame. Preview still renders the downscaled bitmap whole.

### 6.7 Failure handling

GPU context loss → dispose and recreate the renderer, re-render the last committed state; renderer creation failure → next backend in the degradation order; during export a lost context retries the tile once on a new context, then the next backend finishes the photo; no export worker → the export fails with a translated reason (never a whole-frame render on the main thread). No path throws an unhandled exception to the UI (§14.1).

## 7. Codecs, colour and workers

| Concern           | Design                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Decode            | Capability-detected decoders; RAW in `core/codecs/decode/services/raw-decoder.service.ts`, which drives libraw-wasm's own internal worker (embedded preview first). LibRaw needs shared WebAssembly memory (pthreads): the decoder probes for it, rejects on a worker crash and after a timeout (45 s import / 120 s full; `raw-instance.service.ts`), and `decodeImageFile` then falls back to the largest browser-decodable JPEG embedded in the RAW (`embedded-preview.helpers.ts`, bounded marker walk, EXIF orientation applied), so a phone that cannot run LibRaw still imports and edits the photo instead of hanging; HEIC/HEIF natively where the browser can (Safari), otherwise through lazy-loaded libheif-js (`heic-decoder.service.ts`, ADR-0019, ≤ 512 MP); TIFF through header-validated UTIF; JPEG XL and JPEG 2000 through RONA's WASM decoders (`vendor/jxl`, `vendor/jp2`) in `codec.worker.ts`, one worker per job; a DNG or GPR with JPEG XL or VC-5 data is rewritten as an uncompressed DNG (`dng-expand.service.ts`) before LibRaw; files above 8 bits also give a half-float `DisplayImage` (sRGB-encoded, the 8-bit edit maths) used by Develop, thumbnails and export (ADR-0059); pHash; thumbnails |
| Untrusted headers | Declared dimensions and IFD chains are validated **before** allocation (limits in doc 08 §7)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Encode            | Streaming encoders for export (ADR-0026): JPEG via libjpeg-turbo WASM scanlines, TIFF strip writer (8/16-bit, hand-written IFD), PNG rows through `CompressionStream` (8/16-bit); DNG best-effort; ICC and EXIF writers; shared byte-writers (`u16`, `u32`) live once                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Colour            | sRGB / Adobe RGB / Display P3 via primaries matrix + gamma; ICC profile builder; TIFF stays sRGB (unchanged)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Worker protocol   | Typed request/response messages, `AbortSignal` mapped to cancel messages, transferables for buffers, structured error codes. RONA's own workers: `export.worker.ts` (clients `core/export/services/export-worker-client.service.ts` and, for zoom, `features/develop/services/zoom-tiles-client.service.ts`) and `linear.worker.ts` (client `core/codecs/decode/services/linear-worker-client.service.ts`, falls back to the main thread, ADR-0057) and `codec.worker.ts` (client `codec-worker-client.service.ts`, ended after each job, 120 s timeout, ADR-0059)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Memory            | Object-URL LRU cache (`MAX_URL_CACHE`); revoke after use; bitmap cache with eviction; texture pool bounded                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

**Import pipeline (ADR-0028).** `importFiles` (`shared/services/catalog/services/import-images.service.ts`: status, toasts, progress) calls `importInOrder` (`core/project`), which runs a sliding window of `importProfile().concurrency` photos (`importPhoto`: EXIF, decode, pHash, thumbnails, sidecar, writes) and consumes the results strictly in file order: duplicate check (pHash) → `keepOrSkip` → batch → `addImages` in batches of 1, 2, 4, 8. In a folder project `keepOrSkip` first makes sure the folder holds the original (`original-copy.service.ts`): a photo from outside is copied in with its sidecars, nothing there is written over, a file already there is not copied twice, and a folder that cannot be written refuses the photo. Imports run one at a time, and each belongs to the project it was started in: `addImages` refuses records for any other, and leaving the project during an import goes through `leaveProject` (ask, then stop). It registers a cancel with `operation-cancel.service` (the status bar ✕; results finishing after the cancel point have their assets removed) and reports `importProgressLabel` (count, then time left). For a RAW, `decodeRawForImport` prefers the embedded JPEG (`thumb_format` `jpeg` or `unknown` with an announced size ≥ 1024 px, bytes checked for a JPEG marker) and scales it in the browser (`fitBitmap`); otherwise it demosaics half size. No RAW is decoded in the background after an import (ADR-0033): the Library shows the camera JPEG and a RAW is decoded when it is opened in Develop. Only RAWs that arrive with edits (a sidecar), or a moved project's edited RAWs whose thumbnail is behind, go through `warmLinearCaches` (`processing/services/warmup.service.ts`), one photo at a time while idle: `warmEditSource` decodes (the same `decodeAndCache` a Develop open uses), fits the camera match (ADR-0032) and renders the thumbnail at once (`renderThumbnailNow`); it stops on a project switch or a newer import. Linear sources on disk per project stay within a byte budget, `min(2 GB, 10% of the storage quota)` (the old count `LINEAR_CACHE_MAX` 20 without a quota estimate), unedited photos evicted before edited ones, least recently used first (`createLinearCache` in `core/render`, called as `trimLinearCache`; order and sizes in localStorage; ADR-0050). They are written lossless as `RONALIN2` (RGB half-float, byte-shuffled, deflated; v1 files still read). A RAW opened cold shows its import preview view-only, becomes editable on a half-size decode (`decodeRawInterim`) and then on the AHD decode, the only one cached; on desktop the photos next to the open one are decoded at background priority (ADR-0050). `buildLinearImageAsync` is the cooperative (12 ms slices) twin of `buildLinearImage`. Dev builds record per-stage timings in `globalThis.__ronaImportPerf` (`core/helpers/stage-timing.helpers.ts`).

**Develop open (ADR-0029).** `useRenderPipeline` calls `openEditSource(image, signal)` (`processing/services/preview-loader.service.ts`, over `EditSourceLoader` in `core/render`). A RAW with a cached (or read-ahead) linear image resolves at once with `{ linear, bitmap: null, complete }`; the hook hands `RenderController.setSource(null, linear)` a frame to render (the controller sizes it from the linear image) and clears `loading`, then `complete` delivers the 8-bit rendering (`setBitmap`) built by `linearToDisplayRgbaAsync` in 12 ms slices. Loads are joined by photo id (`inflight`, with a per-load user count and `AbortController`); an abort reaches `decodeRawFull` and is dropped from the LibRaw queue if it has not started. `usePrefetchNeighbours` calls `prefetchEditSource` for the next/previous photo of the filmstrip order (`MAX_PREFETCHED = 2` linear images in memory). `OpenStatus` shows "Loading image…" / "Refining…". The file opened for a cold RAW's half-size decode stays open (one file, 10 s at most, `raw-instance.service.ts`) and the full decode of the same photo takes it over through the wrapper's `develop(half, quality)`, so it is read, expanded and unpacked once; the photo match is fitted once in `photo-match.worker.ts` and the final source waits for that fit.

**Preview render contract (ADR-0030).** One render body (`renderRecordToCanvas`) and one source family serve every preview: thumbnails (`ThumbnailQueue` → `regenerate`, linear cache), and `renderSettingsPreview` (`preview-render.service.ts`, over `SettingsPreviewRenderer` in `core/render`) for History hover, preset/LUT tiles and the Profile hover/strip, which takes a PV2 RAW's linear image from `loadEditSource` (shared with Develop). It accepts an `AbortSignal` and drops a job aborted before its turn. Tile caches are keyed `<kind>:<image>:<look>:<renderSignature>`. `renderSignature` (`core/entities/image-record/services/render-signature.service.ts`) hashes settings (profile + Amount, retouch, LUT, crop, tone), masks, `isRaw`, the process version and — only when set — `enhanced`.

## 8. AI subsystem

### 8.1 Session manager and runner

`core/ai/services/ai-session.service.ts` owns ONNX Runtime Web (wasm EP, threads via cross-origin isolation, worker-proxied), lazy model loading through `model-store.service.ts`, and session reuse (a session is released only when no run uses it). `core/ai/services/ai-image-ops.service.ts` implements tiling, seam blending, progress and early `ModelMissingError`. Cancellation propagates through `AbortSignal`.

### 8.2 Auto and AI Refine

SRS-BL-008, SRS-CON-006/007. Scope: the six Light sliders plus Vibrance and Saturation; white balance is never touched. The heuristic runs instantly, the CNN runs with a 4 s timeout (heuristic alone if it is missing, slow or fails), and each parameter is blended as `heuristic + trust × (cnn − heuristic)` with `trust` = the model's validation R² (`CNN_TRUST`: exposure 0.58 … vibrance 0.02), keeping the recovery-only rules (highlights ≤ 0, shadows ≥ 0). Values are clamped and snapped to each slider's step, glide in over ≈ 400 ms (instant under reduced motion) and commit as **one** "Auto Enhance" history entry, so one undo reverts the whole Auto. Results are dropped if the photo changed meanwhile. Known skew: the model was trained on LibRaw renders without auto-brightening while the app decodes with it on (up to +1.6 EV on 6 of 11 test RAWs, +4.6 EV on a dark scene); retraining on the app's own decode is the real fix.

### 8.3 Model manifest and integrity (REQ-FTR-009, REQ-SEC-004)

The manifest is generated code, not a fetched artifact: `bun run models:manifest` inspects every
`.onnx` file in `src/core/ai/models/` and writes `src/core/ai/model-manifest.data.json`, which
`src/core/ai/helpers/model-manifest.helpers.ts` imports and embeds **into the build itself**:

```jsonc
// src/core/ai/model-manifest.data.json (real excerpt, abridged)
{
  "schema": 1,
  "models": {
    "denoise": {
      "file": "denoise.onnx",
      "version": 1,
      "size": 29874321,
      "sha256": "fa7a8541...",
      "purpose": "AI Denoise",
      "licence": "CC-BY-4.0",
      "attribution": "1xDeNoise_realplksr_otf by Philip Hofmann (Phhofm), used unmodified",
      "source": "..."
    }
  }
}
```

Flow: take the model bytes from this device (Cache Storage `rona-models`), else download the hashed asset the
build emitted from `src/core/ai/models/` (or `VITE_MODELS_BASE_URL`) → verify SHA-256 with `crypto.subtle.digest`
against the entry embedded at build time (`src/core/ai/services/model-integrity.service.ts`) → keep the copy →
create session; mismatch = model unavailable (fail closed, UI message, heuristic fallback). Because the
manifest is embedded at build time, there is no network round trip to fetch it, and no risk of a
stale manifest disagreeing with what actually shipped. The update runbook is: replace the `.onnx`
file → `bun run models:manifest` (recomputes size/hash, bumps version automatically) →
`bun run check:models` → deploy. A contract test compares `PARAM_ORDER`/`PARAM_SPEC` with
`param_spec.json` exported by the training project (SRS-CON-005).

## 9. Data and persistence

### 9.1 Project database v2 (additive)

`ProjectDB` gains `schemaVersion: number` (absent ⇒ 1). All changes in v2.x are **additive** (new optional fields with defaults); nothing is renamed or removed (SRS-DAT-005).

```ts
// core/entities/project-db/helpers/migrate.helpers.ts  (illustrative)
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

Order of operations on open: **read → recover from `.bak` if corrupt → detect version → (if older) write pre-migration backup → migrate → hydrate through trust boundaries → apply the shared catalog → replay the edit journal (§9.5) → hydrate store.** A version newer than `CURRENT_SCHEMA` opens read-only (SRS-DAT-004).

### 9.2 Hydration and trust boundaries

`hydrateEditSettings` (merge onto trusted defaults), `hydrateMasks` (per-kind validation), `applyPartialSettings` (finite-check, `Object.hasOwn`) remain the **only** ways untrusted data enters state (SRS-CON-010). Numeric coercion happens once, at the boundary.

### 9.3 Storage layout and atomicity

| Data                                 | Location                               | Notes                                                                                                     |
| ------------------------------------ | -------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Project DB                           | `.rona-db.json` (folder) or OPFS       | Atomic write: swap file + `.bak`; in browser storage > 1,000 images are sharded 500/chunk                 |
| Edit journal                         | IndexedDB `rona-journal`               | Finished edits not yet in a verified save (§9.5)                                                          |
| Versions that lost a conflict        | Beside the project DB, `*conflict*`    | Kept before a reload or an overwrite                                                                      |
| Pre-migration backup                 | `.rona-db.v1.bak` (or OPFS equivalent) | One copy, never overwritten (SRS-DAT-003)                                                                 |
| Assets (masks, previews, thumbnails) | OPFS / IndexedDB                       | Content-addressed thumbnails                                                                              |
| Originals                            | Project folder, or OPFS / IndexedDB    | A folder project copies in a photo added from outside (§7)                                                |
| Preferences                          | `localStorage` (`rona-store`)          | Only UI prefs; versioned migrations (SRS-DAT-009)                                                         |
| Models, WASM, shell                  | Cache Storage / SW caches              | `rona-models` (one copy per model name + SHA-256, ADR-0058), `rona-ai-assets` (ONNX Runtime), `rona-wasm` |

Shards are written first and the index (`project-db.json`) last, with the image count and one SHA-256 per shard
(`imageCount`, `imageChecksums`; additive, older builds ignore them). On open, a shard that does not match the index is
taken from its `.bak`; when that does not match either, the project opens read-only, so an incomplete catalog is never
saved back (`core/storage/services/project-shards.service.ts`). A save skips a shard whose photos are the same
frozen objects it was last written from, so one edit costs one shard, not a serialisation of the whole catalog.

### 9.4 Storage facade (`core/storage/`)

Unlike the original port/adapter design below, the shipped shape is a single facade module,
`core/storage/services/storage.service.ts` — feature code goes through it and never touches a backend directly. It
composes `asset-storage.service.ts`, `project-db-storage.service.ts` (with `project-shards.service.ts`) and
`storage-backend.service.ts`; the edit journal (`edit-journal.service.ts`) stands beside it. Storage starts from a
lazy chunk (`app/services/storage-boot.service.ts`):

```ts
// core/storage/services/storage.service.ts (real shape, abridged)
export function initStorage(): Promise<void> // picks OPFS if available, else IndexedDB
export function storageBackend(): "opfs" | "idb"
export const storage = {
  /* asset read/write/list by (projectId, kind, size?), project-DB read/write with atomic
     swap + `.bak`, backed by OPFSClient (core/storage/services/opfs-client.service.ts) when the backend is
     "opfs", or idbFiles/idbKV (core/storage/services/idb-client.service.ts) when it's "idb" */
}
```

Folder-bound projects (File System Access API) are a separate, parallel path in
`core/storage/helpers/` (`scanDirectory` in `filesystem-api.helpers.ts`; `writeFileInDirectory` and
`ensureHandlePermission` in `directory-files.helpers.ts`; `atomicWriteJSONInDirectory` in `folder-json.helpers.ts`) rather than a third `storage`
backend — `supportsFileSystemAccess()` (also in that file) gates whether a project can bind a
real folder at all, and `storageBackend()` above only distinguishes OPFS vs. IndexedDB for the
non-folder-bound case. There is no `StoragePort` interface or named adapter classes; the
facade's exported function surface is the seam. The original `engine/platform` port/adapter
layer was deferred, not rejected — see ADR-0018.

### 9.5 Persistence orchestration

The saver is `createProjectSaver` (`core/project/services/project-saver.service.ts`): it debounces (≈ 1 s, longer above 2,000 and 5,000 images), builds the DB via `core/entities/project-db`, writes through the `core/storage` facade (into the project folder for folder-bound projects) and reports the save status. `app/stores/persistence/services/db-sync.service.ts` wires it to the store (the `status` slice gets `dbSaveStatus`), and `shared/services/catalog/services/persistence-wiring.service.ts` starts it when the first project loads, not at startup, and flushes on `beforeunload`, `pagehide` and `visibilitychange`. Slices never import persistence (SRS-ARC-007).

Nothing finished is lost between two saves, and no version is dropped silently (ADR-0058):

- **Journal.** Every finished edit is noted in IndexedDB at once (`edit-journal.service.ts`) as the difference it made
  (`edit-change.helpers.ts`) and forgotten when a verified save holds it. A slider being dragged is not noted until it is
  released. Opening a project replays what tabs that are gone left behind (`replay-edits.helpers.ts`): a value on disk the
  journal passed through is behind it and follows; any other value is someone else's and stays, and the journal's version
  is kept in a file. A tab holds a Web Lock for its lifetime, which is how others know it is alive.
- **Saved** is reported only when no change is waiting.
- **Several tabs.** A save takes the project's Web Lock and compares the database's stamp with the one it read. When they
  differ, nothing is written and the banner asks; the version that loses is written beside the database first. Coming
  back to the window with nothing unsaved reloads a project written elsewhere, in place. Without `navigator.locks`
  (plain HTTP) only the stamp protects.
- **One edit, one final update.** The journal tells a finished edit by the photo's place in its history, so an action that
  changes both sets the settings first and the history last.
- **Late results.** Work that outlives a click carries its project and photo ids and is dropped when they are no longer the
  ones open (`runForPhoto` in Develop, the project check in import, export, enhance and the thumbnails).

### 9.6 XMP read-back (REQ-FTR-001)

```mermaid
flowchart TD
  A["Import finds original"] --> B{"NAME.rona.json exists"}
  B -- "Yes" --> C["Use RONA sidecar (wins)"]
  B -- "No" --> D{"NAME.xmp exists and option enabled"}
  D -- "No" --> E["Default settings"]
  D -- "Yes" --> F["Size cap, regex-based parse (linear-time patterns)"]
  F --> G["Map crs:* keys via core/entities/xmp (inverse of writer)"]
  G --> H["Coerce, finite-check, clamp (applyPartialSettings)"]
  H --> I["Create history entry: Imported from XMP"]
```

The reader is the existing regex-based parser (no DOM/XML parser, so no XXE) with input-size limits and patterns tested against pathological input (doc 08 §7). Sidecars are read at import by `core/project/services/sidecar-read.service.ts`.

## 10. UI architecture

### 10.1 Component layers

`shared/components/ui` (primitives: shadcn on Base UI, native, custom) → feature components (compose primitives, own behaviour) → pages (compose feature components; lazy routes). Composition uses Base UI's `render` prop or wrapper components; `asChild` is banned. The ownership matrix (SRS Appendix A, doc 03 §4.1) is implemented one component at a time, leaf components first.

### 10.2 Theming and styling

Tokens in `app/styles/tokens.css`; Tailwind 4 `@theme inline` mapping (doc 03 §3.10); `data-theme` on `<html>` set pre-paint by `src/app/theme-init.ts`; `normalizeTheme()` shares the resolution logic (SRS-CON-016). No colour literals in components. One font (Inter Variable). No `backdrop-filter`, no animated shadows.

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

Implemented per SRS §6: `AdjustmentSlider` (`features/develop/components/edit-panel`), `NumberField` and `Slider` (`shared/components/ui`), histogram zones, crop and gizmo handles, reorder menus. Shared behaviour lives in `shared/hooks` (`useSliderGesture`, `useScrubPair`, `useImageGestures`, `useEdgeSwipe`, `useVariableRange`, `useVirtualRange`) and `shared/helpers/slider-model.helpers.ts`; Develop adds `useInteractionScrub`.

### 10.5 Accessibility infrastructure (`shared/components/a11y`, `SkipLink` in `shared/components/ui`)

| Piece            | Design                                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `announcer`      | Visually hidden live regions (`AnnouncerRegions`); `announce()` with a 250 ms polite gap (`POLITE_GAP_MS`); localised strings only |
| `useRovingFocus` | Roving tabindex for grid, filmstrip, tool rail, menus; supports virtualised collections by focusing an item _index_                |
| Focus return     | Dialogs and popovers (Base UI) restore focus to the trigger; a menu that must land elsewhere sets `finalFocus` explicitly          |
| `SkipLink`       | First focusable element on every screen                                                                                            |
| `scroll-padding` | CSS variables reflect sticky heights so focused items are never obscured (SRS-A11-009)                                             |
| `shortcuts`      | Registry (`app/config/shortcuts.config.ts`) with contexts; disabled while typing or when the user turns single-key shortcuts off   |

### 10.6 Virtualisation core (REQ-ARC-010)

```ts
// shared/helpers/virtual-grid.helpers.ts  (abridged; pure, no React)
export function computeGridLayout(i: GridLayoutInput): GridLayout // columns, cellWidth, rowHeight, rowCount
export function gridNavigate(
  index: number,
  key: string,
  o: { columns: number; count: number; pageRows: number }
): number | null
```

The React hook `useVirtualRange` (`shared/hooks`, also used by the filmstrip) tracks the container's scroll offset and size (rAF-throttled), returns the visible rows and a `scrollToIndex`, and can save and restore the scroll position under a `restoreKey` (SRS-LIB-003). `ImageGrid` (`features/library`) combines it with `computeGridLayout`, keeps the focused index mounted, moves focus with `gridNavigate`, and sets `aria-rowcount`/`aria-rowindex` (SRS-LIB-004).

### 10.7 Routing (REQ-ARC-009)

Path URLs via wouter (ADR-0020, superseding ADR-0004): `/` → `/welcome`, `/p/:projectId/library` (Compare is `?view=compare`), `/p/:projectId/develop/:imageId`; unknown paths → `/welcome`. `app/router/paths.ts` is the only URL builder. The store still decides which screen shows. `app/router/services/route-sync.service.ts` mirrors it into the URL (photo-to-photo in Develop replaces the entry), and `popstate` closes an open overlay first, then navigates. A refresh on a project URL restores it (`app/router/helpers/guards.helpers.ts`):

- OPFS projects reopen silently.
- A folder project whose permission lapsed shows a "Resume project" screen on the same URL; `requestPermission()` runs from that click.
- An unknown project goes to `/welcome` with a toast.

Old `#/…` URLs land on `/welcome`, as a refresh on them always did. Back into a project that is no longer open stays on Welcome. Screens are `React.lazy`. Firebase serves `index.html` for every path and sends the Trusted Types report-only header on `/`, `/index.html`, `/welcome` and `/p/**` (documents only; `firebase.json`).

### 10.8 Error boundaries and toasts

`GlobalErrorBoundary` plus a `RouteErrorBoundary` per route (`app/providers`) with a recovery action; toasts use the announcer and never steal focus.

## 11. PWA, service worker and updates

- Workbox precache: shell, self-hosted font, locale chunks and the JPEG encoder wasm (`assets/rona-jpeg-*.wasm`, ADR-0026); runtime CacheFirst for ONNX Runtime's `.mjs` (`rona-ai-assets`) and `*.wasm` (`rona-wasm`), both matched ignoring `Vary` so a host that sends `Vary: Origin` does not turn them into offline misses; the AI models are neither precached nor handled by the worker: `core/ai/services/model-store.service.ts` keeps one checked copy each in `rona-models` (ADR-0058) (SRS-PWA-001). `/security` and `/.well-known` bypass the navigation fallback.
- **Update controller** (`app/services/update-controller.service.ts`): new SW installs and **waits**; `ui.updateReady = true`; UI shows the notice; activation (`skipWaiting` + reload) happens when no project is open (so the next project open runs the new build) or on explicit action, never during an active editing session (SRS-PWA-002). Old caches are cleaned only after the new SW is active and no client uses them (SRS-PWA-004).
- **Service worker lifecycle** (`app/services/pwa.service.ts`, started after the locale loads): registers the worker, checks for a new build hourly / on `online` / on returning to the tab (≥ 5 min apart), shows the _Update now_ toast while a project is open, applies the update itself (waits for the new worker to reach `activated`, then reloads — workbox-window alone does not reload a page that had no controller at load), confirms it after the reload via a `sessionStorage` marker, and shows the offline-ready and offline/online toasts (SRS-PWA-005/006).
- Manifest and Workbox options live in `vite.config.ts` (`VitePWA`): `navigateFallback: index.html` (denylist `/security`, `/.well-known`), `cleanupOutdatedCaches`, `purgeOnQuotaError` on the runtime caches, and `public/screenshots/*.webp` excluded from the precache.
- Security-critical updates may use an "urgent" flag in `version.json` to prompt more prominently (still user-confirmed) — proposal in doc 08 §12.

## 12. Performance design

### 12.1 Budgets and measurement

Budgets are those in SRS §14.1 (values fixed in P0). Measurement harness (Playwright + Chromium DevTools protocol): CPU throttle 4×, Slow-4G network, scripted scenarios — _open project_, _scroll grid 10k_, _drag Exposure 5 s_, _switch photo_, _export 24 MP_ — collecting INP, long tasks, scripting time per frame, heap; results compared to committed baselines with a tolerance band (median of N runs, p95 reported).

### 12.2 Techniques

| Area      | Technique                                                                                                                                                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React     | Per-parameter selectors, stable props, no inline objects in hot components, loaded photos frozen before they reach the store (immer does not walk them), React Compiler only after measurement, `useDeferredValue`/transitions for histogram/thumbnail updates                   |
| Render    | rAF coalescing, render-target pool and geometry/mask-coverage reuse (ADR-0055), half-size draft while dragging (ADR-0056), program cache, no readbacks on the frame path, histogram from a throttled clean target                                                                |
| Lists     | In-repo virtual grid, thumbnails at three sizes, decode off the main thread, object-URL LRU                                                                                                                                                                                      |
| Loading   | Route-level code splitting; lazy ORT, LibRaw, JPEG XL, JPEG 2000 and VC-5 decoders, libheif-js, UTIF, exifreader; locale chunks; models fetched on first use; storage starts from a lazy chunk and persistence is wired when the first project loads                             |
| CSS/fonts | One font file family; no blur/backdrop; transitions on `opacity`/`transform` only; `content-visibility: auto` where safe                                                                                                                                                         |
| Workers   | RAW decode (libraw-wasm worker), AI inference (ONNX proxy worker), export, RAW linear conversion (`linear.worker.ts`) and the photo match (`photo-match.worker.ts`) off the main thread; LibRaw's own loops on up to 4 threads (`rona_threads.h`); typed protocol; transferables |
| Memory    | Bounded caches; downscaled preview as the working source; tiled path for very large images                                                                                                                                                                                       |

### 12.3 Chunk plan and size budgets

`vite.config.ts` names page chunks after their feature (`develop-…`, `library-…`) and splits `react-vendor` (react, react-dom, scheduler), `ui-vendor` (lucide-react), `state` (zustand, immer) and `exif-reader`; Base UI is left to automatic splitting so a dialog ships only with the screens that use it. Locale chunks (one per locale), ONNX Runtime (`ort.bundle.min`), UTIF, libheif-js and the JPEG encoder wasm are lazy. `scripts/size-budget.json` holds gzip budgets per chunk prefix (`develop`, `exif-reader`, `ort.bundle.min`, `react-vendor`, `shortcuts`, `ui-vendor`, `button`, `UTIF`, `rona-jpeg`) and for the initial JS of the entry HTML (`__initial`); `bun run check:size` enforces them (SRS-NFR-005).

## 13. Feature designs (new)

| Feature                     | Design summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | SRS             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| XMP read-back               | §9.6; reuses the writer's mapping table inverted; option checkbox on Import; precedence RONA sidecar > XMP                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | SRS-FTR-001…005 |
| Range masks (after R4)      | New mask kinds in the registry; GPU evaluation from source colour/luminance with tolerance/feather; picker by canvas click or numeric input; golden tests                                                                                                                                                                                                                                                                                                                                                                                                                       | SRS-FTR-010…012 |
| Lens profiles (conditional) | Compact JSON profile database built at build time from an open-licensed source; lazy chunk; EXIF match; manual override                                                                                                                                                                                                                                                                                                                                                                                                                                                         | SRS-FTR-020/021 |
| Tiled rendering (after R4)  | §6.6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | SRS-FTR-030/031 |
| Diagnostics                 | `features/diagnostics` builds a text bundle from `caps`, build info and a bounded in-memory error ring buffer (no file names); review dialog then clipboard write on user action                                                                                                                                                                                                                                                                                                                                                                                                | SRS-FTR-040/041 |
| MCP bridge                  | Opt-in (Settings ▸ MCP: section id `mcp`, `McpSection`, setup grouped by config format: `mcpServers` for Claude Code, Claude Desktop, Cursor, Windsurf and Gemini CLI, then VS Code and Codex CLI). Any MCP-capable AI agent runs the local server (`mcp/`, packed by `scripts/build-mcp.ts`, served at `/mcp`, started with `npx -y <origin>/mcp`) that listens on `127.0.0.1` (default port 41173); the one open tab connects to it (`app/services/mcp-bridge/`, slice `mcp`). Ten tools to list, read, edit, mark and export, validated on both sides and audited (ADR-0047) | SRS-FTR-070     |
| Model manifest              | §8.3                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | SRS-FTR-050…052 |

## 14. Cross-cutting concerns

### 14.1 Error model

Engine functions throw typed error classes (`UnsupportedFormatError`, `ModelMissingError`, `ModelIntegrityError`, `EnhancementCancelledError`, `ExportJobError` with an `ExportFailureCode`, `TileRenderError`, `ExportStorageError`, `InputLimitError`, `IdbWriteError`, whose words the app supplies) or reply with a code (the export worker's `result { error: code }`), never strings for users. The UI maps them to localised messages and recovery actions. The `E_AREA_REASON` names of earlier drafts are not used in the code. Every `catch` either handles, converts to a code, or rethrows; no silent swallow (OWASP A10:2025).

### 14.2 Observability without telemetry

No network telemetry (A-11). Development: console logger behind `import.meta.env.DEV`. Production: an in-memory ring buffer (last N sanitised events) feeding **Copy diagnostics** only.

### 14.3 Feature flags

Build-time configuration comes from `VITE_*` variables (`.env.example`: models base URL, max catalog size), read by the app (`app/config/app.config.ts`, `app/services/configure-core.service.ts`, which hands the models address to `core`). There is no separate flag module; runtime user-facing options live in the persisted preferences.

### 14.4 Security design summary

Same-origin only, plus the opt-in loopback WebSocket of the MCP bridge (`connect-src`, ADR-0047); CSP as document-scoped `<meta>`; COOP/COEP/CORP and other headers from hosting; Trusted Types trial (report-only); model integrity; bounded parsers; forbidden-dependency guard. Details and threat model: [Security](Security.md).

## 15. Build and environments

There is no CI service configured for this repo (single-developer project, PRD A-15): every
gate below runs locally, on demand, not on a schedule or on push/PR.

| Item          | Design                                                                                                                                                                                                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bundler       | Vite 8; plugins: React with React Compiler (Babel preset), PWA (Workbox), CSP `<meta>` injector (`rona-csp-meta`), locale preload, preview CSP header, classic-script and ORT/LibRaw asset aliases; the MCP server is packed by `scripts/build-mcp.ts` as part of `bun run build`                                      |
| Quality gate  | `bun run ci`: lint, typecheck (including `core` on its own), `test:coverage`, `check:coverage`, `check` (forbidden deps, cycles, layout, separation, tokens, i18n, models, contrast, files, trace, guard and lint-rule self-tests), `build`, `check:dist`, `check:size` — run by hand before considering a change done |
| Pre-commit    | lefthook: oxlint (staged), `bun fmt` check, typecheck                                                                                                                                                                                                                                                                  |
| Slower suites | `test:headless`, `test:golden`, `test:flows`, `test:pwa`, `test:visual`, `test:xbrowser`, `test:perf`, `test:soak` — run by hand, not part of `bun run ci`, before a release                                                                                                                                           |
| Environments  | Local dev (headers on) · Production                                                                                                                                                                                                                                                                                    |
| Release       | SemVer; Conventional Commits; `CHANGELOG.md`; tag; deploy by hand; `bun run verify:deploy <url>` afterward (`crossOriginIsolated`, RAW decode smoke, headers)                                                                                                                                                          |

## 16. Testability design

Seams for testing: engine without DOM framework; stores seeded and reset through `src/test/store-test-utils.ts`; pure cores (virtual grid, migrations, mappers, formatters) with property tests; deterministic seeds (grain); software-GL reference for golden images; frozen v1.3.0 hydrate for compatibility tests; announcer with a test double; each `core` module holds its own tests; `e2e/headless` runs the engine with no React; a fake browser with several tabs tests saves, the journal and locks. Details in [Test Plan](Test-Plan-and-QA.md).

## 17. Delivery plan (work packages)

_Historical plan of the revamp; names such as `features.graph.json` and `engine/` were superseded by ADR-0020 and ADR-0053 (§3)._ Effort in person-days (5 days/week). Totals match PRD §9.2: P0 ≈ 15, P1 ≈ 59, P2 ≈ 88, P3 ≈ 36, P4 ≈ 29 (≈ 227 days ≈ 45 weeks).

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
| WP-1.4      | Store split into `app/stores` + `app/stores/persistence`; schema version + migrations                 | 8    | WP-1.2     | SRS-ARC-007, SRS-DAT-001…006     |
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

ADRs 0001–0015 were accepted or amended in P0 (WP-0.6); the full records are kept in the project's decision log, outside this repository. Amendments from measurement: ADR-0003 (slice stays `ui`), 0006 (CLI command, `cn`, Base UI behaviour differences), 0008 (`version` string exists), 0009 (per-backend goldens), 0013 (ratchet). ADR-0016–0018 were added later, in P1/P4, as that work landed. ADRs after 0021 are indexed here only where this repository describes them; numbers not listed (0025, 0027, 0031, 0034, 0037–0044, 0046) are in the decision log.

| ADR      | Decision                                                                                                                                                          |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ADR-0001 | Feature-based structure with `app / features / shared / engine` (superseded by ADR-0020, then ADR-0053)                                                           |
| ADR-0002 | React-free `engine` (now `src/core`); errors as typed errors or codes; no user strings                                                                            |
| ADR-0003 | One store composed from four app-wide slices (catalog, ui, status, mcp); the editing session is a develop-owned store (ADR-0021); feature-local state stays local |
| ADR-0004 | Routing by typed route table + history; no router dependency (superseded by ADR-0020)                                                                             |
| ADR-0005 | In-repo virtualisation core                                                                                                                                       |
| ADR-0006 | UI kit: shadcn on Base UI + native + custom domain controls; no Radix                                                                                             |
| ADR-0007 | Small typed i18n catalogue + `Intl`; revisit if rules outgrow it                                                                                                  |
| ADR-0008 | Additive schema evolution with a frozen v1.3.0 hydrate for compatibility tests                                                                                    |
| ADR-0009 | Golden images rendered on a deterministic software GL; tolerance from measurement                                                                                 |
| ADR-0010 | Single font family (Inter Variable) with tabular numerals                                                                                                         |
| ADR-0011 | Model manifest with SHA-256 verification                                                                                                                          |
| ADR-0012 | Trusted Types in report-only mode first                                                                                                                           |
| ADR-0013 | Forbidden-dependency guard (Radix, TanStack) in CI                                                                                                                |
| ADR-0014 | React Compiler adopted only after P1 measurement                                                                                                                  |
| ADR-0015 | Storybook (narrowed); superseded by ADR-0054 (RONA's Storybook removed, the design system's is the reference)                                                     |
| ADR-0016 | Size waiver for renderers and shaders                                                                                                                             |
| ADR-0017 | Feature directory map and graph amendments                                                                                                                        |
| ADR-0018 | Long tasks already in workers: measure, do not move (amended by ADR-0057)                                                                                         |
| ADR-0019 | HEIC decoding via libheif-js, lazy-loaded                                                                                                                         |
| ADR-0020 | `app / modules / core / shared` structure (supersedes 0001, 0004, 0017; `modules/` renamed `features/` by 0053)                                                   |
| ADR-0021 | One kind per file, module routes, module stores (amends 0020)                                                                                                     |
| ADR-0022 | RAW Process Version 2 (PV2, ADR-0022…0024): a RAW is a linear camera-RGB image with a prologue in the ADJUST pass (§6.2.1)                                        |
| ADR-0026 | Export runs in a worker, tiled on every device, with streaming encoders and sinks (§6.5, §6.6)                                                                    |
| ADR-0028 | Import pipeline: sliding window of photos, results consumed in file order, batches of 1, 2, 4, 8 (§7)                                                             |
| ADR-0029 | Develop opens a RAW linear-first from the cache or a decode; neighbours prefetched (§7)                                                                           |
| ADR-0030 | One render body and one source family serve every preview surface (§7)                                                                                            |
| ADR-0032 | Camera match: a per-photo refinement of the default camera profile                                                                                                |
| ADR-0033 | No background RAW decode after an import; a RAW is decoded when opened in Develop (§7)                                                                            |
| ADR-0035 | New logo (frame and ember light) and Ember as the default accent                                                                                                  |
| ADR-0036 | Lowercase "rona" wordmark                                                                                                                                         |
| ADR-0045 | Shared catalog: a folder project reads and writes `.creative-suite.json`                                                                                          |
| ADR-0047 | MCP bridge for AI agents (any MCP-capable client), loopback, opt-in: the one exception to zero egress                                                             |
| ADR-0048 | Library and filmstrip thumbnails follow every edit                                                                                                                |
| ADR-0049 | Detail parameters scaled to the output size, so exports match Develop                                                                                             |
| ADR-0050 | Smart Preview: a RAW's 1920 px linear editing source kept lossless on disk within a byte budget (§7)                                                              |
| ADR-0051 | Full-resolution zoom: past the preview's resolution the visible region is drawn from the original                                                                 |
| ADR-0052 | Tone curve editor in the Light panel                                                                                                                              |
| ADR-0053 | Feature-based structure rulebook (`modules/` → `features/`, barrels, `locales/` per owner, tests beside units; amends 0020, 0021)                                 |
| ADR-0054 | RONA's own Storybook removed; the suite design system's Storybook is the component reference (supersedes 0015)                                                    |
| ADR-0055 | Render caches: target pool per output size, geometry output and mask coverage reused between frames                                                               |
| ADR-0056 | Draft render at half size while a Develop control is dragged; full frame on release                                                                               |
| ADR-0057 | RAW linear conversion and Smart Preview cache codec in a worker (amends 0018, measured)                                                                           |
| ADR-0058 | `core` is a headless engine behind five entry points, without races or silent data loss                                                                           |
| ADR-0059 | RONA's own WASM decoders (JPEG XL, JPEG 2000, VC-5), DNG expansion before LibRaw, and a half-float path for non-RAW files above 8 bits                            |

## 20. Risks and open items

| ID   | Item                                                                                                                           | Mitigation                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| R-10 | Design written from a summary and graph, not source (structure, state, rendering and workers since checked against the source) | WP-0.5 audit; update this SDD               |
| D-01 | Some Base UI parts may lack a needed behaviour (e.g. context-menu touch, select virtualisation)                                | Spike in WP-0.6; custom fallback per matrix |
| D-02 | Software-GL golden references may differ from real GPUs                                                                        | Tolerance from measurement; real-GPU smoke  |
| D-03 | Slider on a native range input vs Base UI Slider — pick in WP-2.4 by prototype                                                 | Prototype both; choose by a11y + perf       |
| D-04 | Trusted Types vs LibRaw/ORT dynamic code                                                                                       | Report-only first; targeted policy          |

## 21. Revision history

| Version | Date       | Change                                             |
| ------- | ---------- | -------------------------------------------------- |
| 0.1     | 2026-09-19 | First draft aligned to PRD 0.3, SRS 0.2, UI/UX 0.1 |
