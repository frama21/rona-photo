# Preset sync

From the Develop filmstrip the user copies the active photo's edit settings onto the other selected photos, choosing which panels to sync and optionally matching exposure.

## Public API

`index.ts` exports one name:

- `modal` — a `ModalEntry` with id `"preset-sync"`; lazy page `pages/PresetSyncPage` (component `SyncSettingsDialog`) with `preload`.

No `routes.ts`.

## Structure

```
components/   PanelChecklist, MatchExposures, SourceThumb, SyncSourceSummary, SyncHeader, SyncFooter
constants/    preset-sync.constants.ts
helpers/      preset-sync.helpers.ts
hooks/        useSyncSource.ts
stores/       preset-sync.store.ts
types/        preset-sync.types.ts
locales/      en.ts, id.ts
pages/        PresetSyncPage.tsx
tests/        unit-test/ (stores), integration-test/ (page), e2e-test/ (preset-sync.spec.ts)
```

## Dependencies

Imports only from `@/app/` and `@/shared/` (no `@/core/`); features never import other features (oxlint `rona/element-types`).

- `@/app/stores`
- `@/shared/components`, `@/shared/i18n`, `@/shared/entities`, `@/shared/services`

Used by:

- `src/app/modals` glob, `ModalId`, and `MODAL_FLAG` (`presetSyncOpen`) in `src/app/stores`.
- `BLOCKING_MODALS` in `src/app/services/mcp-bridge/constants/mcp-client.constants.ts`.
- Openers in `src/features/develop`: `components/DevelopSelectionBar.tsx` and `components/Filmstrip/Filmstrip.tsx` call `openModal("preset-sync")` without `hasModal`.

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`.

- `pnpm test:unit` / `pnpm test:integration`
- `pnpm exec vitest run src/features/preset-sync`
- `pnpm exec playwright test --project=flows src/features/preset-sync/tests/e2e-test`

## Removing this feature

Delete `src/features/preset-sync/`; the modal and messages are discovered by glob. Check with `node scripts/check-feature-removal.ts preset-sync`. App code still compiles but keeps these leftovers:

- `"preset-sync"` in `ModalId`, `MODAL_FLAG` and `BLOCKING_MODALS`.
- The two Develop buttons above stay and would do nothing (no `hasModal` guard).
- No spec in `e2e/` mentions it; its only e2e spec is in the feature folder.
