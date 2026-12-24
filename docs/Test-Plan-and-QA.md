# Test Plan & Quality Assurance (QA)

**Product:** RONA v2 (revamp of v1.3.0) · **Document status:** 1.0 · 2026-09-23 · Owner: RONA maintainer (single-developer project, PRD A-03)
**Related:** [README](README.md) · [PRD](PRD.md) · [User Journey](User-Journey-and-Flow.md) · [SRS](SRS.md) · [SDD](SDD.md) · [Principles](Engineering-Principles.md) · [Security](Security.md)

> This plan makes the SRS **verifiable**. Every `SRS-*` row is covered by at least one `TC-*` below (checked by a script, §14). Because the team is **one developer**, automation is the reviewer (A-15): most test cases are automated jobs run by `bun run ci` or by hand (there is no CI service), and manual work is limited to audits that machines cannot do.

---

## 1. Introduction

### 1.1 Purpose and scope

Defines the test strategy, levels, environments, data, test cases, gates, defect process and reports for the v2 revamp. In scope: everything under `src/`, build/CI configuration, hosting headers, migration and compatibility, accessibility (WCAG 2.2 AA), performance on the low-end profile, security checks, and i18n (English, Indonesian). Out of scope: the Python training project (only its contract with the app is tested).

### 1.2 Quality objectives

| Objective                            | Measure                                                                | Source      |
| ------------------------------------ | ---------------------------------------------------------------------- | ----------- |
| No visual regression in rendering    | Golden images within tolerance on both GPU backends                    | REQ-TST-001 |
| No data loss and no manual migration | Compatibility corpus opens; round trip v1.3 → v2 → v1.3 equal          | REQ-DAT-*   |
| Accessible to WCAG 2.2 AA            | 0 critical/serious axe issues; manual audit and AT matrix passed       | REQ-A11Y-*  |
| Fast on mid-to-low devices           | Budgets met and improved over P0 baseline                              | REQ-PRF-*   |
| Private and hardened                 | Zero-egress test; CSP/headers snapshot; parser fuzz clean; audit clean | REQ-SEC-*   |
| Fully bilingual                      | 100% key coverage; no clipped text at +40%                             | REQ-I18-*   |
| Maintainable                         | Coverage floors; boundaries and cycles enforced; onboarding ≤ 1 day    | REQ-ARC/DEV |

### 1.3 Definitions

**Golden image** — reference render used to detect visual change. **Compatibility corpus** — captured v1.x artefacts (DB, sidecars, presets, prefs). **Low-end profile** — A-13 (CPU throttle 4×, Slow-4G). **Gate** — automated pass/fail check that blocks a merge or release.

## 2. Test strategy

### 2.1 Levels and tools (proposed; D-11 allows additions)

| Level               | Code | What it proves                                                                 | Tools                                                                                   |
| ------------------- | ---- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Static / inspection | IN   | Structure, dependencies, tokens, i18n keys, licences, config                   | oxlint (layer boundaries, a11y, JSDoc), `madge`, custom guard scripts (`bun run check`) |
| Unit                | UT   | Pure logic (engine domain, math, mappers, migrations, formatters)              | `bun test`                                                                              |
| Property-based      | PT   | Invariants over many random inputs (slider commit, virtual grid, parsers)      | `bun test`, seeded random runs (`src/test/fuzz`)                                        |
| Component           | CT   | Behaviour and a11y of UI components in isolation, both themes/locales          | `bun test` + Testing Library; component docs in the suite design system's Storybook     |
| Integration         | IT   | Store + persistence + engine seams (with in-memory folder and IndexedDB fakes) | `bun test`                                                                              |
| Golden image        | GT   | Rendering parity per backend                                                   | Playwright + software GL, image diff                                                    |
| End-to-end          | E2E  | Journeys UJ-01…10 across the real app                                          | Playwright (Chromium; Firefox/WebKit smoke)                                             |
| Accessibility       | AX   | Automated WCAG checks on every screen/state                                    | `@axe-core/playwright`                                                                  |
| Visual regression   | VR   | Layout and theme parity per breakpoint × theme × locale                        | Playwright screenshots                                                                  |
| Performance         | PF   | Budgets and improvements on the low-end profile                                | Playwright + CDP, `bun run check:perf`, `bun run check:size`                            |
| Security            | SC   | Zero egress, headers/CSP, hostile inputs, dependency and supply-chain checks   | Playwright network assertions, seeded fuzz tests, `bun audit`, `bun run sbom`           |
| Manual / demo       | MN   | Assistive-technology use, exploratory checks, demonstrations                   | Checklists (§10)                                                                        |

### 2.2 Principles

1. **Test before move.** No baseline behaviour is refactored without a passing test that captured it on v1.3.0 (SRS-BL-013).
2. **Smallest level that proves it.** Prefer unit/property over e2e; use e2e for journeys and integration risks only.
3. **Deterministic by design.** Fixed seeds (grain), software GL for goldens, fake timers/clock, no real network.
4. **Risk-based depth.** Data safety, rendering parity and accessibility get the deepest coverage.
5. **Fast feedback.** The _fast_ gate (`bun run ci`) runs in ≤ 10 minutes; heavy suites run by hand (§2.4).
6. **Flake = defect.** A flaky test is quarantined within one day and fixed within seven (§11.4).

### 2.3 Coverage floors (SRS-NFR-022)

Goals: engine and `shared/lib` ≥ 90% · stores ≥ 80% · hooks ≥ 70% · UI components ≥ 60%. The gate (`bun run check:coverage`) is a ratchet: line coverage per area may not fall more than 0.3 points below `scripts/coverage-baseline.json` (the engine, `core` without `core/storage`, is at 99.9%).

### 2.4 Layout and commands

Tests live in `<unit>/tests/{unit-test/<kind>,integration-test,e2e-test}/`; each module of `src/core` is a unit of its own (`check:layout` rejects a `core` test anywhere else). Shared helpers, the compatibility corpus and the seeded fuzz tests are in `src/test/`; guard scripts and lint rules have Node tests (`scripts/guards.test.ts`, `oxlint/tests/`); the MCP server's tests are in `mcp/tests/`.

| Command                                                  | Runs                                                                                                 |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `bun run test`                                           | `bun test`: unit and integration tests, `src/test`, `mcp/tests`                                      |
| `bun run test:unit` / `test:integration`                 | Unit tests and `src/test` / integration tests                                                        |
| `bun run test:coverage`                                  | `bun run test` with coverage                                                                         |
| `bun run test:e2e`                                       | `chromium` project: `e2e/smoke.spec.ts`                                                              |
| `bun run test:flows`                                     | `flows` (`e2e/flows` and every `e2e-test/` folder under `src/`, `core` included) and `mobile-webkit` |
| `bun run test:headless`                                  | `headless`: the engine with no React and no app (`e2e/headless`)                                     |
| `bun run test:golden`                                    | `golden`                                                                                             |
| `bun run test:visual`                                    | `visual` (the committed baselines are from macOS)                                                    |
| `bun run test:pwa`                                       | `pwa`, production build, one worker                                                                  |
| `bun run test:perf` / `test:soak`                        | `perf` / `soak`, production build                                                                    |
| `bun run test:xbrowser`                                  | `firefox` and `webkit`                                                                               |
| `DEPLOY_URL=<url> bunx playwright test --project=deploy` | RAW smoke against a deployed site                                                                    |

`bun run test:all` is `test`, `test:e2e` and `test:flows`. Playwright starts or reuses a dev server on port 5174 and a preview server on 4174 (`E2E_DEV_PORT`, `E2E_PORT`); run `bun run build` first for the production-build projects.

## 3. Environments and data

| Environment | Purpose                                                      | Notes                                                                            |
| ----------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Local dev   | Unit, component, quick e2e, and the full gate (`bun run ci`) | Headers on for isolation; there is no CI service configured for this repo (A-15) |
| Low-end lab | Perf and soak                                                | Emulation: CPU 4×, Slow-4G for the cold load; real Android device monthly (A-13) |

### 3.1 Test data (fixtures)

| Set                  | Content                                                                                                                                                | Notes                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Golden set           | (image, settings) cases (Appendix A, `e2e/golden/cases.ts`)                                                                                            | Synthetic and self-owned images only (no third-party copyright) |
| Compatibility corpus | v1.0–1.3 single-file DB, sharded DB (1,001+ images), OPFS DB, `.rona.json`, `.xmp`, presets, export presets, localStorage snapshot                     | `src/test/compat/`; anonymised                                  |
| RAW samples          | One redistributable sample (`e2e/fixtures/raw/lx7.rw2`); larger local sets through `RONA_PERF_RAW_DIR`                                                 | Licence noted per file                                          |
| Hostile inputs       | Truncated/cyclic TIFF, dimension bombs, pathological XMP/regex inputs, oversized `.cube`, prototype-pollution JSON, XSS strings in names/EXIF/keywords | Doc 08 §7, §11                                                  |
| Large catalog        | Seeder for 10,008 records (dev-only tool)                                                                                                              | Not shipped to production                                       |
| Locale fixtures      | Pseudo-locale, long Indonesian strings                                                                                                                 | —                                                               |

