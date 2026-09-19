# P1 progress log — restructure and performance foundation

Branch `refactor/revamp-p1` (from `refactor/revamp-p0`). One entry per batch; work packages refer to [SDD §17](05-SDD.md). Carry-over items from P0 are in [audit-p0.md §10](audit-p0.md).

## Batch 1.1 — scaffolding and architecture guardrails (WP-1.1)

- `@engine/*` alias in `tsconfig.app.json`, `vite.config.ts`, `vitest.config.ts`; `src/engine/` exists with its first real content: `engine/util/math.ts` (moved from `shared/lib`, `clamp01` added; `shared/lib/math.ts` is a transitional re-export so ~80 importers keep working). The two duplicate `clamp01` copies (`ai-enhance/api/ai-image-ops.ts`, `export/api/color-convert.ts`) now import it — first item of SRS-ARC-008 closed.
- ESLint: new `engine` boundary element (imports only itself), plus `no-restricted-imports` (React/UI/app layers) and `no-restricted-globals` (`document`, `window`, `localStorage`, …) for `src/engine/**`; every other layer may import `engine`.
- `features.graph.json` (SDD §3.4) with a `migrated` list. `scripts/feature-rules.mjs` turns it into per-feature ESLint overrides (public API only, allowed edges only); they apply to migrated features only, so today nothing is restricted and each feature opts in as it moves. `pnpm check:features` proves the graph is a DAG and that all edges and migrated names are declared.
- `scripts/arch-rules.test.mjs`: 6 tests, each rule proven against a deliberate violation with the real `eslint.config.js` (SRS-ARC-003/004). `pnpm check` includes them.

Not done here (later batches): moving features to their v2 folders, `@shared/store`/`@app/persistence` split, path-alias cleanup (`@pages/@widgets/@entities/@helpers`).

## Batch 1.2 — coverage measurement and test-before-move backfill (WP-1.2)

**Coverage is now measured and ratcheted.** `pnpm test:coverage` (Vitest v8, `@vitest/coverage-v8`) writes `coverage/coverage-summary.json`; `pnpm check:coverage` (`scripts/check-coverage.mjs`) aggregates line coverage per SRS area and fails if an area drops below `scripts/coverage-baseline.json` (slack 0.3 pt). `pnpm run ci` runs both. The SRS floors are goals, the baseline is the gate (SRS-NFR-022 "coverage shall not decrease").

| Area                                         | Before (v1.3.0) | After batch | SRS floor |
| -------------------------------------------- | --------------- | ----------- | --------- |
| stores (`app/store`)                         | 2.6 %           | **95.3 %**  | 80 %      |
| engine (renderer lib, helpers, entities)     | 37.5 %          | 41.9 %      | 90 %      |
| shared-lib (`shared/lib,api,config`)         | 28.6 %          | 33.6 %      | 90 %      |
| feature logic                                | 27.5 %          | 29.7 %      | —         |
| hooks                                        | 0 %             | 0 %         | 70 %      |
| UI (widgets, pages, `shared/ui`, feature UI) | 0 %             | 0 %         | 60 %      |

**New tests (218 → 313, +95 in this batch):** `app/store/__tests__` — catalog slice (selection semantics, organisation, collections, keyword sets, sync/match-exposure, filters, debounced persistence), editor slice (live vs. commit, history incl. cap and redo-branch, snapshots, resets, presets, masks and the 8-mask limit, zoom clamp, Auto-Sync narrowing and crop/retouch exclusion), UI and status slices, and `db-sync` (adaptive 1/2/3 s debounce, save status, directory-mode read-only, no OPFS fallback). Plus `catalog/lib/filtering`, `.3dl`/`parseLUT`, `debounce`/`throttle`, and byte-level container helpers (JPEG density/ICC/EXIF segments, PNG `pHYs`, CRC-32). Helpers: `src/test/factories.ts` (`makeImageRecord`), `store-test-utils.ts`. Mutation checks were run on the store tests (redo-branch, debounce threshold, collection cleanup, Auto-Sync gate) and on filtering/CRC — each mutation failed a test.

