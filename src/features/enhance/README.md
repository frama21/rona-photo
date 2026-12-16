# Enhance

The AI Enhancement dialog. The user picks photos, chooses an enhancement option and
sets the output, and runs the batch.

## Public API

`index.ts` exports only a modal entry.

- `modal` (`ModalEntry`): `id: "enhance"`, lazy `pages/EnhancePage` (`EnhancementDialog`), `preload`, `keepMounted: true`.
  Open it with `openModal("enhance", { imageIds })`.

There is no `routes.ts`.

## Structure

```
components/   dialog parts: EnhanceHeader, EnhanceOptions, OptionCard, EnhanceSettings, EnhanceOutput, SourcePreview,
              EnhanceCount, EnhanceFooter, SlowDeviceNote
helpers/      enhance.helpers
hooks/        useEnhanceTargets (resolves the photos to enhance)
locales/      en.ts, id.ts
pages/        EnhancePage (EnhancementDialog)
stores/       enhance.store (dialog state)
tests/        unit-test/stores
types/        enhance.types
```

There are no `services/` or `constants/` folders. The inference and the batch loop live in `@/core/ai`; `src/shared/services/enhance` wires them to the store.

## Dependencies

- `@/shared/i18n`, `@/shared/components`, `@/shared/helpers`, `@/core/entities`.
- `@/shared/services` (the enhance run, model probe and batch code).
- `@/app/stores` (`ModalEntry`, UI store: `enhanceTargetIds`, catalog).

Features never import other features (oxlint `rona/element-types`); Enhance imports none.

Depended on by: `src/app/modals/constants/modal-host.constants.ts` collects `modal` by glob over
`src/features/*/index.ts`. Library and Develop open it by id (`openModal("enhance", ...)`), not by import.

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`. Today only `tests/unit-test/stores` exists.

```
pnpm test:unit
pnpm exec vitest run src/features/enhance
```

There are no integration or e2e tests here yet. If `tests/e2e-test` is added, run it with
`pnpm exec playwright test --project=flows src/features/enhance/tests/e2e-test`.

## Removing this feature

Delete `src/features/enhance`. The modal is found by glob, and the messages in `locales/` are merged by glob in
`src/app/i18n/catalogues`. Check with `node scripts/check-feature-removal.ts enhance` (heavy, see the script header).

Concrete references that remain and would not break the build, but would leave a dead id:

- `src/app/stores/types/stores.types.ts`: `"enhance"` in the `ModalId` union.
- `src/app/stores/ui.store.ts` and `src/app/stores/constants/ui.constants.ts`: `enhanceTargetIds`, `enhanceDialogOpen`.
- `src/app/services/mcp-bridge/constants/mcp-client.constants.ts`: `"enhance"` in `BLOCKING_MODALS`.
- Callers that run `openModal("enhance", ...)`: Library's `GridItem.tsx` and Develop (`DetailPanel.tsx`,
  `DevelopPhotoContextMenu.tsx`). After removal these would open nothing; they need a manual edit to hide the buttons.
