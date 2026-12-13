# Diagnostics

A dialog where the user copies a diagnostics report (app version and commit, GPU/WebGPU info, recent errors, export traces and import timings) to attach to a bug report (SRS-FTR-040).

## Public API

`index.ts` exports one name:

- `modal` — a `ModalEntry` with id `"diagnostics"`; the page is lazy (`pages/DiagnosticsPage`, component `DiagnosticsDialog`) with a `preload`.

No `routes.ts`: the feature is a modal only, opened with `openModal("diagnostics")`.

## Structure

```
components/   DiagnosticsHeader, DiagnosticsReport
constants/    diagnostics.constants.ts
helpers/      diagnostics.helpers.ts (builds the report)
types/        diagnostics.types.ts
locales/      en.ts, id.ts (merged by glob in src/app/i18n/catalogues)
pages/        DiagnosticsPage.tsx (composes the dialog)
tests/        unit-test/, integration-test/, e2e-test/
```

## Dependencies

Imports only from `@/app/`, `@/shared/` and `@/core/`; features never import other features (oxlint `rona/element-types`).

- `@/app/stores` (modal state, status), `@/app/config`
- `@/shared/components`, `@/shared/i18n`, `@/shared/services`
- `@/core/render` (GPU detection), `@/core/helpers` (stage timings)

Used by:

- `src/app/modals/constants/modal-host.constants.ts` finds its `modal` through a glob of `src/features/*/index.ts`.
- `src/app/stores/types/stores.types.ts` (`ModalId`) and `src/app/stores/constants/ui.constants.ts` (`MODAL_FLAG`).
- Entry points: `src/app/router/layouts/navbar/TopNavbar.tsx` and `src/features/welcome/components/WelcomeTopBar.tsx` (both guarded by `hasModal("diagnostics")`), and `src/features/settings/components/sections/AboutSection.tsx` (not guarded).

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`.

- `pnpm test:unit` / `pnpm test:integration`
- `pnpm exec vitest run src/features/diagnostics`
- `pnpm exec playwright test --project=flows src/features/diagnostics/tests/e2e-test`

## Removing this feature

Delete `src/features/diagnostics/`. The modal (glob of `index.ts`) and the messages (glob of `locales/`) are discovered, so no app code needs editing. Check with `node scripts/check-feature-removal.ts diagnostics` (heavy: tsc, lint, cycles, i18n checks, vitest on a scratch copy).

Leftovers after deletion:

- `"diagnostics"` stays in the `ModalId` union (`stores.types.ts`) and `MODAL_FLAG` (`ui.constants.ts`), and its open flag stays in the UI slice.
- `AboutSection.tsx` calls `openModal("diagnostics")` without `hasModal`, so that button would do nothing.
- No spec in `e2e/` visits it; its own spec is inside the feature folder.
