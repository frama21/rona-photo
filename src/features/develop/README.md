# Develop

The editing screen. The user opens a photo, adjusts it (tone, colour, detail, crop, masks, retouch, presets, AI
enhance), steps through history and compares before and after.

## Public API

There is no feature-level `index.ts` and no `modal` export. The app reaches Develop only through `routes.ts`.

- `routes` in `routes.ts`: one `RouteEntry` for `PATTERNS.develop` (`/p/:projectId/develop/:imageId`), `view: "develop"`.
  `page` is the lazy `pages/DevelopPage`, `navbarActions` the lazy `components/navbar-actions`, and `preload` loads both.

Only tests import from inside the feature: `components/presets` (`parsePresetFile` and `serializePresets`, used by
`src/test/compat` and `src/test/fuzz`), plus `stores` and `hooks/useEditorEvents` (`src/test/fuzz`).

## Structure

```
components/   viewer, edit-panel, masking, presets, history, histogram, left-panel, ToolRail, Filmstrip, ...
constants/    editor, labels, prefetch, output-size constants
helpers/      pure helpers (render pipeline, horizon detect, guided upright, history labels)
hooks/        useEditingImage, useRenderPipeline, useDevelopShortcuts, useHistogram, ...
locales/      en.ts, id.ts (more under the component folders)
pages/        DevelopPage (composes only)
services/     histogram-signal, zoom-tiles-client
stores/       editor.store (with editor-view and editor-mask), develop-ui.store, guide-upright.store
tests/        unit-test/, integration-test/, e2e-test/
types/
```

Main subfolders of `components/`:

- `viewer/`: the canvas, zoom, crop overlay, mask and retouch gizmos.
- `edit-panel/`: the adjustment panels (tone, colour, detail, and so on).
- `masking/`: brush, linear and radial mask panel and services.
- `presets/`: preset list, apply and preset file parse/serialize.
- `history/`, `histogram/`, `ai-enhance/`: history and snapshots, histogram widget, AI actions inside Develop.
- `left-panel/`, `ToolRail/`, `Filmstrip/`, `MobileToolbar/`, `PhotoInfo/`: surrounding chrome.

## Dependencies

Imports, counted over the feature's files:

- `@/core/entities` (image and edit records), `@/shared/i18n`, `@/shared/components` (UI kit), `@/shared/helpers`,
  `@/shared/services`, `@/shared/hooks`, `@/shared/events`, `@/shared/constants`.
- `@/core/render` (WebGL/WebGPU rendering), `@/core/edit` (edit rules), `@/core/ai`, `@/core/export`, `@/core/storage`,
  `@/core/color`.
- `@/app/stores` (catalog, UI, settings), `@/app/config` (shortcuts and others) and `@/app/router` (`PATTERNS`).

Features never import other features (oxlint `rona/element-types`); Develop imports none. Its own files use
`@/features/develop/...` paths for its own folders.

Depended on by: `src/app/router/constants/routes.constants.ts` finds `routes.ts` by glob. The app also names the
`develop` view and route in many places (see Removing this feature).

## Tests

Target layout is `tests/unit-test/<kind>` (components, helpers, hooks, services, stores), `tests/integration-test`
and `tests/e2e-test`.

```
bun run test:unit
bun run test:integration
bun test --parallel src/features/develop
bunx playwright test --project=flows src/features/develop/tests/e2e-test
```

`bun test` picks up `src/**/tests/{unit-test,integration-test}/**/*.test.{ts,tsx}`. The `flows` project also matches
`src/**/tests/e2e-test/**/*.spec.ts`.

## Removing this feature

Develop is a core screen. `scripts/check-feature-removal.ts` refuses it (core set: `welcome`, `library`, `develop`),
and removal is not supported. These references need it:

- `src/app/router/paths.ts`: `PATTERNS.develop`, `AppLocation` kind `develop`, `view: "develop"` in `RouteEntry`.
- `src/app/stores/types/stores.types.ts`: `AppView = "welcome" | "library" | "develop"`.
- `src/app/router/services/route-sync.service.ts`, `layouts/AppShell.tsx`, `layouts/navbar/TopNavbar.tsx` and
  `layouts/helpers/use-global-shortcuts.helpers.ts` switch on the `develop` view.
- `src/app/config/shortcuts.config.ts`: shortcuts with `context: "develop"`.
- `src/shared/services/processing` (`photo-match.service.ts`, `warmup.service.ts`) test `ui.view === "develop"`.
- `e2e/flows`, `e2e/perf`, `e2e/visual` and `e2e/golden` open Develop.
- `src/test/compat` and `src/test/fuzz` import `@/features/develop/components/presets`.