## 4. Entry and exit criteria, gates

| Gate                    | When                                    | Checks                                                                                                                         | Blocks        |
| ----------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| **Pre-commit**          | Every commit                            | oxlint (staged), `bun fmt` check, typecheck                                                                                    | Commit        |
| **Fast** (`bun run ci`) | Before a change is done                 | Lint, typecheck, unit/integration tests with the coverage ratchet, guards (`bun run check`), build, `check:dist`, `check:size` | Merge         |
| **Slow** (by hand)      | When the area changed; before a release | Golden (both backends), headless, flows + axe, visual regression, PWA, perf on low-end profile, audit + SBOM                   | Merge (PR)    |
| **Phase exit**          | End of P0…P4                            | Gate table in PRD §9.2 plus the phase-specific checks in §4.1                                                                  | Release train |
| **Release**             | Before production                       | Full suite green; manual audits (§10); no open S1/S2; rollback rehearsed; post-deploy checks defined                           | Deploy        |
| **Post-deploy**         | After deploy                            | `crossOriginIsolated === true`, RAW decode smoke, header check, offline smoke                                                  | Roll back     |

### 4.1 Phase-specific exit checks

| Phase | Additional exit evidence                                                                                    |
| ----- | ----------------------------------------------------------------------------------------------------------- |
| P0    | Golden suite and compat corpus green on v1.3.0; baselines committed; CI guards live                         |
| P1    | Golden diffs within tolerance; store/DB tests green; perf gain on ≥ 3 metrics vs baseline; no import cycles |
| P2    | axe 0 critical/serious; screenshots approved; prefs migration test green; offline e2e green                 |
| P3    | Manual WCAG audit passed; AT matrix run; soak and low-end budgets green; Indonesian 100%                    |
| P4    | Fuzz suites clean; SBOM and audit clean; upgrade/rollback test green; Trusted Types report reviewed         |

## 5. Test case catalogue

**Columns:** Level codes per §2.1. **Rel** = release train (R1–R4). **Pri** = P1 (must pass to release), P2, P3. Each case lists the SRS rows it verifies. Procedures are summaries; automated cases carry the full procedure in code.

### 5.1 Constraints and structure (`CON`, `ARC`)

| TC     | Title                                    | Level   | SRS                                   | Rel | Pri | Procedure → expected                                                                                                                                                                                                                                       |
| ------ | ---------------------------------------- | ------- | ------------------------------------- | --- | --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-001 | Layer and feature boundary lint fixtures | IN      | SRS-ARC-002, SRS-ARC-003              | R1  | P1  | `bun run test:lint` runs violating fixtures (deep import, shared→feature, feature→app, disallowed edge, an engine imported past its door) → each fails; clean tree passes                                                                                  |
| TC-002 | Engine independence                      | IN, E2E | SRS-ARC-004, SRS-ARC-006              | R1  | P1  | `bun check -b` checks `core` on its own (`tsconfig.core.json`); lint forbids React, UI and app imports and DOM globals there; `bun run test:headless` imports, applies a preset, undoes and exports with no React on the page; backends satisfy `Renderer` |
| TC-003 | No import cycles                         | IN      | SRS-ARC-005                           | R1  | P1  | `check:cycles` on `src` → zero cycles; injected cycle fixture fails                                                                                                                                                                                        |
| TC-004 | Source layout                            | IN      | SRS-ARC-001                           | R1  | P1  | `check:layout`: top-level dirs are `app, features, core, shared` (plus `test`); each feature has `routes.ts` or `index.ts`; a `core` test sits in `src/core/<module>/tests/`                                                                               |
| TC-005 | Forbidden dependencies and `asChild`     | IN      | SRS-ARC-013, SRS-CON-001, SRS-UIK-003 | R1  | P1  | Fail if manifest/lockfile contains `radix-ui`, `@radix-ui/*`, `@tanstack/*`, or source contains `asChild`; guard self-test with a fixture                                                                                                                  |
| TC-006 | Duplicate code scan                      | IN      | SRS-ARC-008                           | R1  | P2  | Review: named utilities (`clamp01`, `makeCanvas`, `u16`, renderer lease) have one exported implementation each (no `jscpd`)                                                                                                                                |
| TC-007 | Size and complexity guidelines           | IN      | SRS-ARC-009                           | R1  | P2  | `bun run check:files` (file size guard); waivers must cite an ADR                                                                                                                                                                                          |
| TC-008 | Demo seeding absent from production      | IN      | SRS-ARC-010                           | R1  | P1  | Build; search `dist/` for seeding symbols → none                                                                                                                                                                                                           |
| TC-009 | Route table, lazy screens, history       | E2E     | SRS-ARC-011                           | R1  | P1  | Navigate Welcome→Library→Develop; Back closes overlay first then navigates; reload restores or returns to Welcome                                                                                                                                          |
| TC-010 | Virtualisation dependency and API        | UT      | SRS-ARC-012                           | R1  | P1  | Grid renders via in-repo core; no `@tanstack/*`; see TC-090…094                                                                                                                                                                                            |
| TC-011 | TypeScript strictness                    | IN      | SRS-ARC-014                           | R1  | P2  | `bun check` strict passes; count of `any` waivers reported                                                                                                                                                                                                 |
| TC-012 | Unsafe sinks                             | IN      | SRS-ARC-015                           | All | P1  | Review: no `innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function` in `src/` (no lint rule configured); the Trusted Types trial reports new sinks                                                                                                   |
| TC-013 | Clean-machine onboarding                 | MN      | SRS-ARC-016                           | R4  | P2  | Fresh clone on a clean machine: `bun install && bun run dev` works; recipes in the guide are followable; timed                                                                                                                                             |
| TC-014 | Repository conventions and gate time     | IN      | SRS-ARC-017                           | R1  | P3  | lefthook pre-commit hook active (no commit-message lint); `bun run ci` duration recorded ≤ target                                                                                                                                                          |
| TC-015 | ADR and document ownership               | IN      | SRS-ARC-018                           | All | P3  | `bun run check:adr` (by hand, not a gate): a structural change carries an ADR/doc change or a waiver                                                                                                                                                       |
| TC-159 | State and persistence separation         | IN, IT  | SRS-ARC-007                           | R1  | P1  | Import-graph check: no slice imports persistence; persistence subscribes to the store; store works with no persistence layer                                                                                                                               |
| TC-016 | CSP snapshot and header parity           | SC      | SRS-CON-002, SRS-NFR-010              | All | P1  | Built `<meta>` CSP equals approved snapshot; no CSP header on `**`; `firebase.json` headers mirror `securityHeaders`                                                                                                                                       |
| TC-017 | Post-deploy isolation and RAW smoke      | E2E     | SRS-CON-003                           | All | P1  | Against preview/prod: `crossOriginIsolated === true`; decode a sample RAW in a worker succeeds                                                                                                                                                             |
| TC-018 | Model cache version bump                 | IT      | SRS-CON-004                           | R4  | P1  | Change a model's SHA-256 in the manifest → the new file is fetched once; the old copy is dropped once the new one passed its check (`model-store.test.ts`)                                                                                                 |
| TC-019 | Auto-enhance parameter contract          | UT      | SRS-CON-005                           | R4  | P1  | Compare `PARAM_ORDER/SPEC` with `param_spec.json` fixture from training → equal; mutated fixture fails                                                                                                                                                     |
| TC-020 | Exposure math                            | UT      | SRS-CON-006                           | All | P1  | +1 EV = ×2 in linear light; exposure stays in raw EV; range −5…+5                                                                                                                                                                                          |
| TC-021 | Auto direction and sync                  | UT      | SRS-CON-007                           | All | P1  | Auto never raises highlights or lowers shadows; CA estimate clamped; Auto bypasses Auto-Sync narrowing                                                                                                                                                     |
| TC-022 | Contextual `0` key and star toggle       | CT      | SRS-CON-008, SRS-LIB-005              | All | P1  | Library: `0` = Purple label; Develop: `0` = fit; pressing a star key twice clears rating                                                                                                                                                                   |
| TC-023 | `deepClone` with immer drafts            | UT      | SRS-CON-009                           | R1  | P1  | Clone inside an action on a draft → succeeds; `structuredClone` on draft throws (guard test)                                                                                                                                                               |
| TC-024 | Trust-boundary guards                    | PT      | SRS-CON-010, SRS-CTL-003              | All | P1  | Random JSON incl. `__proto__`, `1e400`, NaN, wrong types → state finite, prototypes untouched                                                                                                                                                              |
| TC-025 | Texture unit and Y-flip regression       | GT      | SRS-CON-011                           | R1  | P1  | Golden set with mask upload mid-pass renders non-black and correctly oriented                                                                                                                                                                              |
| TC-026 | Dormant mask fields                      | UT      | SRS-CON-012                           | R1  | P3  | Renderers read `refineExpand/Smooth`; removal requires touching both (inspection test)                                                                                                                                                                     |
| TC-027 | Async `createRenderer` call sites        | UT      | SRS-CON-013                           | R1  | P2  | Preview, thumbnail and export paths await creation (lint or unit with delayed factory)                                                                                                                                                                     |
| TC-028 | Unreachable folder opens read-only       | IT      | SRS-CON-014                           | R1  | P1  | Simulate revoked handle → project opens read-only; no OPFS fork; writes rejected                                                                                                                                                                           |
| TC-029 | Dotfile DB not imported                  | IT      | SRS-CON-015                           | R1  | P1  | Scan a folder containing `.rona-db.json` → not listed as a photo                                                                                                                                                                                           |
| TC-030 | Theme script parity                      | CT      | SRS-CON-016, SRS-DSN-002              | R2  | P1  | For stored values (`dark`, `light`, legacy `system`) pre-paint script and `normalizeTheme` agree; no flash                                                                                                                                                 |
| TC-031 | ORT asset aliasing                       | IT      | SRS-CON-017                           | R1  | P2  | Build/test resolve ORT wasm/mjs same-origin via aliases                                                                                                                                                                                                    |
| TC-032 | Missing model behaviour                  | E2E     | SRS-CON-018, SRS-FTR-051              | R4  | P1  | Remove `auto-enhance-cnn.onnx` → Auto works (heuristic) and UI states model unavailable; tamper hash → same                                                                                                                                                |

