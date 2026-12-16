# Settings

One dialog where the user changes appearance, shortcuts, performance, storage, the MCP connection for AI agents, reads the changelog and the About page. The section is chosen with `openModal("settings", { section })`.

## Public API

`index.ts` exports one name:

- `modal` — a `ModalEntry` with id `"settings"`; lazy page `pages/SettingsPage` (component `SettingsDialog`) with `preload` and `keepMounted: true`.

No `routes.ts`.

## Structure

```
components/   SettingsContent, SettingsHeader, SettingsNav
  sections/     Appearance, Performance, Storage, Mcp (McpSection, McpConfigBlock), About (+ DeveloperSubsection)
  changelog/    changelog view
constants/    settings, changelog, pointer constants
helpers/      changelog.helpers.ts, pointer.helpers.ts
hooks/        useFinePointer.ts
types/        changelog.types.ts
locales/      en.ts, id.ts
pages/        SettingsPage.tsx
tests/        unit-test/ (helpers), integration-test/ (about-section, mcp-section, reduce-motion-switch), e2e-test/ (settings.spec.ts)
```

## Dependencies

Imports only from `@/app/`, `@/shared/` and `@/core/`; features never import other features (oxlint `rona/element-types`).

- `@/app/stores` (most imports), `@/app/config`
- `@/shared/components`, `i18n`, `helpers`, `services`, `hooks`
- `@/core/entities`, `@/core/storage`, `@/core/render`

Used by:

- `src/app/modals` glob, `ModalId`, `MODAL_FLAG` (`settingsOpen`), and `SettingsSection` / `ui.settingsSection` in `src/app/stores` (`ui.store.ts` sets the section).
- Openers with no `hasModal` guard: `TopNavbar.tsx`, `src/features/welcome/components/WelcomeTopBar.tsx` and `WelcomeFooter.tsx`. `TopNavbar` and `WelcomeTopBar` also have `data-preload="settings"`.

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`.

- `pnpm test:unit` / `pnpm test:integration`
- `pnpm exec vitest run src/features/settings`
- `pnpm exec playwright test --project=flows src/features/settings/tests/e2e-test`

## Removing this feature

Delete `src/features/settings/`; the modal and messages are discovered. Check with `node scripts/check-feature-removal.ts settings`. It is not a clean removal, because the Settings buttons are always shown:

- `"settings"` in `ModalId` and `MODAL_FLAG`; `SettingsSection` type and `settingsSection` state in the UI slice.
- Unguarded `openModal("settings")` in the navbar and the Welcome top bar and footer.
- `e2e/flows` specs that open the Settings dialog (`overlays`, `focus-ring-clip`, `focus` and others), plus `src/app/tests/unit-test/services/route-preload.test.ts` (uses a mock `"settings"` id).
