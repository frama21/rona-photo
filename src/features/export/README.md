# Export

The export dialog. The user picks a destination, file format, size, sharpening, metadata and watermark, then writes the
selected photos. A second export waits for the first, and an original is never replaced. It also runs MCP-bridge exports and offers to resume an interrupted batch.

## Public API

`index.ts` exports:

- `modal` (`ModalEntry`): `id: "export"`, lazy `pages/ExportPage` (`ExportDialog`), `preload`, `keepMounted: true`.
- `pendingExportJobId`: startup hook, from `services`; the id of an interrupted batch whose finished files were kept
  (ADR-0026).
- `watchExportResume()`: offers to resume an interrupted batch; the resume code loads only when there is one.
- `planBridgeExport(images, params)`: plans an MCP export (where files would land, what exists); loads the export engine
  on first call.
- `runBridgeExport(images, params)`: runs an MCP export into the project folder, with no picker.

There is no `routes.ts`.

## Structure

```
components/   form sections (Size, File, Sharpening, Metadata, Destination, FileName), PresetMenu, watermark editor
constants/    form, checkpoint, summary constants
helpers/      execute-export, eta, limits, naming-token, form and summary helpers
hooks/        useExportForm, useWatermarkPreview
locales/      en.ts, id.ts
pages/        ExportPage (ExportDialog)
services/     export, export-bridge, export-checkpoint, export-resume, export-watermark, export-worker-client, access and
              error services
tests/        unit-test/{components,helpers,services}, e2e-test/
types/        export, bridge, checkpoint, worker-client, form types
```

There is no `stores/` folder.

## Dependencies

- `@/core/entities` (including `image-record` and `mcp-bridge`), `@/shared/i18n`, `@/shared/components`,
  `@/shared/services`, `@/shared/helpers`.
- `@/core/export` (the export engine: queue, batch loop, targets, worker), `@/core/storage`, `@/core/render`.
- `@/app/stores` (UI and catalog), `@/app/config`.

Features never import other features (oxlint `rona/element-types`); Export imports none.

Depended on by:

- `src/app/modals/constants/modal-host.constants.ts` (modal glob).
- `src/app/services/init.service.ts` imports `pendingExportJobId` and `watchExportResume`.
- `src/app/services/mcp-bridge/mcp-tools.service.ts` imports `planBridgeExport` and `runBridgeExport`.
- `src/app/tests/unit-test/stores/mcp-tools.test.ts` mocks `@/features/export`.

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`. There is no `integration-test` folder yet.

```
pnpm test:unit
pnpm exec vitest run src/features/export
pnpm exec playwright test --project=flows src/features/export/tests/e2e-test
```

E2E specs: `export-dialog`, `export-parity`, `export-privacy`, `export-source`, `mobile-export`.

## Removing this feature

Delete `src/features/export`. The modal and `locales/` are found by glob. Check with
`node scripts/check-feature-removal.ts export`. Removal is not clean for the app, because app code imports the
feature's named exports, not only the glob:

- `src/app/services/init.service.ts` imports `pendingExportJobId` and `watchExportResume` from `@/features/export`.
- `src/app/services/mcp-bridge/mcp-tools.service.ts` imports `planBridgeExport` and `runBridgeExport`.
- `"export"` stays in the `ModalId` union (`src/app/stores/types/stores.types.ts`) and in `BLOCKING_MODALS`
  (`src/app/services/mcp-bridge/constants/mcp-client.constants.ts`).
- `openModal("export")` is called from `src/app/router/layouts/navbar/TopNavbar.tsx` and
  `layouts/helpers/use-global-shortcuts.helpers.ts`.
- `e2e/flows/edit-export.spec.ts` and `e2e/perf/export-memory.spec.ts` exercise export.