### 5.2 Baseline regression (`BL`)

| TC     | Title                                     | Level   | SRS        | Rel | Pri | Procedure → expected                                                                                                                                                                                         |
| ------ | ----------------------------------------- | ------- | ---------- | --- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| TC-033 | Projects and import                       | E2E, IT | SRS-BL-001 | All | P1  | Create folder and OPFS projects; import mixed JPEG/RAW; embedded preview first; thumbnails 3 sizes; pHash skips duplicate                                                                                    |
| TC-034 | Grid, filmstrip, sorting, selection       | E2E     | SRS-BL-002 | All | P1  | Sort modes incl. manual; click/Ctrl/Shift/Ctrl+A; thumbnails regenerate after an edit                                                                                                                        |
| TC-035 | Collections, smart rules, compare, delete | E2E     | SRS-BL-003 | All | P1  | Seeded smart collections evaluate; compare 2–4 and overlay; delete-from-disk needs confirmation and removes sidecars                                                                                         |
| TC-036 | Metadata                                  | E2E, UT | SRS-BL-004 | All | P1  | Ratings, labels, flags, EXIF display, editable fields, keywords/sets, search                                                                                                                                 |
| TC-037 | Develop panels and ranges                 | UT, GT  | SRS-BL-005 | All | P1  | Every slider clamps to range; golden set covers Light, Color, Grading, Effects, Detail, Optics, Geometry, Crop, Retouch, Masks (max 8)                                                                       |
| TC-038 | History and snapshots                     | UT, E2E | SRS-BL-006 | All | P1  | One entry per release; cap 200; undo/redo; snapshot restore; reset image/panel/mask                                                                                                                          |
| TC-039 | Presets and sync                          | UT, E2E | SRS-BL-007 | All | P1  | Built-in/user/partial presets; `.lrtemplate`/`.xmp` import best-effort; selective sync; Auto-Sync; Match Exposures; sidecar write                                                                            |
| TC-040 | AI features                               | E2E     | SRS-BL-008 | All | P1  | Select Subject/Background; Auto changes only Light + Vibrance/Saturation and is one undo step; denoise/super-res cancel and batch; horizon detection                                                         |
| TC-041 | Export                                    | E2E, UT | SRS-BL-009 | All | P1  | JPEG/PNG/TIFF 8/16-bit, colour spaces + ICC, EXIF every format, resize, sharpen, watermark, queue ETA/cancel; a second export waits for the first and an original is never replaced (`export-queue.test.ts`) |
| TC-042 | System features                           | E2E     | SRS-BL-010 | All | P1  | Installable PWA offline; FS Access persistence; shortcuts rebind; touch gestures; Light/Dark only                                                                                                            |
| TC-043 | Security controls still active            | SC      | SRS-BL-011 | All | P1  | Hostile input suite (doc 08 §11) passes; caches bounded; model output clamped                                                                                                                                |
| TC-044 | Limitations unchanged                     | IN      | SRS-BL-012 | All | P3  | Checklist compares §20 limitations with the shipped app; deviations must map to a feature                                                                                                                    |
| TC-045 | Test-before-move evidence                 | IN      | SRS-BL-013 | R1  | P1  | Each refactor PR links the pre-existing test covering the moved behaviour (PR template field)                                                                                                                |

### 5.3 UI kit and design (`UIK`, `DSN`)

| TC     | Title                               | Level  | SRS                      | Rel | Pri | Procedure → expected                                                                                                                                     |
| ------ | ----------------------------------- | ------ | ------------------------ | --- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-046 | shadcn/Base UI configuration        | IN     | SRS-UIK-001              | R2  | P1  | `components.json` style is `base-*`; components live in `shared/components/ui`; ADR records the pinned CLI version                                       |
| TC-047 | Ownership matrix complete           | IN     | SRS-UIK-002              | R2  | P1  | Script lists every former Radix primitive and wrapper; each has a source and rationale                                                                   |
| TC-048 | Domain controls contracts           | CT, PT | SRS-UIK-004              | R2  | P1  | Slider, colour wheel, histogram zones, handles satisfy §5.4 tests                                                                                        |
| TC-049 | Component states and a11y           | E2E    | SRS-UIK-005              | R2  | P2  | `e2e/flows/axe.spec.ts`: every screen axe-clean in both themes and both locales; component states follow the design system's Storybook                   |
| TC-050 | Token literals and mapping          | IN     | SRS-UIK-006              | R2  | P1  | No colour literals in `*.tsx/*.css` outside tokens; `@theme inline` maps every token                                                                     |
| TC-051 | Identity conformance                | MN     | SRS-DSN-001, SRS-DSN-009 | R2  | P2  | Walk all screens against doc 03: neutral chrome, single accent, focus token pair, brand assets, fixed help position                                      |
| TC-052 | Layout per breakpoint (visual)      | VR     | SRS-DSN-003              | R2  | P1  | Screenshots 3 widths × 2 themes × 2 locales × primary screens match approved baselines                                                                   |
| TC-053 | Reduced motion                      | E2E    | SRS-DSN-004, SRS-A11-016 | R2  | P1  | Switch Settings ▸ Appearance ▸ Reduce animations on; no running animation moves or scales, and view transitions are skipped (`e2e/flows/motion.spec.ts`) |
| TC-054 | Preference migration                | IT     | SRS-DSN-005, SRS-DAT-009 | R2  | P1  | Load v1.x localStorage fixtures (all keys, all accent ids, `system`) → preserved/mapped; unknown accent → `blue`                                         |
| TC-055 | Brand assets                        | IN     | SRS-DSN-006              | R2  | P2  | Icons regenerated by script; manifest and `theme-color` metas valid; maskable safe zone respected                                                        |
| TC-056 | Single font family                  | IN     | SRS-DSN-007              | R2  | P2  | Dependencies list only Inter; no Space Grotesk/JetBrains; tabular figures on readouts; no text < 12 px; CLS ≈ 0                                          |
| TC-057 | Edit panel information architecture | E2E    | SRS-DSN-008              | R2  | P1  | Every v1.3.0 tool reachable in ≤ 2 interactions; Light open by default; section states persist                                                           |

### 5.4 Interaction controls (`CTL`)