**v1.3.0 quirks pinned, not fixed** (candidates for later): `throttle` defers even the first call if it happens within one interval of page load (`last` starts at 0 against `performance.now()`); a `.3dl` LUT with only 3 mesh points is read as data (mesh detection needs > 3 values; real LUTs are 17/33/65); `catalog-slice` imports `@features/catalog/lib/exposure-match` (store → feature dependency that WP-1.4 must invert).

**Still uncovered and blocking the moves (next backfill targets):** the WebGL2/WebGPU renderers (0 % — protected by the golden suite instead), `use-render-pipeline`, `export-render`/`export-service`/`export-worker-client`, `import-images`, `project-service`, `filesystem-api`/`opfs-client`, RAW/image decoders. Hooks and UI have no component-test harness yet (0 %); the floors there are addressed in P2 with the kit migration. `src/app/init.ts` and `main.tsx` are excluded from coverage (v8 remap cannot parse `init.ts`).

## Batch 1.3 — engine extraction, part 1 (WP-1.3)

Every step was verified with typecheck, lint, unit tests, `pnpm build`, and — for anything touching rendering — the **golden suite**: after the whole move it renders **pixel-identically** on both backends (54 passed), and the new `flows` e2e covers the offscreen paths the goldens do not reach.

**Moved into `src/engine/`** (old paths removed; ~80 importers rewritten by codemod, no shims for these):

| From                                                                                                                                 | To                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `entities/adjustment`                                                                                                                | `engine/domain/edit-settings`                                                   |
| `entities/mask`                                                                                                                      | `engine/domain/masks`                                                           |
| `features/image-processing/lib/engine/*` (renderers, shaders, retouch, LUT, histogram, crop-math, brush-raster, CPU renderer, tests) | `engine/render/*`                                                               |
| `shared/lib/color.ts`                                                                                                                | `engine/codec/color/conversions.ts`                                             |
| `shared/lib/{math,clone}.ts`                                                                                                         | `engine/util/` (transitional re-exports stay in `shared/lib` for ~80 importers) |

The engine is now React-free and worker-safe **by lint**: the new rules immediately caught real leaks (a `@shared` import in `settings-utils`, four hand-copied `document.createElement("canvas")` fallbacks), which fixed themselves as part of the move. `GpuBackend` is now defined by the engine (`GpuPreference`); the store re-exports it.

**Deduplicated (SRS-ARC-008 progress):** `clamp01` (done in 1.1), **`makeCanvas` ×4 + an inline copy in `histogram` → one `engine/util/canvas.ts`** (`ai-mask.ts` keeps its trivial `new OffscreenCanvas` wrapper), **`ensureRenderer` ×3 → `RendererLease`** (`engine/render/renderer-lease.ts`, 5 unit tests; semantics preserved: memoised creation, failed creation cached as `null`, preference read at creation, optional per-call resize for export).

**Import cycles: 2 → 0** (baseline emptied, `INEFFECTIVE_DYNAMIC_IMPORT` build warning gone): `previewAssetName` moved to its own module (`api/preview-asset.ts`), and `catalog/project-service` no longer imports rendering — it exposes `onProjectSwitch(hook)` and `image-processing` registers its renderer disposal (dependency inversion; test in `catalog/api/__tests__/project-switch.test.ts`).

**Bug fixed — WebGL2 LUT (audit F-7):** `gl.pixelStorei(UNPACK_ALIGNMENT, 1)` around the RGB8 3D upload. The `lut-17-unaligned` WebGL2 golden is now blessed and matches WebGPU exactly (mid-grey 136/128/118 on both; before: 26). This is the only deliberate output change of the batch.

**New e2e:** `e2e/flows/edit-export.spec.ts` (`pnpm test:flows`) — UJ-01 on the running app: create project → import → Develop → Exposure → thumbnail regenerates → export downloads a JPEG (~10 s on SwiftShader). Not in `pnpm run ci` (needs a browser); slow CI job later.

**Not done in this batch (1.3b):** `RenderController` extracted from `use-render-pipeline`; codecs (`helpers/image-decoders|image-encoders|exif-parser` → `engine/codec`) and the `u16` ×3 consolidation; platform ports (`shared/api` → `engine/platform`); AI (`ai-enhance`, `masking/api/ai-mask` → `engine/ai`); workers; the `webgl2/`, `webgpu/`, `passes/` folder layout inside `engine/render`; `entities/{image,preset,project}` → `engine/domain`. `engine/render` still contains both backends in flat files.

