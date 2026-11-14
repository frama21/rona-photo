# ADR-0037 — `design-system/` is a read-only copy of the creative-suite guide

**Status:** Accepted · 2026-11-14 (owner decision for the creative-suite workspace). Changes no earlier decision.

**Context.** RONA, NATA and KALA share one visual identity and design system. The owner decided against shared npm
packages or a separate repo: the guide has one source, `design-system/` at the root of the creative-suite workspace,
and a sync script copies it into each product repo. The guide holds:

- the spec;
- the tokens (`tokens.json`, `tokens.css`);
- component guides and previews;
- the logos;
- the `.creative-suite.json` catalogue contract.

The app does not import the copy. RONA keeps its own components and implements the guide in its own code (the migration
is tracked in the workspace's Notion hub, row E1-6).

Several repo-wide tools would otherwise treat the copy as RONA source:

- `eslint .`;
- `prettier --write .` and the lefthook `prettier --check`;
- Tailwind v4's automatic source detection, which would add the previews' classes to RONA's CSS;
- Vite's dependency scan, which by default crawls every `*.html` in the repo;
- the Docker build context.

**Decision.** `design-system/` at the repo root, next to `src/`, is a synced, read-only copy.

- **Never edit it here.** Change the source in the workspace root, then refresh the copy. Run these from the
  workspace root:
  - `node design-system/scripts/sync.mjs --only rona-photo` refreshes the copy;
  - `node design-system/scripts/sync.mjs --only rona-photo --check` fails when the copy drifts from its source.
- **Not app code.** Nothing under `src/` imports it, and it is excluded from:
  - ESLint (`globalIgnores` in `eslint.config.js`);
  - Prettier (`.prettierignore`);
  - Tailwind class detection (`@source not "../../../design-system"` in `src/app/styles/globals.css`);
  - Vite's dependency scan (`optimizeDeps.entries: ["index.html"]` in `vite.config.ts`);
  - the Docker build context (`.dockerignore`).
- **Part of the knowledge graph on purpose.** graphify does index it (there is no `.graphifyignore`), so work on a new
  feature finds the design language next to the code.
- **The `src/` checks are unaffected:** `check:layout`, `check:files`, `check:separation`, `check:tokens`, `check:i18n`,
  `check:deps` and `check:cycles` only scan `src/`. Vitest, coverage, Storybook and Sonar don't reach the folder either.

**Consequences.**

- **Commits:** a sync shows up as changes under `design-system/` only. Commit them like any other change; they need no
  ADR of their own.
- **Build:** the bundle and the CSS do not change because of the copy.
- **Where the rules live:** the guide is the reference for RONA's tokens, components and copy. When the guide and RONA's
  code disagree, the code describes current behaviour and the migration closes the gap.
