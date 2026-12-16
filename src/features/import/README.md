# Import

The user adds photos to the open project: drops files or a folder, reviews the staged list, sets options and watches progress. Opened from Welcome and Library.

## Public API

`index.ts` exports one name:

- `modal` — a `ModalEntry` with id `"import"`; lazy page `pages/ImportPage` (component `ImportDialog`), with `preload` and `keepMounted: true`.

No `routes.ts`.

## Structure

```
components/   DropZone, StagedFiles, ImportOptions, ImportProgress, ImportHeader, ImportFooter, NoProjectNotice
constants/    import.constants.ts
helpers/      import.helpers.ts, close-import.helpers.ts
stores/       import.store.ts (staged files, progress)
types/        import.types.ts
locales/      en.ts, id.ts
pages/        ImportPage.tsx
tests/        unit-test/ (stores, services), e2e-test/ (large-folder, xmp-import)
```

## Dependencies

Imports only from `@/app/`, `@/shared/` and `@/core/`; features never import other features (oxlint `rona/element-types`).

- `@/app/stores`, `@/app/config`
- `@/shared/components`, `@/shared/i18n`, `@/shared/services` (catalog import), `@/shared/helpers`
- `@/core/storage`, `@/core/codecs`. The import pipeline and its queue live in `@/core/project`, reached through
  `@/shared/services`.

Used by:

- `src/app/modals` (glob of `src/features/*/index.ts`), `ModalId` and `MODAL_FLAG` in `src/app/stores`.
- `BLOCKING_MODALS` in `src/app/services/mcp-bridge/constants/mcp-client.constants.ts` lists `"import"`.
- Openers: `src/app/router/layouts/navbar/TopNavbar.tsx` (2 places) and `ProjectMenu.tsx`, `src/features/library/components/grid/ImageGrid.tsx` and `src/features/welcome/services/welcome-actions.service.ts`, all via `openModal("import")` with no `hasModal` guard.

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`.

- `pnpm test:unit` / `pnpm test:integration`
- `pnpm exec vitest run src/features/import`
- `pnpm exec playwright test --project=flows src/features/import/tests/e2e-test`

## Removing this feature

Deleting `src/features/import/` removes the modal and its messages without editing the app (both discovered by glob), but the app is left with dead entry points. It is not a clean removal. Check with `node scripts/check-feature-removal.ts import`.

Leftovers:

- `"import"` in `ModalId`, `MODAL_FLAG` and `BLOCKING_MODALS`.
- Unguarded `openModal("import")` in `TopNavbar.tsx`, `ProjectMenu.tsx`, `ImageGrid.tsx` and `welcome-actions.service.ts`: the buttons would do nothing.
- `e2e/` specs that set up a project through the import flow (several files under `e2e/flows`, `e2e/perf`, `e2e/visual`) would fail.
