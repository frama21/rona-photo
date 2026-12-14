# Shortcuts help

A desktop-only dialog listing the keyboard shortcuts.

## Public API

`index.ts` exports one name:

- `modal` — a `ModalEntry` with id `"shortcuts-help"`; lazy page `pages/ShortcutsHelpPage` (component `ShortcutsHelpDialog`) with `preload`.

No `routes.ts`.

## Structure

```
components/   ShortcutsHeader
helpers/      shortcuts-help.helpers.ts
locales/      en.ts, id.ts
pages/        ShortcutsHelpPage.tsx
tests/        unit-test/ (stores), integration-test/ (page), e2e-test/ (shortcuts.spec.ts)
```

## Dependencies

Imports only from `@/app/` and `@/shared/`; features never import other features (oxlint `rona/element-types`).

- `@/app/stores`
- `@/shared/components` (`ModalFrame`, `ShortcutsPanel` does the listing), `@/shared/i18n`

Used by:

- `src/app/modals` glob, `ModalId` and `MODAL_FLAG` (`shortcutsHelpOpen`) in `src/app/stores`.
- Menus: `TopNavbar.tsx` and `src/features/welcome/components/WelcomeTopBar.tsx` check `hasModal("shortcuts-help")`.
- `src/app/router/layouts/helpers/use-global-shortcuts.helpers.ts` calls `openModal("shortcuts-help")` for its key binding.

## Tests

Target layout is `tests/{unit-test,integration-test,e2e-test}`.

- `pnpm test:unit` / `pnpm test:integration`
- `pnpm exec vitest run src/features/shortcuts-help`
- `pnpm exec playwright test --project=flows src/features/shortcuts-help/tests/e2e-test`

## Removing this feature

Delete `src/features/shortcuts-help/`. Modal and messages are discovered, and the menu items are hidden by `hasModal`. This feature was verified removable with `node scripts/check-feature-removal.ts shortcuts-help`.

Leftovers (harmless):

- `"shortcuts-help"` in `ModalId` and `MODAL_FLAG`.
- The global key binding in `use-global-shortcuts.helpers.ts` still calls `openModal("shortcuts-help")` and does nothing.
- `e2e/flows/axe.spec.ts` clicks the "Keyboard shortcuts" menu item on desktop and would fail.
