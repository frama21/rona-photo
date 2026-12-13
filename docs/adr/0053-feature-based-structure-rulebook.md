# ADR-0053 — Feature folders, rulebook naming, per-owner locales and barrels

**Status:** Accepted · 2026-12-13 (owner request: follow the team's "Structure Base Code Project Frontend ReactJS"
rulebook). Amends ADR-0020 (`modules/` becomes `features/`) and supersedes the file-naming part of ADR-0021 (item 4
suffixes and item 5's `page.tsx`). The four-folder split, module routes, module stores, the event bus and "one kind per
file" stay.

**Context.** RONA already met the rulebook's core ideas: isolated features (no feature imports another; enforced by
`rona/element-types` and `rona/entry-point`), build-time route discovery from each feature's `routes.ts`, one kind of
code per file (`check:separation`) and pages that only compose. It differed in names and plumbing: `modules/` instead of
`features/`; `x.constant.ts`, `x.helper.ts`, `use-x.hook.ts` instead of `x.constants.ts`, `x.helpers.ts`, `useX.ts`;
`page.tsx` instead of `pages/NamePage.tsx`; kebab component files and `ui/` subfolders; 265 of 267 kind folders without
a barrel and about 1,900 deep imports; message catalogues in one big part per feature (develop: 385 keys) listed by hand
in `app/i18n`; tests in `tests/unit` only; one error boundary for the whole app; one import cycle tolerated by a
baseline; no README per feature and no check that removing a feature leaves the rest working.

**Decision.**

1. **Folders.** `src/{app,features,core,shared}`. `features/<x>` is the old `modules/<x>`. `core/` stays: it is the
   React-free, worker-safe engine (render, codecs, colour, storage, AI, workers), the rulebook's `shared/lib` with a
   stricter rule, and is kept as a documented exception.
2. **Names.** Kind folders hold `<topic>.constants.ts`, `<topic>.types.ts`, `<topic>.helpers.ts`, `hooks/useX.ts`,
   `<topic>.service.ts`, `<topic>.store.ts`. Pages are `pages/<Name>Page.tsx` (no barrel, lazy-imported by `routes.ts`
   or the modal entry). Component files are PascalCase; a component with companion files gets a PascalCase folder with
   its entry at the root (`Filmstrip/Filmstrip.tsx`); subcomponents live in `components/` (the old `ui/`). Grouping
   folders without an entry stay kebab-case, like `shared/components/ui`.
3. **Barrels.** Every folder has an `index.ts` with explicit named re-exports; `export *` is banned. Imports across
   folders go through the barrel; files in one folder import each other directly. Exceptions: worker entries import
   directly, lazy pages, CSS, and `locales/` parts.
4. **Locales per owner.** Each unit (component folder, feature, shared area, app area) keeps its messages in
   `<unit>/locales/{en,id}.ts`, placed by where the keys are used (deepest common owner, the rulebook's promotion rule).
   `src/app/i18n` is the orchestrator: it collects every part with `import.meta.glob`, one chunk per locale, rejects a
   duplicate key, and registers them with the config in `src/app/config/i18n.config.ts`. Only `app/i18n` may import a
   `locales/` file.
5. **Tests.** A unit's tests live in `tests/{unit-test,integration-test,e2e-test}`; shared setup, fixtures and mocks in
   `src/test/`. Cross-feature Playwright suites (accessibility, focus, visual, performance, PWA) stay in `e2e/`.
6. **Resilience.** Each routed page has its own error boundary (retry; reload when a lazy chunk fails), inside the
   global one. Modal entries are discovered by glob like routes, so a feature folder can be deleted without editing
   `app/`. `scripts/check-feature-removal.ts` proves it for independent features.
7. **Tools.** The rulebook asks for ESLint; RONA keeps oxlint (already the linter, with a local JS plugin) and adds the
   structure rules there: `rona/no-export-all`, `rona/no-deep-import`, `rona/filename-convention`, `rona/max-lines`
   (300 lines, pages 120, a shrinking `PENDING` list) and `rona/locales-import`. Routing stays on wouter; TanStack Query
   is not added (RONA has no server state).

**Consequences.** Every path changes once; the codemods (`scripts/restructure.ts`, `scripts/split-locales.ts`,
`scripts/barrels.ts`, `scripts/move-tests.ts`) did the moves and rewrote importers, configs and path-keyed baselines.
Each feature has a README with its public API, routes, dependencies, tests and removal notes. Files over 300 lines are
listed in `PENDING` and split over time.

## Implementation notes

Commits on `develop`: `82a90b9` (error boundaries, modal discovery, route path validation, `check-feature-removal`),
`3e06c2f` (renames and moves), `7c4d9b66` (locales), `ff95d318` (barrels), `be75e788` (lint rules), `1374be4d` (tests move).

- **Kind-folder barrels only (`scripts/barrels.ts --no-areas`).** Barrels exist in every kind folder and component
  folder (305), each with explicit named exports and no `export *`. Area-level barrels (one per core or shared area)
  were tried and dropped: they changed the module paths that 41 tests pass to `vi.mock` for storage, so the mocks no
  longer hit. Deep imports were rewritten to the nearest kind-folder or component barrel. Imports stay direct for
  same-folder files, files a worker reaches, lazy pages, dynamic `import()` and name clashes between barrels.
- **Thumbnail port.** The `preview-loader` <-> `thumbnail` cycle was cut with a thumbnail port; `check:cycles` reports 0.
- **Deep-import baseline.** `rona/no-deep-import` treats any folder with an `index.ts` as an entry and lets an
  `index.ts` name files in its own subtree. 286 older deep imports are listed in `oxlint/deep-import-baseline.json`;
  `node scripts/deep-import-baseline.ts` rewrites it and refuses new entries.
- **Other rules.** `rona/no-export-all`, `rona/filename-convention`, `rona/max-lines` (300 lines, pages 120; the
  unsplit files are the `PENDING` list in `oxlint/structure.config.ts`) and `rona/locales-import` (only `src/app/i18n`
  imports `locales/`).
- **Locales.** 43 `<unit>/locales/{en,id}.ts` parts; `src/app/i18n/catalogues/{en,id}.ts` merge them with
  `import.meta.glob` (one lazy chunk per locale, a duplicate key throws in dev and tests); `src/app/config/i18n.config.ts`
  holds locales and fallback and the shared runtime gets them through `registerCatalogues`. Keys unchanged (1258).
- **Error boundaries and discovery.** `RouteErrorBoundary` (DS `EmptyState`, `role="alert"`, "Try again", "Reload" after a
  chunk-load failure); `assertUniquePaths` for route paths; modals found by glob of `src/features/*/index.ts`, with a
  registry (`registerModals` / `hasModal`) so menus hide items of a removed feature.
- **Tests.** `scripts/move-tests.ts` moved unit tests to `<unit>/tests/unit-test/<kind>/`, integration tests to
  `<unit>/tests/integration-test/`, feature-owned Playwright specs to `src/features/<x>/tests/e2e-test/`; cross-cutting
  specs stay in `e2e/flows`; root `tests/` became `src/test/`. Scripts: `test:unit`, `test:integration`, `test:all`.
- **Kept on purpose:** `core/` as a documented exception, oxlint instead of ESLint, wouter instead of React Router.
