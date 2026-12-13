# Library

The grid view of a project: browse and select photos, filter and organise them with the catalog sidebar, edit metadata and compare photos. Core screen at `/p/:projectId/library`.

## Public API

There is no `index.ts` (the feature exports no modal). The only entry is `routes.ts`:

- `routes` — one `RouteEntry`: path `PATTERNS.library` (`/p/:projectId/library`), view `"library"`, lazy `pages/LibraryPage` (`LibraryPage`), with `preload`. Found by `import.meta.glob("/src/features/*/routes.ts")` in `src/app/router/constants/routes.constants.ts`.

## Structure

```
components/   LibraryMain, selection bars, LibraryEdgeSwipe
  grid/         ImageGrid, GridItem, SearchField
  sidebar/      CatalogSidebar, collections, filters, keywords, smart collections
  MetadataPanel/ Exif / File / Info / Keywords sections
  compare/      CompareView
constants/    grid animation, smart rules
helpers/      move actions, reorder, smart rules
hooks/        useCloseDrawerOnBack, useGridChangeAnimation
services/     photo-drag.service.ts
stores/       library-ui.store.ts
types/        grid animation, selection bar, UI, reorder, smart rules
locales/      en.ts, id.ts (plus per-component locales in subfolders)
pages/        LibraryPage.tsx
tests/        unit-test/ (stores, helpers), e2e-test/ (7 specs)
```

## Dependencies

Imports only from `@/app/`, `@/shared/` and `@/core/`; features never import other features (oxlint `rona/element-types`).

- `@/shared/components`, `i18n`, `helpers`, `entities`, `services`, `hooks`, `events`, `types`, `constants`
- `@/app/stores`, `@/app/config`, `@/app/router` (paths)
- `@/core/helpers`

Used by: the route glob above; `AppView` and `AppLocation` types and `paths.library` in `src/app/router`; `route-sync.service.ts`; `App.tsx` and `AppShell.tsx` (view `"library"`); `shortcuts.config.ts` (`context: "library"`). Nothing imports its files directly.

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`.

- `pnpm test:unit` / `pnpm test:integration`
- `pnpm exec vitest run src/features/library`
- `pnpm exec playwright test --project=flows src/features/library/tests/e2e-test`

## Removing this feature

Not supported: Library is a core screen, and `scripts/check-feature-removal.ts` refuses it (`CORE` set with `welcome` and `develop`). Removing the folder would leave:

- `routeForView("library")` finding nothing (`src/app/router`), and `src/app/tests/unit-test/helpers/route-registry.test.ts` expects the views `develop`, `library`, `welcome`.
- `"library"` in `AppView`, `RouteEntry.view`, `AppLocation`, `paths.library`, `PATTERNS.library`, `route-sync.service.ts`, `use-global-shortcuts.helpers.ts`, `App.tsx` and `AppShell.tsx`.
- Specs in `e2e/` (navigation, smoke, visual, perf, pwa and others) that visit it.