| TC     | Title                                  | Level   | SRS                      | Rel | Pri | Procedure → expected                                                                                         |
| ------ | -------------------------------------- | ------- | ------------------------ | --- | --- | ------------------------------------------------------------------------------------------------------------ |
| TC-058 | Slider live/commit events              | CT      | SRS-CTL-001              | R2  | P1  | Drag/type/keys → live events; exactly one commit on release/blur/Enter                                       |
| TC-059 | Committed equals last live value       | PT      | SRS-CTL-002              | R2  | P1  | 10,000 random interaction sequences (drag, keys, rapid release) → committed value = last live value          |
| TC-060 | Slider keyboard and numeric entry      | CT      | SRS-CTL-004              | R2  | P1  | Arrows, Shift ×10, PageUp/Down, Home/End; numeric field Enter commits, Esc reverts                           |
| TC-061 | Slider reset and cancel                | CT      | SRS-CTL-005, SRS-CTL-006 | R2  | P2  | Reset restores default with one history entry; Esc during drag restores prior value, no history entry        |
| TC-062 | Slider ARIA                            | CT, AX  | SRS-CTL-007              | R2  | P1  | Role, name, min/max/now, localised `aria-valuetext` with unit                                                |
| TC-063 | Slider target size and pointer capture | E2E     | SRS-CTL-008              | R2  | P1  | Hit area ≥ 24 px (44 px touch); drag continues outside control                                               |
| TC-064 | Scrub side effects and coalescing      | IT      | SRS-CTL-009, SRS-ENG-008 | R2  | P1  | Overlay hides while scrubbing; 100 updates in one frame → one render call                                    |
| TC-065 | Histogram control                      | CT      | SRS-CTL-010              | R3  | P1  | Zones keyboard-adjustable; text summary reports clipping/dominant range; sampling ≈ 120 ms from clean target |
| TC-066 | Crop by keyboard and numbers           | E2E     | SRS-CTL-011              | R3  | P1  | Focus handle, arrows nudge (Shift larger); numeric position/size/aspect/angle; announcements emitted         |
| TC-067 | Gradient and radial numeric control    | E2E     | SRS-CTL-012              | R3  | P1  | Numeric position/angle/feather; arrow nudge on handles                                                       |
| TC-068 | Clone/heal numeric control             | E2E     | SRS-CTL-013              | R3  | P2  | Numeric offsets and arrow nudge for the focused spot                                                         |
| TC-069 | Reorder without dragging               | E2E     | SRS-CTL-014              | R3  | P1  | Move up/down/top/bottom for collections and photos; new position announced                                   |
| TC-070 | Gesture alternatives                   | E2E     | SRS-CTL-015              | R3  | P1  | Buttons/menus for zoom, next/previous, sidebar, quick rating, import; touch emulation                        |
| TC-071 | Announcer service                      | CT      | SRS-CTL-016              | R3  | P1  | Polite debounced ≈ 250 ms; assertive for errors; strings localised                                           |
| TC-072 | Shortcut registry                      | CT, E2E | SRS-CTL-017, SRS-A11-007 | R3  | P1  | Rebind, conflict detection, persisted; single-key shortcuts can be turned off; inert while typing            |
| TC-073 | Focus management                       | E2E     | SRS-CTL-018              | R3  | P1  | Dialog traps/returns focus; roving focus in grid/filmstrip; focused item never obscured by sticky UI         |

### 5.5 Accessibility (`A11`)

| TC     | Title                                  | Level  | SRS                      | Rel | Pri | Procedure → expected                                                                                                 |
| ------ | -------------------------------------- | ------ | ------------------------ | --- | --- | -------------------------------------------------------------------------------------------------------------------- |
| TC-074 | axe on every screen and state          | AX     | SRS-A11-001, SRS-NFR-024 | R2  | P1  | Run axe on Welcome, Library, Develop, Compare and all dialogs/states (empty, error, read-only) → 0 critical/serious  |
| TC-075 | Manual WCAG 2.2 AA audit               | MN     | SRS-A11-001              | R3  | P1  | Checklist §10.3 on all screens; findings triaged; none open at S1/S2                                                 |
| TC-076 | Canvas and thumbnail text alternatives | AX, MN | SRS-A11-002              | R3  | P1  | Canvas name/description reflect state; thumbnails expose name, rating, flag, label                                   |
| TC-077 | Semantics and error association        | AX, CT | SRS-A11-003              | R3  | P1  | Grid semantics, headings, grouped controls, `aria-describedby` on invalid fields                                     |
| TC-078 | Contrast verification                  | IN     | SRS-A11-004              | R2  | P1  | Script recomputes token pairs in both themes and accents; text ≥ 4.5, components ≥ 3; fails CI on regression         |
| TC-079 | Zoom, reflow, text spacing             | E2E    | SRS-A11-005              | R3  | P2  | 200% zoom, 320 px reflow (non-canvas), WCAG text-spacing overrides → no loss of content/function                     |
| TC-080 | Keyboard operability and no trap       | E2E    | SRS-A11-006              | R3  | P1  | Complete UJ-05 using keyboard only; Esc always releases modal focus                                                  |
| TC-081 | Focus order and visibility             | E2E    | SRS-A11-008, SRS-A11-018 | R2  | P1  | Order per doc 02 §7; two-tone ring visible on surfaces and photos in both themes                                     |
| TC-082 | Focus not obscured                     | E2E    | SRS-A11-009              | R3  | P1  | With filmstrip, sheet and toast visible, tab through controls → focused element fully visible                        |
| TC-083 | Drag alternatives complete             | E2E    | SRS-A11-010              | R3  | P1  | For each row of doc 02 §6, perform the task without dragging                                                         |
| TC-084 | Target size                            | E2E    | SRS-A11-011              | R2  | P1  | Measure hit boxes of all interactive elements ≥ 24×24 CSS px (exceptions documented); mobile primary ≥ 44 px         |
| TC-085 | Consistent help                        | IN     | SRS-A11-012, SRS-DSN-009 | R3  | P2  | The Help button (desktop) is in the same top-bar position on all screens (DOM/geometry check)                        |
| TC-086 | Redundant entry                        | E2E    | SRS-A11-013              | R3  | P2  | Export/metadata/sync inputs pre-fill from earlier entries within the flow                                            |
| TC-087 | Language attributes                    | E2E    | SRS-A11-014, SRS-I18-004 | R2  | P1  | `<html lang>` follows locale after switching; user-content fragments not forced to UI language                       |
| TC-088 | Name, role, value and status messages  | AX, CT | SRS-A11-015              | R3  | P1  | Custom controls expose ARIA; import progress, export completion, errors and "saved" are announced without focus move |
| TC-089 | Assistive-technology matrix            | MN     | SRS-A11-017              | R3  | P1  | Scripted tasks with NVDA (Firefox, Chrome), VoiceOver (macOS, iOS), TalkBack; results logged per release             |

### 5.6 Library and virtualisation (`LIB`)

| TC     | Title                       | Level   | SRS                      | Rel | Pri | Procedure → expected                                                                                           |
| ------ | --------------------------- | ------- | ------------------------ | --- | --- | -------------------------------------------------------------------------------------------------------------- |
| TC-090 | Virtual grid maths          | PT      | SRS-LIB-001              | R1  | P1  | Random count/viewport/scroll/columns: no overlap, in-bounds indices, monotonic ranges, stable on resize        |
| TC-091 | 10k grid performance        | PF      | SRS-LIB-002, SRS-NFR-006 | R1  | P1  | Seed 10,008; DOM item nodes ≤ 60; scroll p95 frame time ≤ target on low-end profile                            |
| TC-092 | Scroll restoration          | E2E     | SRS-LIB-003              | R1  | P2  | Scroll, open photo, return → same position for unchanged sort/filter                                           |
| TC-093 | Grid semantics and keyboard | AX, E2E | SRS-LIB-004              | R3  | P1  | `aria-rowcount/colcount/rowindex` present with virtualisation; arrows/PageUp/PageDown/Home/End move and scroll |
| TC-094 | Filmstrip                   | E2E     | SRS-LIB-006              | R1  | P2  | Active item kept in view; labelled list; current item marked                                                   |
| TC-095 | Object-URL cache            | UT      | SRS-LIB-007, SRS-BL-011  | R1  | P2  | Scroll through 10k thumbnails → URLs revoked, cache size ≤ `MAX_URL_CACHE`                                     |

### 5.7 Render engine (`ENG`)

| TC     | Title                                | Level | SRS         | Rel | Pri | Procedure → expected                                                                                                                                                                        |
| ------ | ------------------------------------ | ----- | ----------- | --- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-096 | Pass order                           | UT    | SRS-ENG-001 | R1  | P1  | Pass list equals GEOMETRY→ADJUST→MASK×N→BLUR→FINISH; change requires updated goldens                                                                                                        |
| TC-097 | Golden suite creation on v1.3.0      | GT    | SRS-ENG-002 | R1  | P1  | Generate the cases of Appendix A on both backends on software GL; commit references                                                                                                         |
| TC-098 | Golden comparison                    | GT    | SRS-ENG-003 | R1  | P1  | v2 renders within the per-backend tolerance (max ≤ 2/255, mean ≤ 0.05/255, `tolerance.json`); WebGPU vs WebGL2 parity reported with a shrinking allow-list (SRS-ENG-003 amended 2026-09-19) |
| TC-099 | Preview/thumbnail/export equivalence | GT    | SRS-ENG-004 | R1  | P1  | Same settings + seed produce equal output across the three paths (grain identical)                                                                                                          |
| TC-100 | Backend selection and fallback       | UT    | SRS-ENG-005 | R1  | P1  | Auto prefers WebGPU; failures fall back to WebGL2 then Canvas 2D; explicit choice honoured                                                                                                  |
| TC-101 | Precision and pooling                | UT    | SRS-ENG-006 | R1  | P2  | `RGBA16F` when extension present else `RGBA8`; pool sizes 3+2; program/uniform caches hit                                                                                                   |
| TC-102 | Thumbnail signature invalidation     | UT    | SRS-ENG-007 | R1  | P1  | Changing settings, masks, isRaw or engine version changes the signature                                                                                                                     |
| TC-103 | Histogram sampling rate              | PF    | SRS-ENG-009 | R1  | P2  | Sampling ≤ 8 Hz; no frame > budget attributable to sampling on low-end profile                                                                                                              |
| TC-104 | Off-main-thread long tasks           | PF    | SRS-ENG-010 | R1  | P1  | During RAW decode, AI inference and export: no main-thread task > 50 ms attributable; cancel works                                                                                          |

