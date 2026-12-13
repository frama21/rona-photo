# ADR-0021 — One kind per file, module routes, module stores

**Status:** Accepted · 2026-09-25 (follow-up D0–D12). Amends ADR-0020. File naming (item 4 suffixes, item 5 `page.tsx`) superseded by ADR-0053.

**Context.** After ADR-0020 the tree had the right four folders, but files did not. 89 of 149 `.tsx` and 112 of
179 `.ts` files mixed kinds (a component with its constants, types, helpers and hooks). Every `page.tsx` held its
screen's logic. The global store also held Develop's editing session and each screen's UI state. The router
listed the pages by hand.

**Decision.**

1. **Module routes.** A page module owns `routes.ts` (`export const routes: RouteEntry[]`). `app/router` collects
   every `modules/*/routes.ts` with `import.meta.glob` and keeps only the global rules (`/` and not-found
   redirects, the restore gate). A route may add `navbarActions`, a lazy component the top navbar shows (Develop:
   undo, redo, before/after, photo info). Modal modules keep `index.ts` (`modal: ModalEntry`).
2. **`app/stores` is app-wide state only.** It holds project, catalog, status, ui (view, modal flags) and the
   persisted preferences, so `rona-store` is byte-identical. State only one module reads lives in that module's
   `stores/` and is never persisted:
   - Develop's editing session (`editor.store.ts`), which writes each edit back into the catalog record;
   - Develop's and Library's UI state;
   - each modal's dialog state.

   Catalog services (project, import, delete, thumbnails, processing, LUT, enhance) live in `shared/services/`,
   which may use the global store.

3. **Modules talk through `shared/events`.** This is a typed bus with `on`, `emit` and `request`, where a
   `request` stops at the first handler that returns true. The events:
   - `images-changed`, `image-replaced` and `images-removed` keep an open editor in step with catalog changes;
   - `shortcut` hands editor keys to Develop;
   - `back` lets an open sheet or drawer close itself first.

   Opening a photo means making it active: `catalog.focusImage` plus `ui.setView("develop")`. Develop follows the
   active photo.

4. **One kind per file** in `app/`, `modules/`, `core/` and `shared/`. Each unit (a module, a component folder, a
   core area, a shared area) keeps kind folders:
   - `constants/x.constant.ts`
   - `types/x.types.ts` (component props included)
   - `helpers/x.helper.ts` (pure functions)
   - `hooks/use-x.hook.ts`
   - `services/x.service.ts` (classes, facades, I/O, module-level state and its setup)
   - `stores/x.store.ts`

   A `.tsx` file holds only components. `lib/` is gone. These keep their role and name: `index.ts`, `routes.ts`,
   `i18n/{en,id}.ts`, `*.config.ts`, `*.worker.ts`, `*.d.ts`, `app/router/paths.ts` (the `app-paths` boundaries
   element), tests and stories.

5. **Views are composition only.** A `page.tsx`, or a complex shared component's entry, places components; it has
   no hooks, handlers, effects or functions. The logic goes into components, and state several of them share goes
   into the module's `stores/`. A modal page composes `shared/components/modal-frame` (the open flag comes from
   `MODAL_FLAG`) with its own header and body.

**Enforcement.**

- `scripts/check-separation.ts` (in `pnpm check`) classifies every top-level declaration with the TypeScript API.
  It fails on a declaration outside its file's role, and on any hook call in a view. The baseline is empty.
- `scripts/split.ts` is the codemod that moved the declarations and rewrote their importers.
- `check-layout` requires a `routes.ts` or `index.ts` per module.

**Consequences.**

- Initial JS grew by 2.1 KB gzip: Welcome, the first paint, is now 11 small components with per-component compiler
  memo slots.
- Path-keyed ratchets were re-keyed with the same totals (colour literals, i18n literals, coverage areas).
- Guards that silently lost their input were made loud:
  - a size budget whose chunk disappeared now fails;
  - the i18n scanner fails when its engine-label table moves.
