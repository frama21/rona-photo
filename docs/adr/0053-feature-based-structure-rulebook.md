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