### 5.8 Data, migration and compatibility (`DAT`)

| TC     | Title                            | Level       | SRS                      | Rel | Pri | Procedure → expected                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------ | -------------------------------- | ----------- | ------------------------ | --- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-105 | Compatibility corpus opens       | IT          | SRS-DAT-001              | R1  | P1  | For each corpus item, open with v2 → expected state snapshot (images, edits, history, collections, presets)                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| TC-106 | Schema version and migrations    | UT          | SRS-DAT-002              | R1  | P1  | Absent version = 1; chain applies in order; each migration pure and idempotent (run twice = same)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| TC-107 | Pre-migration backup             | IT          | SRS-DAT-003              | R1  | P1  | First v2 open writes `.rona-db.v1.bak`; retained until N successful opens; content equals original                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| TC-108 | Newer schema is read-only        | IT          | SRS-DAT-004              | R1  | P1  | DB with `schemaVersion` > supported → read-only with notice; no write occurs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| TC-109 | Additive schema and downgrade    | IT          | SRS-DAT-005              | R2  | P1  | v2-written DB loads through the frozen v1.3.0 hydrate with all v1 data intact                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| TC-110 | Atomic write, recovery, sharding | IT          | SRS-DAT-006              | R1  | P1  | Kill mid-write → recover from `.bak`; truncated/corrupt file handled; > 1,000 images shard 500/chunk with GC; shard checksums, journal replay, two tabs (`storage-zero-loss.test.ts`, `zero-loss.test.ts`), 200 seeded random orders (`edit-order.fuzz.test.ts`), browser races (`races.spec.ts`)                                                                                                                                                                                                                                                                                      |
| TC-111 | Identifier stability             | IN, UT      | SRS-DAT-007              | All | P1  | Snapshot of localStorage keys, IDB names, cache names and filenames unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| TC-112 | Sidecar byte compatibility       | UT          | SRS-DAT-008              | All | P1  | Unchanged settings emit identical `.xmp`/`.rona.json` bytes; unmodelled values echoed only if whitelisted `rdf:`                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| TC-169 | Open folder restores the DB      | IT          | SRS-DAT-011              | R1  | P1  | Fresh device (new storage/handle/mtimes) + folder with `.rona-db.json` (`rebuild-assets.test.ts`: missing thumbnails rebuilt, recorded generation reset, gone/unsupported skipped; `use-thumbnail.test.tsx`: no blank tile; `head-preview.test.ts`: a RAW's previews from its camera JPEG without LibRaw, else LibRaw) → all edits/history/presets/collections restored; file bytes unchanged; missing files flagged; truncated/empty DB → nothing opens or is written; `.bak` recovery; newer schema read-only                                                                        |
| TC-170 | Staged import                    | IT, PF      | SRS-ENG-011, SRS-ENG-012 | R1  | P1  | `activity-panel.test.tsx` (steps, progress, cancel, details), `import-support.test.ts` (the warm-up reports to the job, says why it waits); `import-pipeline.test.ts`: in-order insertion in batches 1/2/4/…, bounded concurrency, dedupe before insert, cancel keeps added and drops in-flight assets, honest progress; `import-batch.spec.ts` (`RONA_PERF_RAW_DIR`): first photo, total time, long tasks and no linear source written after the import (ADR-0033) at CPU ×1 and ×4; `linear-cache-limit.test.ts` (20 most recent kept, old project trimmed); `raw-on-demand.spec.ts` |
| TC-171 | Develop open timeline            | IT, PF      | SRS-ENG-013              | R1  | P1  | `preview-loader-open.test.ts` (linear-first, one decode per photo, abort, read-ahead from the cache only, ADR-0033), `decode-queue.test.ts` (foreground first, background stopped/dropped), `render-controller.test.ts` (render without a bitmap), `linear-async.test.ts` (async = sync pixels); `develop-open.spec.ts` (`RONA_PERF_RAW_DIR`): cold, warm-from-disk and switch-to-next at CPU ×1 and ×4                                                                                                                                                                                |
| TC-172 | Preview parity                   | UT, E2E     | SRS-ENG-014              | R1  | P1  | `preview-contract.test.ts` (linear source, abort, fallback), `render-signature.test.ts`, `delta-e.test.ts` (Sharma pairs); `src/features/develop/tests/e2e-test/preview-parity.spec.ts` (Develop vs preview, history step, Library thumbnail, RAW + JPEG, ΔE2000 within the JPEG floor) and `profile-preview.spec.ts` (desktop hover/focus, phone strip)                                                                                                                                                                                                                               |
| TC-173 | AI agent connection (MCP)        | UT, IT, E2E | SRS-FTR-070, SRS-FTR-071 | R5  | P2  | `mcp/tests/*.test.ts` (server, params, confirmation denied without elicitation, disk fallback, contract), `mcp-bridge-client.test.ts`, `mcp-tools.test.ts`, `mcp-section.test.tsx` (status, per-agent configs); `e2e/flows/mcp.spec.ts` (switch on, tab connects, status `mcp-status`)                                                                                                                                                                                                                                                                                                 |
| TC-174 | Photo formats                    | UT, IT, E2E | SRS-NFR-013              | R5  | P1  | `jxl-module.test.ts`, `jp2-module.test.ts`, `vc5-module.test.ts` (samples equal to the reference decoders, damaged input refused), `dng-expand.test.ts`, `raster-decode.test.ts`, `parsers.fuzz.test.ts`; `e2e/flows/photo-formats.spec.ts`: each format imports, opens, reacts to an edit and exports; damaged files reported; the embedded-JPEG notice                                                                                                                                                                                                                               |
| TC-113 | Upgrade rehearsal                | IT          | SRS-DAT-010              | R4  | P1  | Open each corpus item in v1.3.0 → v2 → v1.3.0 (frozen hydrate) → user-visible data equal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

### 5.9 Internationalisation (`I18`)

| TC     | Title                           | Level   | SRS                      | Rel | Pri | Procedure → expected                                                                                              |
| ------ | ------------------------------- | ------- | ------------------------ | --- | --- | ----------------------------------------------------------------------------------------------------------------- |
| TC-114 | No literals in UI               | IN      | SRS-I18-001              | R2  | P1  | `bun run check:i18n` fails on JSX text and a11y attributes not from the catalogue                                 |
| TC-115 | Locale chunks offline           | E2E     | SRS-I18-002              | R2  | P1  | Switch to `id` offline after first load → loads from cache; chunk sizes within budget                             |
| TC-116 | Initial locale and switching    | E2E     | SRS-I18-003              | R2  | P1  | Browser `id-ID` → Indonesian; `fr` → English; switch in Settings without reload; persists                         |
| TC-117 | Catalogue completeness          | IN      | SRS-I18-005              | R2  | P1  | Typecheck fails on a missing key; script reports unused keys; 100% coverage gate at R3                            |
| TC-118 | Pseudo-locale layout            | VR      | SRS-I18-006              | R2  | P1  | +40% strings: no clipped or overlapping essential text at 3 breakpoints; truncated text has full accessible value |
| TC-119 | Formatting with `Intl`          | UT      | SRS-I18-007              | R2  | P2  | Counts, dates, file sizes correct for `en` and `id`                                                               |
| TC-120 | Photographic notation invariant | UT      | SRS-I18-008              | R2  | P1  | `ƒ/2.8`, `1/250s`, `ISO 100`, `85mm`, EV identical in both locales                                                |
| TC-121 | Decimal separators              | UT, E2E | SRS-I18-009              | R2  | P1  | `0,5` and `0.5` accepted in every locale; display uses the active locale's separator                              |
| TC-122 | Coordinate entry                | UT      | SRS-I18-010              | R2  | P2  | `-6.2, 106.8`, with N/S/E/W, parse independent of locale; help text states the rule                               |
| TC-123 | Indonesian glossary and style   | MN      | SRS-I18-011, SRS-I18-012 | R3  | P2  | Owner reviews glossary and all strings against doc 03 §8; sign-off recorded                                       |

### 5.10 PWA (`PWA`)

| TC     | Title                        | Level | SRS         | Rel | Pri | Procedure → expected                                                                                                                                                                                                                        |
| ------ | ---------------------------- | ----- | ----------- | --- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-124 | Caching strategy             | IT    | SRS-PWA-001 | R2  | P1  | Shell, font, locale chunks precached; ONNX Runtime's `.mjs` and wasm CacheFirst in named caches; AI models kept by `core`, not the service worker                                                                                           |
| TC-125 | Update never mid-edit        | E2E   | SRS-PWA-002 | R2  | P1  | Deploy new SW while editing → notice appears; no reload; applies on next project open or explicit action                                                                                                                                    |
| TC-126 | Offline journey              | E2E   | SRS-PWA-003 | R2  | P1  | After first load, offline: import → edit → export succeeds; zero failed requests; AI still runs (`ai-offline.spec.ts`)                                                                                                                      |
| TC-127 | Cache cleanup                | IT    | SRS-PWA-004 | R2  | P2  | Old caches removed only after new SW active and no client uses them                                                                                                                                                                         |
| TC-160 | Update discovery and notice  | E2E   | SRS-PWA-005 | R2  | P1  | Serve build A, open a project, publish build B, `registration.update()` → _Update now_ toast (banner too); click → reload into B with "RONA updated" toast; repeat from a first visit (no controller at load) and on Welcome (auto-applies) |
| TC-161 | Manifest and install notices | IT    | SRS-PWA-006 | R2  | P2  | Built `manifest.webmanifest` has id/scope/lang/categories/launch_handler/icons/screenshots; screenshots absent from `sw.js` precache; first install shows "Ready to work offline"; offline/online events toast                              |

### 5.11 Features (`FTR`)

| TC     | Title                        | Level   | SRS                                   | Rel      | Pri | Procedure → expected                                                                                                                            |
| ------ | ---------------------------- | ------- | ------------------------------------- | -------- | --- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-128 | XMP read-back mapping        | UT      | SRS-FTR-001, SRS-FTR-002              | R4       | P1  | Sample camera-raw `.xmp` map to `EditSettings`; unknown keys ignored/preserved; values clamped/finite                                           |
| TC-129 | XMP precedence and option    | IT      | SRS-FTR-003, SRS-FTR-004              | R4       | P1  | RONA sidecar wins over XMP; checkbox off skips; one history entry "Imported from XMP"                                                           |
| TC-130 | XMP round trip               | PT      | SRS-FTR-005                           | R4       | P1  | RONA → XMP → RONA equal within tolerance for all mapped fields                                                                                  |
| TC-131 | Range masks                  | GT, UT  | SRS-FTR-010, SRS-FTR-011, SRS-FTR-012 | After R4 | P2  | Colour/luminance masks combine with all modes, count toward 8, hydrate safely, render in goldens on both backends                               |
| TC-132 | Lens profiles                | UT, IN  | SRS-FTR-020, SRS-FTR-021              | After R4 | P3  | EXIF match applies profile; no match shows notice; licence recorded before data is bundled                                                      |
| TC-133 | Tiled rendering              | GT, PF  | SRS-FTR-030, SRS-FTR-031              | After R4 | P2  | 24 MP forced through tiles equals untiled within tolerance; 100 MP export completes without OOM                                                 |
| TC-134 | Diagnostics                  | UT, E2E | SRS-FTR-040, SRS-FTR-041              | R4       | P1  | Bundle lists allowed fields only (no file names/paths/photos/metadata); shown before copy; no network request                                   |
| TC-135 | Model manifest and integrity | UT, IT  | SRS-FTR-050, SRS-FTR-051, SRS-FTR-052 | R4       | P1  | Manifest lists name/version/size/SHA-256/licence; mismatch → unavailable; attribution visible in About; runbook exists                          |
| TC-162 | RAW PV2 decode and render    | UT, GT  | SRS-FTR-060                           | R5       | P1  | LibRaw curve round-trips; linear build area-averages in linear light; PV2 goldens on a synthetic camera-space source match per backend          |
| TC-163 | RAW colour data fuzz         | UT      | SRS-FTR-061                           | R5       | P1  | Random/hostile `color_data`, cache bytes and sidecar values never throw and fall back to identity/daylight (`pv2-fuzz.test.ts`)                 |
| TC-164 | As-shot white balance        | UT      | SRS-FTR-062                           | R5       | P1  | 5500/0 shows the file's as-shot K/tint; Kelvin mapping inverts; XMP writes As Shot/Custom and reads back                                        |
| TC-165 | Camera profiles and tone     | UT, E2E | SRS-FTR-063, SRS-FTR-064, SRS-FTR-067 | R5       | P1  | Profile math and packing; tone sliders identity at 0; E2E import RAW → profile change (one undo step) → edit → export (`raw-pv2.spec.ts`)       |
| TC-166 | PV2 parity and thumbnails    | GT, E2E | SRS-FTR-065, SRS-FTR-066              | R5       | P1  | WebGL2 = WebGPU = CPU on `pv2-rona-color`; Library thumbnail of an opened RAW within ΔE 2 of Develop                                            |
| TC-167 | Batch sync thumbnail refresh | UT      | SRS-FTR-068                           | R5       | P1  | Cold RAW decoded then rendered, warm RAW rendered directly, failure reported per photo, progress reaches 100 % (`sync-refresh.test.ts`)         |
| TC-168 | Batch edit history and undo  | UT      | SRS-FTR-069                           | R5       | P1  | Sync adds one history entry per target, never the source; `undoLastBatch` restores the exact records and is one level (`catalog-slice.test.ts`) |

### 5.12 Non-functional (`NFR`)

| TC     | Title                           | Level   | SRS                      | Rel | Pri | Procedure → expected                                                                                                                                                                                                                                                               |
| ------ | ------------------------------- | ------- | ------------------------ | --- | --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-136 | Baseline non-regression         | PF      | SRS-NFR-001, SRS-NFR-007 | All | P1  | `bun run test:perf`, then `bun run check:perf` against `perf/thresholds.json` (LCP, CLS, 10k open, grid frame p95, DOM items, heap); `bun run check:size` for the initial JS                                                                                                       |
| TC-137 | Low-end budgets                 | PF      | SRS-NFR-002              | R1  | P1  | Run scenarios on low-end profile → LCP, INP p75, CLS, blocking time, heap, transfer within budget                                                                                                                                                                                  |
| TC-138 | Slider-drag scripting time      | PF      | SRS-NFR-003              | R2  | P1  | Drag Exposure 5 s under 4× CPU throttle → scripting per frame p95 ≤ budget                                                                                                                                                                                                         |
| TC-139 | Memory soak                     | PF      | SRS-NFR-004              | R3  | P1  | 10 min: open, edit, navigate 200 photos → heap slope ≈ 0; < 2 GB desktop / < 1 GB mobile emulation                                                                                                                                                                                 |
| TC-140 | Bundle budgets                  | PF      | SRS-NFR-005              | R1  | P1  | `bun run check:size` (`scripts/size-budget.json`): initial JS and named chunks                                                                                                                                                                                                     |
| TC-141 | Improvement over baseline       | PF      | SRS-NFR-006              | R3  | P1  | Compare grid scroll, slider-drag and open-project-to-interactive vs P0 baseline → improved as targeted                                                                                                                                                                             |
| TC-142 | React Compiler evaluation       | PF      | SRS-NFR-008              | R1  | P3  | With/without compiler: suite green and metric change recorded; decision logged in ADR-0014                                                                                                                                                                                         |
| TC-143 | Zero egress                     | SC, E2E | SRS-NFR-011              | R2  | P1  | Record all requests during import → edit → export → AI; anything not same-origin static fails                                                                                                                                                                                      |
| TC-144 | Trusted Types report-only       | SC, MN  | SRS-NFR-012              | R4  | P2  | Run with `require-trusted-types-for 'script'` report-only; violations triaged; LibRaw/ORT compatibility noted                                                                                                                                                                      |
| TC-145 | Parser fuzz and property tests  | PT, SC  | SRS-NFR-013              | R3  | P1  | TIFF cycles/bombs, XMP, LUT, preset JSON, sidecars, masks: bounded time/memory, fail closed                                                                                                                                                                                        |
| TC-146 | Audit and SBOM                  | SC      | SRS-NFR-014              | R4  | P1  | `bun audit` clean; lockfile committed; CycloneDX SBOM produced and attached to release                                                                                                                                                                                             |
| TC-147 | ASVS/Top 10 map review          | IN      | SRS-NFR-015              | R4  | P2  | Control map exists with not-applicable list; every applicable item has evidence or an owner                                                                                                                                                                                        |
| TC-148 | Model licence and attribution   | IN      | SRS-NFR-016              | R4  | P2  | Manifest and About list licences; CC-BY-4.0 attribution present                                                                                                                                                                                                                    |
| TC-149 | Crash and interruption recovery | IT      | SRS-NFR-020              | R1  | P1  | Simulate crash, permission loss, storage full → project recoverable to last committed state                                                                                                                                                                                        |
| TC-150 | First-edit journey time         | E2E     | SRS-NFR-021              | R3  | P2  | Scripted UJ-01 completes ≤ 60 s on desktop reference                                                                                                                                                                                                                               |
| TC-151 | Coverage floors                 | IN      | SRS-NFR-022              | R1  | P1  | `bun run check:coverage`: no area below its baseline (`scripts/coverage-baseline.json`); floors are goals                                                                                                                                                                          |
| TC-152 | Journey e2e suite               | E2E     | SRS-NFR-023              | R3  | P1  | UJ-01, 02, 04, 05, 07, 08, 10 on Chromium; smoke on Firefox and WebKit                                                                                                                                                                                                             |
| TC-153 | Visual baselines exist          | VR      | SRS-NFR-025              | R2  | P1  | Baselines present for breakpoint × theme × locale × primary screens                                                                                                                                                                                                                |
| TC-154 | Performance jobs                | IN      | SRS-NFR-026              | R2  | P1  | `bun run test:perf` on the low-end profile, run by hand (no CI service, no Lighthouse CI)                                                                                                                                                                                          |
| TC-155 | Cross-browser                   | E2E     | SRS-NFR-027              | R3  | P1  | Firefox and Safari(WebKit): open OPFS project, edit, export; in-process export fallback where required                                                                                                                                                                             |
| TC-156 | Export privacy default          | E2E, UT | SRS-NFR-017              | R4  | P1  | Exporting a GPS-tagged photo with defaults omits location and warns when included; camera info off strips camera/exposure/date, and location is independent of it                                                                                                                  |
| TC-157 | Input limits and ReDoS          | PT, SC  | SRS-NFR-018              | R3  | P1  | Oversized/pathological XMP, LUT, preset, DB and drag-drop trees are rejected within limits and time bounds                                                                                                                                                                         |
| TC-158 | Install and deploy hardening    | IN      | SRS-NFR-019              | R4  | P1  | Installs use frozen lockfile and blocked lifecycle scripts; deploy by hand from the protected branch, followed by `bun run verify:deploy`                                                                                                                                          |
| TC-159 | Tiled export parity             | GT      | SRS-FTR-031              | R4  | P0  | Every golden case plus six seam-stress cases in 64² and 257² tiles on WebGL2 and WebGPU vs the whole frame: ΔE2000 < 1.0 beyond 1 LSB, mean < 0.3, max channel diff ≤ 2 (`bun run test:golden`)                                                                                    |
| TC-160 | Export memory and speed         | PF      | SRS-FTR-030, SRS-FTR-032 | R4  | P0  | Five synthetic 48 MP photos on the phone profile: renderer RSS peak above idle, back to idle after the batch; export time 12/24/48 MP, both profiles, CPU 1× and 4× (`e2e/perf/export-memory.spec.ts` → perf/export.json)                                                          |
| TC-161 | Streaming encoders              | UT, GT  | SRS-FTR-033              | R4  | P0  | TIFF/PNG round-trip exactly (8/16-bit); JPEG structure, Exif (GPS omitted by default, copyright with and without camera info, location without camera info), chunked ICC, odd sizes (1×1, 17×9, 16001×3), abort deletes the partial file; JPEG size/fidelity vs the canvas encoder |
| TC-162 | Mobile batch export             | E2E, UT | SRS-FTR-034              | R4  | P0  | Phone viewport: batch of 3 with one forced decode failure, Share next walks the ready files (share stubbed), failure listed; queue sheet, checkpoint/resume, wake lock and worker-crash units; manual: Android mid/low, iPhone 24/48 MP, iPad                                      |

### 5.13 Journey scripts (E2E)

| Journey | Script summary                                                                                                | Covered by                     |
| ------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| UJ-01   | New project → import 3 photos → open → change Exposure → quick export → file exists, ≤ 60 s                   | TC-150, TC-033, TC-041         |
| UJ-02   | Import 200 mixed files → cull with keys → compare → sync edit to 10 → batch export two presets                | TC-034, TC-035, TC-039, TC-041 |
| UJ-04   | Install → go offline → touch edit → export → update notice not applied mid-edit                               | TC-126, TC-125, TC-070         |
| UJ-05   | Keyboard-only: browse grid → open → adjust Exposure by keys → crop numerically → export; verify announcements | TC-080, TC-066, TC-088         |
| UJ-07   | Open v1.3 corpus project → backup created → migrate → data equal → downgrade path                             | TC-105…109, TC-113             |
| UJ-08   | Revoke folder permission → read-only; corrupt DB → recover; storage full; missing model                       | TC-028, TC-110, TC-149, TC-032 |
| UJ-10   | Switch locale; enter `0,5`; verify labels, `lang`, announcements                                              | TC-116, TC-121, TC-087         |

## 6. Test design notes

### 6.1 Golden-image design

- **Generation:** once on v1.3.0 (P0), both backends, on a deterministic software GL (Chromium headless with software rendering); each case stores input image, `EditSettings`/masks JSON, and the reference PNG (16-bit where available).
- **Comparison:** per-channel max abs and mean abs difference plus a small allowance for isolated pixels; tolerances are set from **measured nondeterminism** in P0 (SRS-ENG-003), not guessed.
- **Updating:** references change only by an explicit `GOLDEN_UPDATE=1 bun run test:golden` run tied to an ADR (pass order, precision, shader change) and reviewed as image diffs in the PR.
- **Real GPU smoke:** monthly manual run on real hardware to catch driver differences (risk D-02).

### 6.2 Compatibility and migration design

The corpus is versioned in the repo (anonymised). Tests load each item through the _new_ code and compare a normalised snapshot. The **frozen v1.3.0 hydrate** is copied into `src/test/compat/frozen/` and is the oracle for downgrade compatibility (SRS-DAT-005). Migration tests are table-driven: `(input fixture, expected output fixture)`; each migration is also run twice to prove idempotence.

### 6.3 Performance design

Scenarios are scripted with Playwright and traced via CDP (`Tracing`, `Performance.getMetrics`). The cold load takes the **median** of 3 runs; frame times report p50 and p95. `bun run check:perf` compares the last run with the gates in `perf/thresholds.json`. Baselines are re-recorded only with an ADR. Numbers compare builds on one machine; they are not hardware figures (§10.6).

### 6.4 Accessibility design

Automated: axe on every screen/state, jsx-a11y lint, token contrast script, target-size measurement, focus-obscured geometry check. Manual: WCAG 2.2 AA checklist (§10.3) and AT scripts (§10.4). Every a11y defect found manually becomes an automated test where feasible.

### 6.5 Visual regression design

Screenshots per breakpoint × theme × locale for primary screens, with animations disabled and fonts loaded; baselines approved in PRs; diff threshold small (anti-aliasing tolerant). Component-level docs and screenshots live in the suite design system's Storybook.

### 6.6 Security test design

Detailed in doc 08 §11: zero-egress network assertion, CSP/header snapshot, hostile-input corpus, prototype-pollution and XSS payload tests, ReDoS timing tests, dependency guard, audit/SBOM, supply-chain configuration checks.

## 7. Cross-browser and device matrix

| Target                      | Automated                              | Manual / periodic                        |
| --------------------------- | -------------------------------------- | ---------------------------------------- |
| Chromium (Chrome/Edge 120+) | Full suite                             | —                                        |
| Firefox 121+                | Smoke: open OPFS project, edit, export | Monthly exploratory                      |
| Safari 17+ (WebKit)         | Smoke as above                         | Real iOS/iPadOS device each release      |
| Chrome Android 120+         | Emulation (touch, viewport)            | Real low-end Android each release (A-13) |
| GPU paths                   | WebGL2 and WebGPU on software GL       | Real-GPU golden smoke monthly            |

## 8. Schedule and effort (one developer)

Testing effort is embedded in the work packages (SDD §17). Indicative test-specific work: P0 — golden suite 4 d, corpus 2 d, baselines 3 d, CI guards 2 d; P1 — test backfill 5 d; P2 — stories, baselines, axe 8 d; P3 — audits, AT matrix, soak, cross-browser 11 d; P4 — fuzz, upgrade rehearsal, release checks 9 d.

## 9. Defect management

### 9.1 Severity

| Severity | Definition                                                                                       | Response                       |
| -------- | ------------------------------------------------------------------------------------------------ | ------------------------------ |
| S1       | Data loss or corruption, crash loop, security or privacy leak, RAW/export unusable               | Stop; fix before anything else |
| S2       | Major feature broken, accessibility blocker on the core flow, render regression beyond tolerance | Fix before release             |
| S3       | Minor functional or visual defect with a workaround                                              | Schedule                       |
| S4       | Cosmetic or documentation                                                                        | Backlog                        |

### 9.2 Workflow and policies

New → Triaged (severity, area, requirement ID) → Fixed with a **regression test** → Verified by `bun run ci` → Closed. Every S1/S2 fix adds a test at the lowest suitable level. Release requires **no open S1/S2**; S3 items need an explicit decision. Bug template: environment (from _Copy diagnostics_), steps, expected/actual, related `REQ/SRS`, attachments.

### 9.3 Flaky tests

A test that fails without a code change is quarantined within one day (tagged, still run, not blocking), fixed or deleted within seven days; flake rate is reported per release.

## 10. Manual checklists

### 10.1 Release smoke (≈ 30 min)

- [ ] Fresh profile: load app, install PWA, go offline, reload.
- [ ] Create folder project and OPFS project; import JPEG and RAW; thumbnails appear.
- [ ] Edit Exposure by mouse, keyboard and number; undo/redo; Auto then one undo restores everything.
- [ ] Crop, mask (brush + subject), retouch spot; before/after.
- [ ] Sync to 3 photos; export JPEG (sRGB) and TIFF 16-bit; open files externally.
- [ ] Switch theme and language; reload; settings persist.
- [ ] Open a v1.3 project (corpus); backup created; data intact.
- [ ] Update-ready notice appears without interrupting an edit.
- [ ] Post-deploy: `crossOriginIsolated`, headers, RAW decode.

### 10.2 Exploratory charters (time-boxed, 45 min each)

Rapid slider abuse; huge selection actions; low storage; permission revocation; GPU switching; locale switch mid-operation; drag-and-drop odd folder names; very long Indonesian labels; touch multi-gesture conflicts.

### 10.3 WCAG 2.2 AA audit checklist (manual)

Perceivable: text alternatives; captions n/a; adaptable structure and reading order; colour not sole cue; contrast (text, UI, focus); resize text 200%; reflow 320 px; text spacing; content on hover/focus (tooltips dismissible, hoverable, persistent); orientation; identify input purpose.
Operable: keyboard, no trap, character-key shortcuts, timing (none), pause/stop/hide, three-flash (none), skip link, page titled, focus order, link/control purpose, multiple ways (n/a), headings/labels, **focus visible**, **focus not obscured**, **dragging movements**, **pointer cancellation**, label in name, motion actuation (none), **target size**.
Understandable: language of page/parts; on focus/input no unexpected change; **consistent navigation and help**; error identification, labels, suggestion, prevention on Export and Import; **redundant entry**; accessible authentication n/a.
Robust: name, role, value; status messages.

### 10.4 Assistive-technology scripts

For each of NVDA (Firefox and Chrome), VoiceOver (Safari macOS and iOS), TalkBack: (1) open project, (2) navigate grid and open a photo, (3) change Exposure and hear the value, (4) crop numerically, (5) export and hear completion, (6) switch language and hear labels. Record pass/fail and defects per release.

### 10.5 R3 audit result (2026-09-23)

No NVDA/VoiceOver/TalkBack devices are available to this one-person project, so §10.4's scripted tasks were run instead through Chrome DevTools MCP against a live `bun run dev` session — automated Lighthouse accessibility scoring plus manual accessibility-tree inspection, keyboard-only navigation, and focus-trap checks, covering the same six tasks (open project, grid → photo, Exposure by keyboard, crop, export, language switch).

- **Lighthouse Accessibility: 100/100** on Welcome, Library, Settings and Develop (snapshot + navigation modes).
- Develop canvas exposes name **and** description ("lx7.rw2. 2000 × 1132 px. 1 edit applied. Showing the edited version.") and updates live as edits are made — confirms wcag-audit-r3 finding A-1 stays fixed.
- Settings dialog: Tab/Shift+Tab stays inside the dialog (focus trap holds); Escape closes every dialog tested (Import, Settings).
- Exposure slider: `ArrowUp` changes the value, updates the live announcer region, and adds a labelled History entry ("Exposure +0.01" with a timestamp).
- Export dialog: "Location (GPS)" switch present and off by default (Q-18), independent of "Camera info"; copyright is always written.
- **Bug found and fixed:** the "New project" inline form did not move focus into the name field when it opened (§10.4 task 1 expects it to). Fixed in [`features/welcome/pages/WelcomePage.tsx`](../src/features/welcome/pages/WelcomePage.tsx) with `autoFocus`; verified focus now lands on `#new-project-name`.
- No other defects found in this pass.

**Still open, needs a person with the real hardware/software** (not achievable via browser automation): actual NVDA/VoiceOver/TalkBack voice output, touch pointer-cancellation (2.5.2), tablet orientation (1.3.4), and a screen-magnifier check of hover/focus content (1.4.13). These stayed **Manual** in the SRS/Test-Plan sense; the rest of the R3 WCAG 2.2 AA checklist (§10.3) is covered by the CI-enforced automated suite (axe, contrast, zoom/reflow, keyboard, target size — see §5.5) plus this pass.

### 10.6 Real-device performance

Perf numbers come from SwiftShader (audit F-17). [Real-Device-Perf-Checklist.md](Real-Device-Perf-Checklist.md) is the
manual procedure for measuring on a phone or a laptop with a real GPU, and holds the results table; the diagnostics
bundle's `GPU:` line and the perf files' `meta.softwareGL` say which kind of number you are looking at.

## 11. Reporting and metrics

Output per run: pass/fail per gate, coverage and bundle sizes from `bun run ci`; flake count, perf against gates, axe totals, golden diffs (images) and i18n coverage from their own runs. Per release: requirement-to-test trace (auto-generated), manual audit results, open defects by severity, rollback rehearsal result. Metrics tracked: mean gate time (fast gate ≤ 10 min), flake rate, defect escape (S1/S2 found after release = 0 target).

## 12. Roles

Solo project: the developer acts as author, reviewer and tester; **`bun run ci` is the independent reviewer**. The product owner performs acceptance: design review (Q-17), Indonesian review (Q-16), and release approval.

## 13. Risks to testing

| Risk                                       | Mitigation                                                     |
| ------------------------------------------ | -------------------------------------------------------------- |
| Software-GL goldens diverge from real GPUs | Tolerance from measurement; monthly real-GPU smoke             |
| Slow suites break the solo workflow        | Fast/slow gate split; heavy suites run when their area changes |
| Flaky perf tests                           | Medians; relative comparison on one machine                    |
| Manual audits skipped under time pressure  | Audits are release gates; checklists are short and scripted    |
| Fixtures with unclear licence              | Synthetic/own images only; licence recorded                    |

## 14. Traceability check

A script (`scripts/check-trace.ts`) parses `SRS.md` for `SRS-*` IDs and this file for TC citations and **fails if any SRS ID has no test case**; it also fails on a TC that cites an unknown ID, or on a PRD `REQ-*` that the SRS does not cite. It runs as part of `bun run check`.

## Appendix A — Golden set

The first 30 cases are listed below; `e2e/golden/cases.ts` holds the current set, including tile-seam, PV2 and detail-scale cases.

| #   | Case                | #   | Case                           | #   | Case                                   |
| --- | ------------------- | --- | ------------------------------ | --- | -------------------------------------- |
| 1   | Neutral (identity)  | 11  | HSL mixer (8 ranges)           | 21  | Brush mask (feather/flow)              |
| 2   | Exposure −2 / +2    | 12  | Three-way grading + blending   | 22  | Linear gradient mask                   |
| 3   | Contrast ±          | 13  | B&W mode                       | 23  | Radial mask rotated                    |
| 4   | Highlights/Shadows  | 14  | LUT (`.cube`, intensity 60)    | 24  | AI subject mask (fixed bitmap)         |
| 5   | Whites/Blacks       | 15  | Vignette (roundness −100/+100) | 25  | Compound mask (add/subtract/intersect) |
| 6   | Temp/Tint           | 16  | Grain (seeded)                 | 26  | Clone/heal spot                        |
| 7   | Vibrance/Saturation | 17  | Clarity/Dehaze                 | 27  | Red-eye correction                     |
| 8   | Crop + straighten   | 18  | Sharpen + NR                   | 28  | Optics (distortion, CA, defringe)      |
| 9   | Flip H/V            | 19  | Keystone (V/H)                 | 29  | All-panel combination                  |
| 10  | 90° rotate          | 20  | Upright Guided result          | 30  | 16-bit float pipeline check            |

## Appendix B — PR self-review checklist

- [ ] Linked `REQ/SRS` IDs; docs/ADR updated in this PR.
- [ ] Test added or moved with the code; for refactors, the pre-existing test is linked.
- [ ] Fast gate green locally; no coverage decrease.
- [ ] No new dependency (or ADR + licence + size + alternatives checked).
- [ ] No colour literals, no hard-coded strings, no `any` without waiver.
- [ ] Keyboard, focus, labels, contrast checked for changed UI; both themes and locales viewed.
- [ ] Perf impact considered (hot path, bundle); budgets unchanged or justified.
- [ ] Security: untrusted input bounded; no new egress; no unsafe sinks.
- [ ] Migration/compat impact stated; additive schema only.

## Appendix C — Bug report template

```
Title:
Environment: (paste "Copy diagnostics" output)
Related requirement: REQ-… / SRS-…
Steps to reproduce:
Expected:
Actual:
Severity (S1–S4):
Attachments: (screenshot / trace / sample file if shareable)
```

## Appendix D — Revision history

| Version | Date       | Change                                                                                                                                                      |
| ------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1     | 2026-09-19 | First draft aligned to PRD 0.3, SRS 0.2 (plus new NFR-017…019), SDD 0.1                                                                                     |
| 1.1     | 2026-12-16 | Brought in line with the code: test layout and Playwright projects (§2.4), no CI service, actual tools and gates, coverage ratchet, headless engine checks. |
