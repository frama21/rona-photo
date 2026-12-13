# Welcome

The first screen at `/welcome`: recent projects, create a new project, open a folder, or drop files to start. Core screen, loaded eagerly because it is the first paint.

## Public API

There is no `index.ts` (no modal). The only entry is `routes.ts`:

- `routes` — one `RouteEntry`: path `PATTERNS.welcome` (`/welcome`), view `"welcome"`, page `WelcomePage` imported eagerly from `./pages`. Found by the glob in `src/app/router/constants/routes.constants.ts`.

## Structure

```
components/   WelcomeMain, WelcomeLauncher, RecentProjects, NewProjectForm, OpenFolderAction, WelcomeDropTarget, WelcomeTopBar, WelcomeFooter, ...
hooks/        useFileDrag.ts
services/     welcome-actions.service.ts (open/create project, open recent)
stores/       welcome.store.ts
types/        welcome.types.ts
locales/      en.ts, id.ts
pages/        WelcomePage.tsx
tests/        unit-test/ (stores/welcome-actions.test.ts); no integration or e2e specs
```

## Dependencies

Imports only from `@/app/`, `@/shared/` and `@/core/`; features never import other features (oxlint `rona/element-types`).

- `@/shared/i18n`, `components`, `services`, `helpers`, `entities`
- `@/app/stores`, `@/app/config`, `@/app/router` (paths)
- `@/core/storage`, `@/core/helpers`
- It reads the modal registry (`hasModal`) to show the Help-menu items for shortcuts, suite workflow and diagnostics, and opens `import` and `settings` with `openModal`.

Used by: the route glob; `src/app/App.tsx` (`routeForView("welcome")`); `AppView`, `AppLocation`, `paths.welcome`, `PATTERNS.welcome`; `ui.store.ts` (initial `view: "welcome"`); `src/app/router/layouts/navbar/TopNavbar.tsx` deep-imports `@/features/welcome/services/welcome-actions.service` (the one place app code reaches into a feature file).

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`.

- `pnpm test:unit`
- `pnpm exec vitest run src/features/welcome`

No e2e specs live here; the screen is covered by `e2e/smoke.spec.ts`, `e2e/flows/navigation.spec.ts`, `wcag.spec.ts` and `e2e/visual/screens.spec.ts`.

## Removing this feature

Not supported: `scripts/check-feature-removal.ts` refuses it (`CORE` set). References that break:

- `routeForView("welcome")` in `App.tsx`; `route-registry.test.ts` expects the three views.
- `"welcome"` in `AppView`, `RouteEntry.view`, `AppLocation`, `paths`, `PATTERNS`, `ui.store.ts` and `route-sync.service.ts`.
- The dynamic import in `TopNavbar.tsx` (compile error).
- The e2e specs listed above.
