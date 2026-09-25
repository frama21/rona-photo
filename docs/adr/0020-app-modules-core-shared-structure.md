# ADR-0020 — app / modules / core / shared structure

**Status:** Proposed · 2026-09-25 (restructure, in progress batch by batch). Will supersede ADR-0001, ADR-0003, ADR-0004 and ADR-0017 when complete.

**Context.** The feature DAG (`features.graph.json`) let pages import each other's dialogs and widgets, and screens were chosen by store state (hash URLs), so a refresh always returned to Welcome.

**Decision.** Four top-level folders under `src/`, imported only via `@/` (relative imports only inside one unit):

- `app/`: bootstrap, providers, router (wouter, typed `paths.ts`), modal host, global stores (one zustand store split into slice files; the `lumen-store` key and persisted shape stay byte-identical), config and styles.
- `modules/`: one folder per page (route or modal); no module imports another.
- `core/`: the React-free, worker-safe engine (render, codecs, color, storage, ai, workers).
- `shared/`: code used by 2+ modules: pure prop-driven `components/`, `entities/` (data model and trust-boundary guards), `hooks/`, `lib/`, `i18n/`.

All four are enforced by `eslint-plugin-boundaries`.

**Consequences.** `shared/entities` (ex `engine/domain`) is imported by the engine and its workers, so it keeps the engine's React/DOM ban (ADR-0002). The guards `applyPartialSettings` and `hydrateMasks` moved unchanged. Path-keyed baselines are regenerated when the restructure ends.

**Implementation log.**

- B0: tooling.
- B1: `@/` aliases.
- B2: `shared/components`, `shared/hooks`.
- B3: `engine/domain` → `shared/entities`.
- B4: `engine/{render,codec,util}` → `core/{render,codecs,color,lib}`, and `shared/api` → `core/storage`. Storage file names and import formats have a single definition in core, re-exported by `shared/config/constants`. `core/storage` is main-thread I/O, so it is exempt from the DOM-globals ban and may import `@/shared/i18n`, and nothing else from shared (from B5, `errorMessage` lives in `core/lib`).
- B5: the ONNX session manager, model manifest and integrity check, image ops and the heuristic auto-enhance → `core/ai`. The export pipeline (render, encode, color, watermark, dimensions, types) → `core/export`, and its worker → `core/workers/export.worker.ts`. Core cannot reach the store, so model-load progress goes through an injected `setOperationReporter`, wired in `app/init` to the same status operations as before.
- B6: `shared/store` → `app/stores`, still one zustand store (`index.ts`) with its slices split by file: `project.store.ts`, `catalog.store.ts` (+ `catalog/`), `editor.store.ts`, `status.store.ts`, `ui.store.ts`, and `preferences.store.ts`. The preferences stay inside the `ui` slice, so persisted paths (`ui.theme`, …) are unchanged. `app/persistence` → `app/stores/persistence`, and `shared/config` → `app/config` (`constants.ts` → `app.config.ts`). `GESTURE_CONFIG` moved to `shared/lib/gestures`, which is its only user. A snapshot oracle (`app/tests/unit/persisted-store.test.ts`), recorded before the move, pins the rehydrated state and the exact string written back for v1.3.0, v2 and first-visit blobs.
- B7: `features/catalog` (project, import and delete services, thumbnails, preview/processing, the LUT store and filtering) → `app/stores/catalog/services`. These are store-bound services that every page uses, so modules reach them through `app/stores`. `catalog` left the feature graph.
- B8: URL routing with wouter in `app/router`. `paths.ts` is the only URL builder. `route-sync.ts` keeps the store as the source of truth for the screen, mirrors it into path URLs and ports the Back-closes-overlay behaviour. `guards.ts` + `index.tsx` restore a project URL at boot: OPFS silently; a folder project with lapsed permission gets a Resume screen whose click runs `requestPermission()`; an unknown project goes to `/welcome` with a toast. Old `#/…` URLs → `/welcome`. Firebase: the Trusted Types report-only header also covers `/welcome` and `/p/**`. ADR-0004 superseded. The AppShell layout and `openModal` move to B9, with the modal host.
- B9a: seven modal modules in `src/modules/`: settings, import, export, diagnostics, shortcuts-help, enhance, preset-sync. Each `index.ts` exports `modal: ModalEntry` (a lazy page). `app/modals/modal-host.tsx` renders them from `ui` flags, and `ui.openModal(id, opts)`/`closeModal(id)` set those same flags, so the Back-closes-overlay logic is unchanged. The dialogs every project screen used to mount (settings, import, export, enhance) stay mounted after the first open and are preloaded once a project opens. The others mount only while open, as before. Pages no longer import dialogs. `enhance-run`/`enhance-image` (used by the Enhance modal and by Develop) → `app/stores/catalog/services/enhance`.
- B9b: the project chrome → `app/router/layouts`: `app-shell.tsx` (TopNavbar, ProjectBanners and StatusBar, in a Library and a Develop variant that copy each page's former layout), plus `navbar/`, `banners/`, `status-bar/` and the global `use-global-shortcuts.ts`. Pages render only their content. The shell is lazy, and keyed by view so a screen switch remounts it as before. Temporary screenshot baselines recorded before the change (24 states: desktop/phone × themes × languages) matched after it. The repository's darwin baselines were already stale on `main` (20/24 differ since the 2.2.0 mobile rework) and are untouched.
- B10: `features/welcome` → `modules/welcome` (`page.tsx`; `index.ts` exports `route: RouteEntry`, the first route module). `RouteEntry` lives in `app/router/paths.ts`, which modules may import. The router and `App.tsx` take the Welcome path and page from the module's entry. Welcome stays eager, since it is the first paint.
- B11: `features/library` + `features/compare` + the metadata panel (`MetadataPanel` and its sections) → `modules/library` (`page.tsx`, `components/{grid,sidebar,compare,metadata-panel}`, `lib/`, `tests/unit`). The `route` entry lazy-loads the page. The photo context menu `PhotoMenuItems`, used by Library and Develop, → `shared/components/photo-menu`.
  **Owner rule (complex shared components):** a folder `shared/components/<name>/` is laid out like a module. It may keep its own constants, helpers, hooks, services and store, and it may use the global app store. The primitives in `shared/components/{ui,a11y,rating}` stay pure (props only). ESLint: element `shared-complex`, allowed `app-stores`.