**Coverage baseline re-based after the move:** the `shared-lib` area fell from 33.6 % to 28.3 % only because well-covered files (`math`, `clone`, `color`) left it for `engine` (43.9 %, up from 41.9 %); no test was lost (319 tests, +6). Baseline: stores 95.6, engine 43.9, shared-lib 28.3, feature-logic 31.1, hooks 0, UI 0.

## Batch 1.3b — engine extraction, part 2 (WP-1.3)

Verified like part 1 (typecheck, lint, 331 unit tests, build, golden 54/54 pixel-identical, `flows` e2e — extended to assert that the **Develop canvas really renders and changes when Exposure moves**).

**Moved into `src/engine/`:** `entities/{image,preset,project}` → `engine/domain/{image-record,preset,project-db}` (the `entities` layer no longer exists; `@entities` alias and lint element removed); `helpers/image-decoders|image-encoders|exif-parser` → `engine/codec/{decode,encode,exif}` (the `helpers` layer and alias are gone too); `shared/lib/debounce` → `engine/util/debounce` (transitional re-export in `shared/lib`). The engine now contains every pure/rendering/codec module the SDD names except platform, AI and workers.

**Deduplicated (SRS-ARC-008 essentially complete for the listed items):** `u16` ×3, the big-endian writers and CRC-32 → `engine/util/bytes.ts`; the fifth inline canvas fallback (`phash`) → `makeCanvas`. RAW extension table and `fileExtension` moved to `engine/codec/decode/formats.ts` (`shared/config/constants` and `filesystem-api` re-export them) so the codecs no longer import `shared`. Remaining duplicates: the colour-label lists in `catalog/api/{seed-demo,import-images}` and `ai-mask`'s trivial `new OffscreenCanvas` wrapper.

**`RenderController` extracted** (`engine/render/render-controller.ts`, 12 unit tests, two mutation checks): renderer lifecycle with stale-renderer discard, rAF coalescing (100 requests → 1 render), retouch bake and LUT upload only when their key changes, AI-mask upload once and only into the current renderer, CPU fallback, 120 ms throttled histogram. It never reads a store: the frame and dependencies (`loadLut`, `loadMaskBitmap`, `invalidate`, callbacks) are injected. `useRenderPipeline` shrank from 245 to ~130 lines and is now a thin binding (React state for the UI + forwarding), created once via a `useState` initialiser.

**Coverage baseline re-based again:** `shared-lib` fell to 24.5 % only because `debounce` (well covered) moved to `engine` (46 %, up from 43.9 %); no test lost (331 tests, +12).

**Still to do in P1 (1.3c and later):** platform ports (`shared/api/{storage,opfs,idb,filesystem}` → `engine/platform` with a `StoragePort`), AI (`ai-enhance`, `masking/api/ai-mask` → `engine/ai`), workers, the `webgl2/`/`webgpu/`/`passes/` layout inside `engine/render`, retiring the transitional `shared/lib/{math,clone,debounce}` re-exports as features migrate. WP-1.4 (store/persistence split) is next in the plan and does not depend on those.

## Batch 1.4 — store, persistence and schema split (WP-1.4)

Verified with typecheck, lint, 348 unit tests, build, and the `flows` e2e — extended with a **persistence round trip**: edit Exposure → the store-driven save runs → reload → reopen the project → the edit is restored.

**Layering (SRS-ARC-007, ADR-0003).** `app/store` → **`shared/store`** (`@app/store` → `@shared/store` across ~75 files; slice names unchanged: `catalog / editor / ui / status`). The store may import only `engine` and `shared` (lint): its last feature import (`exposure-match`) moved to `engine/domain/exposure-match`. **Slices no longer know about saving** — the ~35 `scheduleProjectSave()` calls are gone. Persistence lives in **`app/persistence/db-sync.ts`** and _subscribes_ to the store: it saves when a persisted part of the _same_ open project changes (`images`, `collections`, `smartCollections`, `presets`, `exportPresets`, `keywordSets`, `thumbSigs`, `projectSettings`, `projectName`), never for selection/filter/sort/view/editor view state, and never for opening or closing a project. Closing or switching with a save pending now writes the **old** project from its own snapshot immediately (the explicit `flushProjectSave()` in `TopNavbar` is gone). `app/init.ts` wires it (`startPersistence(useAppStore)`, `registerDirHandleResolver(getProjectDirHandle)`); `catalog` no longer imports the store's persistence and features never import `app`. The pure DB builder is `engine/domain/project-db/lib/build.ts` (`buildProjectDB(catalog, updatedAt)`).

