# Suite workflow

A dialog (Settings > About, moved from the Help menu on 2026-12-14) that explains how NATA, RONA and KALA share one project folder, step by step.

## Public API

`index.ts` exports one name:

- `modal` — a `ModalEntry` with id `"suite-workflow"`; lazy page `pages/SuiteWorkflowPage` (component `SuiteWorkflowDialog`) with `preload`.

No `routes.ts`.

## Structure

```
components/   WorkflowSteps, WorkflowHeader, WorkflowFooter
constants/    suite-workflow.constants.ts (the steps)
locales/      en.ts, id.ts
pages/        SuiteWorkflowPage.tsx
tests/        integration-test/ (page.test.tsx); no unit or e2e specs
```

## Dependencies

Imports only from `@/app/` and `@/shared/`; features never import other features (oxlint `rona/element-types`).

- `@/app/stores`
- `@/shared/components`, `@/shared/i18n`

Used by:

- `src/app/modals` glob, `ModalId` and `MODAL_FLAG` (`suiteWorkflowOpen`) in `src/app/stores`.
- Entry point: the Suite workflow button in `src/features/settings/components/sections/AboutSection.tsx`, guarded by
  `hasModal("suite-workflow")`.
- `src/app/router/services/route-sync.service.ts` calls `ui.closeModal("suite-workflow")` on navigation (safe when the modal does not exist).

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`; only `integration-test` is used.

- `bun run test:integration`
- `bun test --parallel src/features/suite-workflow`

There is no e2e spec in the feature; `e2e/xbrowser/smoke.spec.ts` opens the dialog from Settings > About.

## Removing this feature

Delete `src/features/suite-workflow/`. Modal and messages are discovered and the About button is hidden by `hasModal`. Verified removable with `bun scripts/check-feature-removal.ts suite-workflow`.

Leftovers (harmless):

- `"suite-workflow"` in `ModalId` and `MODAL_FLAG`.
- The `closeModal("suite-workflow")` call in `route-sync.service.ts`.
- `e2e/xbrowser/smoke.spec.ts` expects the "Suite workflow" button and dialog and would fail.