**Schema versioning (SRS-DAT-002…005, ADR-0008).** New optional `schemaVersion` (absent = 1; current = 2) next to the untouched legacy string `version: "1.0.0"`; `engine/domain/project-db/lib/migrate.ts` holds the forward-only, pure, idempotent migration registry (1→2 only adds the field). `openProject` now: migrates in memory, **backs up the original before anything can write it back** (`.lumen-db.v1.bak` in the folder, or `project-db.v1.bak.json` beside the OPFS/IndexedDB copy; an existing backup is never overwritten), and opens a database from a **newer** build **read-only** (`catalog.readOnly`; persistence and in-folder seeding are skipped). Compat test proves the rollback guarantee: a v2-written database minus the new field equals the v1 one, and the frozen v1.3.0 hydrate opens it identically. Not yet: retention of the backup after N successful opens (kept indefinitely for now) and the read-only banner (needs the i18n/UI work of R2); preference-store `version`/`migrate` (SRS-DAT-009) stays in R2 with the new identity.

**Bug found and fixed — keyword sets were lost on every open (audit F-20).** `loadIntoStore` never passed `keywordSets` to the store, so after closing and reopening a project the sets were empty and the **next autosave wrote the empty list to disk**. Proven by a failing test first (`open-project.test.ts`), then fixed by one line. This is a data-loss defect of v1.3.0 that no earlier test could see.

**Size guard reworked.** Moving code reshuffles chunk boundaries (the `index` chunk grew 4.5 → 5.1 KB while `develop` shrank), so the per-chunk `index` budget is replaced by the metric the PRD actually names: **initial JS on Welcome** (script + modulepreload files of `index.html`, gzip), budget 252,000 B; today 229,241 B (P0: 228,919 B).

**Coverage:** `app/persistence` counts in the `stores` area (95.6 %); 17 new tests (persistence subscriber incl. mutation checks, migration registry, `openProject`, rollback compat).

## Batch 1.5 — deduplication and dev-code isolation (WP-1.5)

- **Colour labels:** one list (`COLOR_LABELS`, `isColorLabel` in `engine/domain/image-record`); `import-images` and the demo seeder derive from it. `ai-mask`'s `makeCanvas` wrapper (a bare `new OffscreenCanvas`) is inlined. **The SRS-ARC-008 duplicate list is now closed:** `clamp01`, `makeCanvas` (×5), `ensureRenderer` (×3), `u16`/CRC (×3), colour labels — one implementation each.
- **Transitional shims retired:** the ~15 remaining importers of `@shared/lib/{math,clone,debounce}` now import `@engine/util`; the three re-export files are deleted. (`RAW_EXTENSIONS` and `DB_VERSION` remain re-exported from `shared/config/constants` because that module uses them itself.)
- **Demo seeding out of the production graph (REQ-ARC-008, SRS-ARC-010):** `seedDemoCatalog` moved to `features/catalog/dev/seed-demo.ts`, is no longer exported by the feature, and is loaded by a dynamic `import()` inside the `import.meta.env.DEV`-only Developer block of Settings ▸ Performance. New guard **`pnpm check:dist`** (`scripts/check-dist.mjs`, in `pnpm run ci` after the build) fails if any production JS contains a dev marker (`DEMO_`, the seeder's UI copy) — 59 files clean today; a unit test proves it detects a leak. A dev-server e2e (`e2e/flows/dev-seed.spec.ts`) proves the seeder still works in `pnpm dev`.
- Initial JS on Welcome: 229,235 B gzip (budget 252,000).

## Batch 1.6 — hotspot decomposition, part 1 (WP-1.6)

Safety net first: four new e2e flows written and passing **before** each split (`viewer`, `export-dialog`, `sidebar`, plus the earlier edit/export/persistence flows — 7 flows, ≈ 40 s): zoom/fit/wheel/before-after/crop/heal-cursor/touch-only quick menu; every conditional field of the export form; collections CRUD, smart-collection dialog, filters. UI coverage is still ~0 % by unit tests, so these are what protect the refactors.

| Hotspot              | Before                | After                                                                                                                                                                                           |
| -------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `presets/api/xmp.ts` | 471 lines, one module | `engine/domain/xmp/{crs-map,xml,write,read,lrtemplate}.ts` (≤ 178 each); the key table is now the single mapping for writer and reader                                                          |
| `ImageViewer.tsx`    | 621                   | 211 + `use-viewer-geometry` (190) + `use-viewer-input` (162) + `QuickRatingMenu`, `UnsupportedCard`, `navigate-by`                                                                              |
| `ExportDialog.tsx`   | 812                   | 95 + `use-export-form` (166) + `export-form` tables + `ImageSettingsColumn`, `WatermarkSection`, `DestinationSection`, `NamingAndPresets`, `SelectRow` (the "label + select" shape repeated 6×) |
| `CatalogSidebar.tsx` | 784                   | 94 + `CollectionsSection`, `SmartCollectionsSection` (incl. its dialog), `KeywordsSection`, `FiltersSection`, `DeleteRejectedButton`, `parts` + pure `reorder`/`smart-rules` (unit-tested)      |

Two more colour-label copies (`LABEL_OPTIONS`, `QUICK_LABELS`) folded into `COLOR_LABELS`. No visible behaviour change was intended or observed; the export dialog's destination select and the sidebar dialog now live in their own components.

**Size ratchet (`pnpm check:files`, SRS-ARC-009).** No new file over 400 lines, no growth of a baselined one; 11 baselined today (`guards-baseline.json` › `oversizedFiles`). **ADR-0016** waives the four renderer/shader files (split by pass later, golden-verified) and lists the remaining seven as _not_ waived: `SettingsDialog` (538), `CropOverlay` (582), `MaskGizmos` (442), `MaskingPanel` (551), `MetadataPanel` (485), `export-render` (463), `catalog-slice` (444).

Coverage baseline re-based: `engine` 50.3 % (xmp moved in), `feature-logic` 24.5 %.

## Batch 1.6b — hotspot decomposition, part 2 (WP-1.6)

| Hotspot              | Before | After                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog-slice.ts`   | 444    | 24-line composer + 7 parts in `slices/catalog/` (`project`, `selection`, `organisation`, `collections`, `presets`, `sync`, `view`; ≤ 147 each). Covered by the 65 store/persistence tests, which passed unchanged.                                                                                                                       |
| `SettingsDialog.tsx` | 538    | 71 + one file per section in `pages/settings/ui/sections/` (General, Appearance, Performance, Shortcuts, Storage, About, the DEV-only Developer block, `Row`)                                                                                                                                                                            |
| `export-render.ts`   | 463    | 173 (renderer lease + `composeExport`) + `export-dimensions` (pure, now unit-tested: 6 tests), `export-watermark`, `export-encode`, `export-types`. The compute core no longer imports the store's `GpuBackend` or `@features/image-processing` — only engine types — which is what its "store-free, worker-safe" header always claimed. |
| `MetadataPanel.tsx`  | 485    | 111 + `InfoSection`, `ExifSection`, `KeywordsSection`, `KeywordSetsBlock`, `FileSection`                                                                                                                                                                                                                                                 |

Safety net added first, as before: e2e flows `settings` (theme/accent/density reach the document, every section renders, accent survives a reload) and `metadata` (title/caption/copyright, decimal-degree location, hierarchical keywords add/remove and their appearance in the sidebar tree, file info). 10 flows now. The stale path in `public/theme-init.js` (`src/app/store/index.ts`) was corrected.

**Oversized files: 11 → 7** (`pnpm check:files`). Remaining: the four waived renderer/shader files (ADR-0016) plus `CropOverlay` (582), `MaskGizmos` (442) and `MaskingPanel` (551) — pointer-driven overlays that need drag e2e before being cut.

## Batch 1.6c — hotspot decomposition, part 3 (WP-1.6)

The three pointer-driven overlays, with drag e2e written first (`crop`, `masking`; the crop drag test initially raced a closing Select — fixed by waiting for the option to disappear, 8/8 stable runs since).

| Hotspot            | Before | After                                                                                                                                                                                                          |
| ------------------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CropOverlay.tsx`  | 582    | 186 + `lib/crop-drag` (pure `applyDrag`, 8 unit tests: move, free/aspect-locked resize, anchors, clamps, minimum size) + `lib/crop-actions` + `lib/use-crop-keyboard` + `CropChrome` (drawing) + `CropToolbar` |
| `MaskGizmos.tsx`   | 442    | 232 (pointer handling) + `lib/mask-geometry` (pure hit tests and pointer → parameter math, 7 unit tests incl. the rotated-frame case) + `LinearGizmo`, `RadialGizmo`, `BrushLayer`                             |
| `MaskingPanel.tsx` | 551    | 154 + `MaskCard` (221) + `MaskSliders` (158)                                                                                                                                                                   |

`applyCropAspect`/`commitCrop` are now exported from the `@widgets/image-viewer` index instead of being deep-imported from a component file.

**Every file in `src/` is now ≤ 400 lines except the four waived renderer/shader files (ADR-0016)**; the baseline shrank 11 → 4 during WP-1.6. Flows: 12 e2e (crop ×2, masking, viewer, sidebar, export dialog, settings, metadata, edit/export/persistence ×3, dev seed).

**Finding F-21 (accessibility, not fixed):** the crop tool's Enter / Escape / arrow keys are ignored while a button has focus (`ignores()` in `use-crop-keyboard`), and opening the tool from its button — the normal path — leaves focus on that button, so a keyboard user must first move focus to the canvas. Also drags are the only way to move the crop rect and mask gizmos (WCAG 2.5.7): tracked for WP-3.1.

## Batch 1.7 — in-repo virtualisation (WP-1.7)

`@tanstack/react-virtual` is gone (dependency and forbidden-deps baseline: 17 → 16 legacy entries, all Radix).

| Piece                             | Role                                                                                                                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/lib/virtual-list.ts`      | Pure 1-D fixed-size core: `computeRange` (window + overscan, total function — bad input gives an empty range, never NaN) and `scrollOffsetFor` (`start`/`center`/`end`/`auto`, clamped to the scrollable range) |
| `shared/lib/virtual-grid.ts`      | Pure grid layout: columns, stretched cell width, row height, row count                                                                                                                                          |
| `shared/lib/use-virtual-range.ts` | React binding: passive rAF-throttled scroll listener, `ResizeObserver`, `scrollToIndex`, and scroll restore per `restoreKey` (SRS-LIB-003)                                                                      |

`ImageGrid` (rows, overscan 4, `restoreKey: "library-grid"`) and `Filmstrip` (horizontal, overscan 10, `auto` alignment for the active photo) use it; the DOM shape is unchanged.

Tests: 11 unit/property tests (window covers the viewport, in bounds, bounded size independent of catalogue size, monotonic in the scroll offset, `auto` always leaves the target inside the viewport) and 2 e2e flows on a 3,000-photo dev-seeded catalogue (≤ 150 nodes at top and bottom, position kept across Library → Develop → Library; filmstrip keeps the active photo in view over 500 photos). Flows: 13.

Two bugs found by these tests before merge: `scrollOffsetFor` treated a stale offset past the end as "visible" (now clamped first), and the scroll restore raced the first layout — the grid width is unmeasured on mount, so the content was too short and the browser clamped `scrollTop` to 0. The restore is now deferred until the content is tall enough.

Perf gate (`pnpm test:perf` / `check:perf`): both profiles within thresholds (≤ 60 nodes, p95 ≤ 20 ms). One low-end run read heap 103 MB against the 100 MB gate and passed on the immediate re-run (GC timing; baseline 57 MB) — noted, gate left unchanged.

## Batch 1.8 — typed route table + history (WP-1.8, SRS-ARC-011)

New `src/app/routing/`: `route-table.ts` (pure mapping store state ⇄ `welcome | library | develop | compare` and their hash paths) and `history-sync.ts` (mirrors screen changes into `history`; on Back/Forward closes an open overlay first, then moves between screens, and rewrites the entry when the target cannot be honoured). No router dependency; the store is still the single source of truth, so shortcuts and buttons needed no change. Started from `app/init`.

Tests: 7 unit tests (mapping, path round-trip, URL mirroring, Back/Forward, overlay-first, fallback, project closed) and 2 e2e flows in a real browser (`navigation`: Library ⇄ Develop with `goBack`/`goForward`, Back dismissing the Settings dialog without leaving Develop; a stale `#/develop` deep link lands on Welcome). Flows: 15.

Also: the baseline `e2e/smoke.spec.ts` is repaired (audit F-13 — it was stale, not a product bug), and the "installable" assertion it could never make against the dev server moved to `pnpm check:dist` (manifest link + file in the production build).

Known limits: overlays do not have their own history entries (Back after an overlay re-pushes the current screen, which drops any Forward stack); the Develop route restores the _active_ photo, not the one from the entry that was left.

## Batch 1.9 — performance foundation (WP-1.9, SRS-NFR-003/008)

Measured first, with a new flow (`hot-path`): the React DevTools hook (dev build) sums React render time per commit while Exposure is dragged for ~40 ticks.

| Step                                                   | React render time per slider tick |
| ------------------------------------------------------ | --------------------------------- |
| Start of WP-1.9                                        | ≈ 27 ms (3 commits per tick)      |
| Render subscription moved out of React                 | ≈ 27 ms (no change — see below)   |
| Stable Develop photo identity + histogram out of state | ≈ 10 ms                           |
| …plus React Compiler (**adopted**, see below)          | ≈ 2.7 ms                          |

What was wrong, and what changed:

1. **Every tick re-rendered the whole Develop tree.** `writeBack` copies the edit into the catalog record on each tick, so the record got a new identity and `DevelopPage` (which selected it) re-rendered the panel, viewer, filmstrip, navbar… `pages/develop/lib/use-editing-image` now keeps the record stable across edit-only changes (`editSettings`, `masks`, `editedAt`, `processed` are ignored; nothing in the tree reads them from the record).
2. **The histogram lived in `DevelopPage` state** and was published every ~120 ms, re-rendering the page each time. It is now an external signal (`image-processing/lib/histogram-signal`, `useHistogram`), read by `HistogramWidget` itself; the `histogram` prop on `AdjustmentPanel` is gone.
3. **Render scheduling no longer depends on React.** `useRenderPipeline` subscribes to the store directly (rAF-coalesced by `RenderController`); a tick schedules a frame without re-rendering the hook's host. This alone did not move the number (item 1 dominated) but it is what the SDD (§5.2) specifies and removes the hook's effect churn per tick.
4. **Bug found on the way (SRS-LIB-003):** React Suspense parks the outgoing screen with `display: none` while the next one loads, and a hidden scroller reports `scrollTop = 0`; the grid saved that as the position. `use-virtual-range` now ignores scroll events from a zero-sized element. This surfaced as a load-dependent failure of the scroll-restore flow.

**React Compiler evaluation (TC-142, ADR-0014).** With the compiler on the suite is green — 392 unit tests, 16 flows, 54 goldens — and React time per tick drops ≈ 4× (10.7 → 2.7 ms). Cost: +28 KB gzip across the lazy chunks (`develop` 33.7 → 49.8, `shortcuts` 24.3 → 30.1, `use-edge-swipe` 23.8 → 33.7) and +7 KB initial JS (229 → 237 of 252).

**Decision (owner, 2026-09-20): adopted, budgets raised.** `develop` 38,087 → 54,800, `shortcuts` 26,699 → 33,100, `use-edge-swipe` 31,822 → 37,100 (measured + 10 %); the initial-JS gate is unchanged. `LUMEN_REACT_COMPILER=0` builds without it. `sliderDrag.scriptingMsPerFrame` (≈ 42–54 ms) is dominated by software GL (F-17) and does not move; the `hot-path` flow bounds React time per tick at 8 ms instead. One desktop perf run failed a gate once and passed on three re-runs (not reproduced; same class as the earlier heap noise).

Perf gates unchanged and green (`check:perf`). Flows: 16.

## Batch 1.11 — feature directory migration (WP-1.11, ADR-0017)

Found by the R1 gate check: WP-1.1 only scaffolded the structure, `pages/` and `widgets/` were never moved (SRS-ARC-001/002/003, TC-001/004 unmet). Done as a scripted, mechanical move (import specifiers resolved to files and rewritten, then `tsc` as the judge), 154 files moved.

- `src/` is now `app, features, shared, engine` (+ `test/`). 15 features, each with an `index.ts`; sub-units (`develop/viewer`, `library/grid`, …) have their own index that the feature root re-exports. Map and graph amendments in ADR-0017.
- `features/image-processing` dissolved (renderer re-exports → `@engine/render/*`; pipeline hook → `develop/pipeline`; thumbnail/preview/LUT/mask-bitmap → `catalog/processing`). `loadMaskBitmap` moved to catalog, removing the last feature-level cycle.
- **All 15 features are now `migrated`**: generated lint rules (public API only, declared edges only) apply everywhere and pass. `check:features` also asserts the layout; the guard test covers a stray top-level dir and a feature without `index.ts`. `@pages`/`@widgets` aliases and their boundary elements are gone.
- Side effects: initial JS on Welcome 236.6 → **220.8 KB** gzip (the `shortcuts` chunk fell 30.1 → 9.2 KB); coverage areas re-based to the new paths; `docs/Architecture.md` §2 and the README structure block rewritten.
- Verification: `pnpm run ci` exit 0 (392 tests, 0 cycles), 16 flows + 2 smoke, 54 goldens.

Still open for R1: long tasks off the main thread (SRS-ENG-010, TC-104) — deferred to the start of P2 with its own ADR (decision below in the R1 report).

**Perf harness fix (heap).** The desktop heap gate flaked three times (60–116 MB on the same build): `usedJSHeapSize` was read without forcing a collection. The harness now runs `HeapProfiler.collectGarbage` first; the reading is stable at 57–60 MB, the baseline heap entries were re-measured (60 / 57 MB, previously 86 / 57 unforced) and the gate tightened 100 → 80 MB.

## Batch 1.10 — R1 release report (WP-1.10)

[r1-release.md](r1-release.md): exit-gate table against the P1/R1 test cases, the P0-vs-R1 performance comparison (`perf/r1.json`), decisions, and carry-overs. Result: releasable as a refactor with two stated exceptions (SRS-ENG-010 not met; REQ-PRF-006 shown for interaction latency, not for the three named metrics on the software-GL harness). The slider-drag perf scenario now waits for the source to load before measuring; without that, the first pointer event landed on the 12 MP decode and read as a 650 ms "interaction".

**Correction to the R1 gate (ADR-0018).** The "RAW/AI on the main thread" gap was a mistake: LibRaw and ONNX already run in workers (libraw-wasm's own worker, `ort.env.wasm.proxy`). Measured instead: `e2e/perf/long-tasks` (AI subject mask, production build) — long tasks 73/78/416 ms, ~4 ms of JS; gate < 700 ms on software GL. No worker WP is needed; RAW is unmeasured (no sample in the repo).

**RAW long-task measurement (ADR-0018 addendum).** Added `e2e/fixtures/raw/lx7.rw2` (CC0) and `e2e/perf/raw-long-tasks.spec.ts`: import (embedded preview) 0 long tasks; Develop open (full demosaic) 2 long tasks, 530-594 / 400-438 ms, mostly JS. Follow-up candidate: move `toImageData` off the main thread.

## Batch 1.12 — RAW long-task follow-up (ADR-0018)

Profiled the RAW Develop open per function: the suspected `toImageData` loop costs ~15 ms; the real JS block was a synchronous `readPixels` inside `sampleCleanOutput` (histogram). Replaced by a pixel-pack-buffer + fence readback (`engine/render/gl-readback.ts`, unit-tested with a fake GL); the WebGPU renderer was already async. JS during Develop open fell ≈ 690 → 140–195 ms; the remaining ~400–510 ms long tasks are software-GL work executed in the renderer process (harness artifact) and are left for the real-GPU baseline. Gates: `pnpm run ci` exit 0, 16 flows, 54 goldens, perf gates green.
