# Engineering Principles

**Product:** RONA v2 · **Document status:** 1.0 · 2026-09-23 · Owner: RONA maintainer (single-developer project, PRD A-03)
**Related:** [README](README.md) · [SDD](SDD.md) · [Test Plan](Test-Plan-and-QA.md) · [UI/UX](UIUX-Spec-and-Design-System.md) · [Security](Security.md)

> A principle that is not enforced is a wish. Every principle below has (a) a **RONA-specific meaning**, (b) a **concrete rule**, and (c) an **enforcement** — a lint rule, a CI gate, a checklist item, or a review question. Because one developer maintains this project, enforcement is automated wherever possible.

---

## 1. How to use this document

- **While coding:** read the rule and the "Do / Don't" for the principle you are touching.
- **Before merging:** run the checklist in §13 (mirrors the self-review checklist in doc 06 Appendix B).
- **When handing over:** §11 lists what a new maintainer must find on day one.
- **When a rule must be broken:** add an inline waiver that cites an ADR; waivers are counted and reported.

## 2. Principle map and enforcement

| Principle                   | Core rule (one line)                                                       | Main enforcement                                                                                                             |
| --------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| DRY                         | One source of truth per fact, algorithm and constant                       | Review (one owner per utility), token/i18n catalogues, param metadata                                                        |
| YAGNI                       | Build only what a requirement asks for now                                 | Requirement-linked PRs, dependency ADRs, "no speculative options" review question                                            |
| KISS                        | Prefer the simplest correct design                                         | `rona/max-lines` (300 code lines, 120 for pages), `check:files` ratchet (400); one typed `paths` builder over a small router |
| SOLID                       | Small responsibilities, extensible by registration, depend on abstractions | Layer/feature boundaries, registries, ports/adapters, interface segregation reviews                                          |
| Clean code                  | Names explain, functions do one thing, comments say _why_                  | oxlint, Prettier, naming conventions, TSDoc on public APIs                                                                   |
| Reusable                    | Extract at the third use, not the first; keep reuse behind public APIs     | Rule of three, `shared/` promotion checklist, design-system Storybook for shared UI                                          |
| Semantic                    | Use elements, tokens, names and versions that mean what they say           | `jsx-a11y`, semantic tokens only, Conventional Commits, SemVer                                                               |
| Well documented             | Docs live with code and change with code                                   | Docs-as-code, ADRs, per-feature README, `check:adr`                                                                          |
| Easy to understand          | A newcomer follows a flow in one pass                                      | Structure map, naming rules, size limits, glossary                                                                           |
| Easy to use                 | Good defaults, forgiving UX, ergonomic APIs                                | UX principles (doc 03), API design rules, error-message rules                                                                |
| Easy to handover            | Anyone can build, run, test, release and debug from the repo alone         | Handover kit, runbooks, clean-machine drill                                                                                  |
| Accessibility (WCAG 2.2 AA) | Every feature is operable, perceivable, understandable, robust             | `jsx-a11y`, axe in e2e, contrast script, manual audit, definition of done                                                    |

## 3. DRY — Don't Repeat Yourself

**Meaning here.** The v1.3.0 code graph found duplicated `clamp01`, three `makeCanvas`, two `ensureRenderer`, two big-endian `u16` writers and repeated colour-label constants (PRD P-05). Duplication is where drift and bugs hide.

**Rules**

1. Every constant, formatter, range and algorithm has **one owner module**; others import it.
2. Parameter ranges and labels come from the **param metadata** (`LIGHT_PARAMS`, …); UI clamping, sliders, validation and hydration read from it.
3. Colours, spacing, radii and motion come from **tokens**; strings from **catalogues**; icons from one icon module.
4. Two copies of the same logic are allowed _once_, for at most one PR, with a TODO linked to an issue.
5. DRY is about **knowledge**, not text: two similar-looking functions with different reasons to change stay separate.

```ts
// Don't                                   // Do (inside core)
const c1 = Math.min(1, Math.max(0, v))
import { clamp01 } from "@/core/helpers"
const c2 = v < 0 ? 0 : v > 1 ? 1 : v
const c = clamp01(v)
```

**Enforcement.** Not a `jscpd` percentage gate — not adopted, no such tool or config exists in the repo; one exported implementation per utility is held by review (SRS-ARC-008); `check:tokens` for colour literals; `check:i18n` for string literals; `rona/core-door` keeps one path into the engine.

## 4. YAGNI — You Aren't Gonna Need It

**Meaning here.** v1.3.0 already applied it well: the `system` theme was removed, DNG export was declined, one preview size per project. Continue that discipline, especially with a solo team.

**Rules**

1. A change must cite a `REQ/SRS` ID. No ID, no code.
2. No option, flag, abstraction or dependency "for later". Add it when the second real use appears.
3. New runtime dependency = ADR: need, alternatives, size, maintenance, licence, security. Prefer the platform (`Intl`, `<dialog>`, `crypto.subtle`, `CompressionStream`).
4. Delete dead code in the same PR that makes it dead.
5. Deferred features (PRD §8.3) stay deferred; the architecture only keeps the _seam_ (e.g. mask-kind registry), not the feature.

**Enforcement.** requirement IDs in the self-review checklist (§13); dependency-guard script and ADR requirement; a `ts-prune`/`knip`-style unused-export report is proposed.

## 5. KISS — Keep It Simple

**Meaning here.** Routing uses wouter (a ~2 KB router) with one typed `paths` builder, because real URLs had to survive a refresh (ADR-0020); each page module registers its own `routes.ts`. The virtual grid is ~40 lines of pure maths. i18n is a typed catalogue because there are two locales.

**Rules**

1. Pick the simplest design that satisfies the requirement and passes the tests; write down why a complex option was rejected.
2. Limits: a file stays within 300 lines of code, a `pages/*Page.tsx` within 120 (blank and comment lines don't count; `rona/max-lines`, whose list of files still to split is empty, and the `check:files` ratchet at 400). As guidelines, not lint rules: cyclomatic complexity ≤ 10; function ≤ 50 lines; component ≤ 250 lines; ≤ 4 parameters (use an options object beyond that); nesting ≤ 3; no nested ternaries.
3. Prefer data over code (tables, registries) to long `switch` chains.
4. Prefer composition over inheritance; prefer functions over classes unless state and lifecycle are the point (e.g. `RenderController`).
5. No clever code: if it needs a comment to be understood, rename or restructure first.

**Enforcement.** oxlint `rona/max-lines` and `pnpm check:files` (no complexity, function-length, parameter or nesting rule is configured; those limits are review items); waivers must cite an ADR (SRS-ARC-009).

## 6. SOLID (applied to TypeScript and React)

| Letter                      | Meaning in RONA                                         | Example                                                                                                                                                                                                                         | Anti-pattern to avoid                              |
| --------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| **S** Single responsibility | A module has one reason to change                       | `ImageViewer` split into viewer, crop overlay, mask gizmos, retouch overlay, input hook                                                                                                                                         | 700-line component mixing input, drawing and state |
| **O** Open/closed           | Extend by registering, not by editing callers           | Mask-kind registry; migration registry; panel-section registry; shortcut registry                                                                                                                                               | `switch (mask.kind)` repeated in five files        |
| **L** Liskov substitution   | Implementations are interchangeable behind an interface | WebGL2, WebGPU and CPU backends all satisfy `Renderer` and pass the _same_ golden suite                                                                                                                                         | A backend that throws where another returns        |
| **I** Interface segregation | Consumers depend on the small part they need            | Thumbnails need `render` + `readPixels`; export needs the same plus `setSource` — expose narrow types                                                                                                                           | One 30-method "god" interface                      |
| **D** Dependency inversion  | High-level code depends on abstractions                 | Persistence depends on the `core/storage` facade; features depend on `app/stores`, `shared/events` and entry points; core depends on nothing above it and is reached through five doors, `core/{edit,render,export,project,ai}` | Feature reading `localStorage` or OPFS directly    |

**React-specific:** pages compose, components render, hooks orchestrate, `helpers/` compute, `services/` perform I/O, `stores/` hold state as `zustand/vanilla` stores that `bindStore` connects to React (one kind per file, ADR-0021; ADR-0058). Props are minimal and typed; state lives at the lowest level that needs it; effects are for synchronising with the outside world, not for deriving state.

**Enforcement.** Layer/feature boundaries (SRS-ARC-003), registry tests, ports with in-memory doubles, review question "what is the single reason this file changes?".

## 7. Clean Code

| Topic      | Rules                                                                                                                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Naming     | Names describe the concept (`commitAdjustment`, not `handleUp`); booleans read as questions (`isReadOnly`); units in names when needed (`timeoutMs`); no abbreviations except domain ones (EV, ISO, EXIF) |
| Functions  | Do one thing; pure when possible; return early; no boolean-flag parameters that switch behaviour (split the function)                                                                                     |
| Types      | Strict TS; no `any` (waiver with reason); prefer `unknown` at boundaries then validate; discriminated unions for states; `readonly` by default in engine data                                             |
| Errors     | Never swallow; convert to typed codes at boundaries; user-facing text only in the UI via i18n; no `catch {}` (OWASP A10:2025)                                                                             |
| Comments   | Explain **why** (constraints, browser quirks, math choices) — never _what_; TSDoc on every public export; delete commented-out code                                                                       |
| Formatting | Prettier; import order (React → libraries → aliases → relative → types); `cn()` for conditional classes                                                                                                   |
| Tests      | Test behaviour, not implementation; one reason to fail; deterministic; names read as sentences                                                                                                            |
| State      | Immutable updates (immer in store); no mutation of props; no derived state stored                                                                                                                         |

```ts
// Good: intent, units, early return, typed error
export function nextRetryDelayMs(attempt: number): number {
  if (attempt < 1) return 0
  return Math.min(30_000, 500 * 2 ** (attempt - 1))
}
```

**Enforcement.** oxlint (`typescript`, `react`, `jsx-a11y`, `jsdoc` plugins and the local `rona/*` rules; ESLint is removed) (`no-explicit-any`, `no-unused-vars`), Prettier check, lefthook, JSDoc lint (oxlint `jsdoc` + `rona/*`, fails the build: every non-component function in `src/` and `scripts/` documents itself with `@param`/`@returns`, types stay in TypeScript), review checklist.

## 8. Reusable

**Rules**

1. **Rule of three:** duplicate once; extract on the third use.
2. Reusable UI lives in `shared/components/ui`; it is generic (no module imports), token-driven, accessible, documented in the design-system Storybook (`design-system/`), and tested in both themes/locales.
3. Reusable logic is a **pure function** or a small hook with a typed contract; no hidden global state.
4. A component is reusable only if its props are few, its defaults are good, and its behaviour is documented.
5. Promotion path: feature-local → `shared/` only after a second feature needs it; `core` never depends on shared UI.
6. Prefer **composition** (slots, `render` prop, children) over configuration flags.

**Enforcement.** Boundaries (shared cannot import features); components match the design system and axe passes on every screen (SRS-UIK-005); reuse review question in the PR checklist.

## 9. Semantic

| Area                 | Rule                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTML                 | Use the right element: `<button>` for actions, `<a>` for navigation, `<label>`, headings in order, lists for lists, `<dialog>` where suitable; ARIA only to fill gaps  |
| Design tokens        | Name by **role** (`--fg-muted`, `--accent-soft`), not by value (`--grey-600`); components use roles                                                                    |
| Code names           | Domain language (`EditSettings`, `commit`, `snapshot`); consistent verbs; typed errors                                                                                 |
| Versions and commits | **SemVer** for releases; **Conventional Commits** (`feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `chore`); schema versions are integers with a migration per step |
| i18n keys            | `feature.area.name`; keys describe meaning, not English text                                                                                                           |
| Data                 | Units and ranges explicit (EV, Kelvin, px); no magic numbers — named constants                                                                                         |

**Enforcement.** `jsx-a11y`, axe, catalogue checks in `check:i18n`, token-role review.

## 10. Well documented

| Layer          | What exists                                                                                                         | Updated when                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Product/design | This documentation suite (PRD, journeys, UI/UX, SRS, SDD, Test Plan, Principles, Security)                          | Requirement or design changes    |
| Decisions      | **ADR log** (decision log outside the repo, one page each: context, decision, consequences, status)                 | Any structural/dependency change |
| Code           | TSDoc on public exports; comments for _why_; per-feature `README.md` (purpose, public API, dependencies, gotchas)   | With the code                    |
| UI             | Design-system Storybook docs per component (props, states, a11y notes); RONA has no Storybook of its own (ADR-0054) | With the component               |
| Operations     | Runbooks: release, rollback, model update, header verification, incident response                                   | With the process                 |
| Changes        | `CHANGELOG.md` (Keep a Changelog); requirement IDs from the self-review checklist                                   | Each release/PR                  |

**Rules.** Docs-as-code (Markdown in the repo, reviewed like code); a PR that changes behaviour updates the doc **in the same PR**; each document has an owner; out-of-date docs are defects; the v1.3.0 "gotchas" list is preserved as **SRS-CON**.

**Enforcement.** `pnpm check:adr` (TC-015, run by hand), JSDoc lint, review checklist, release checklist.

## 11. Easy to understand and easy to hand over

### 11.1 Easy to understand

- **One structure, one vocabulary.** `app / features / core / shared` (ADR-0053); `core` is a headless engine with no React or UI code (ADR-0058); glossary in the README; the same word means the same thing everywhere.
- **Predictable layout.** A feature holds kind folders (`components/`, `hooks/`, `helpers/`, `services/`, `stores/`, `constants/`, `types/`, `locales/`, `pages/`, `tests/`) behind one `index.ts` or `routes.ts` (ADR-0053); tests sit in the unit's `tests/` folder, one per module in `core`.
- **Small units.** Size and complexity limits (§5); flows read top-down.
- **Explicit boundaries.** A reader can tell where a module may and may not reach (§2 of the SDD).
- **Self-explaining errors and logs.** Typed codes with meaning.

### 11.2 Handover kit (Definition of "handover-ready")

| Item                          | Content                                                                                                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`                   | What RONA is, quick start, scripts, structure map, links                                                                                                                           |
| `CONTRIBUTING.md`             | Recipes: add a feature slice, a UI component (with its locale keys) or a store slice, update a model; testing and gotchas                                                          |
| `docs/`                       | The eight documents + ADR log + runbooks                                                                                                                                           |
| SRS-CON (in `SRS.md`)         | The deliberately unusual behaviours and _why_ — e.g. document-scoped CSP, `MODEL_VERSIONS`                                                                                         |
| Release and rollback runbooks | Step-by-step, including post-deploy checks                                                                                                                                         |
| Access checklist              | Hosting, domain, CI, package registry, secrets, 2FA — with recovery instructions (no secrets in the repo)                                                                          |
| Onboarding path               | **Day 1:** run, read structure, run tests. **Day 2:** trace one journey through the code. **Day 3:** ship a small fix through `pnpm run ci`. **Week 1:** add a small feature slice |
| **Handover drill**            | A person who did not write the code follows only the repo to build, test, change a token, add a key, release to preview (P4, WP-4.4)                                               |

## 12. Accessibility — WCAG 2.2 AA as an engineering principle

**Meaning here.** Accessibility is a **quality attribute of every component and feature**, not a late audit. The four POUR principles map to concrete engineering rules:

| POUR           | Engineering rule                                                                                                                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Perceivable    | Text alternatives; contrast ≥ 4.5:1 (text) and 3:1 (UI/graphics) in both themes; never colour alone; content reflows and resizes; captions/announcements for status                                      |
| Operable       | Everything by keyboard; no traps; visible two-tone focus; focus never obscured; targets ≥ 24 px (44 on touch); **every drag has an alternative**; single-key shortcuts can be turned off; no time limits |
| Understandable | Language set (`en`/`id`); consistent navigation and help position; predictable behaviour on focus/input; clear labels, errors and recovery; no redundant entry                                           |
| Robust         | Native elements first; correct name/role/value; status messages via live regions; works with NVDA, VoiceOver, TalkBack                                                                                   |

**Definition of done for any UI change** (doc 03 §4.4): tokens only; states designed; keyboard pattern implemented; accessible name/role/value; localised strings; target size; drag alternative; story + axe + screenshot; both themes and locales checked.

**Do / Don't**

```tsx
// Don't: div with click handler, colour-only state, no name
<div onClick={toggle} style={{ color: on ? 'green' : 'red' }} />

// Do: native control, name, state exposed, text + icon, tokens
<button type="button" aria-pressed={on} onClick={toggle} className="text-foreground">
  <StatusIcon on={on} aria-hidden /> {t(on ? 'common.on' : 'common.off')}
</button>
```

**Enforcement.** oxlint `jsx-a11y`; axe on every screen/state (SRS-NFR-024); token-contrast script (SRS-A11-004); target-size and focus-obscured geometry tests; manual audit checklist and AT matrix (doc 06 §10); accessibility defects are S2 when they block the core flow.

## 13. Review checklist (self-review before merge)

1. **Requirement:** which `REQ/SRS` does this satisfy? Is the doc/ADR updated?
2. **DRY/YAGNI:** any duplicate logic or speculative code? New dependency justified by ADR?
3. **KISS/SOLID:** limits respected? One reason to change? Boundaries respected?
4. **Clean/semantic:** names, types, errors, comments (_why_), native elements, token roles?
5. **Reusable:** is anything new generic enough for `shared`, or correctly kept local?
6. **A11y:** keyboard, focus, name/role/value, contrast, target size, drag alternative, reduced motion?
7. **i18n:** no literals; both locales; long strings; `Intl` formatting?
8. **Performance:** hot path untouched or measured; bundle budget; no layout shift?
9. **Security/privacy:** untrusted input bounded; no egress; no unsafe sink; no secret?
10. **Tests:** behaviour covered at the lowest suitable level; golden/compat impact considered?
11. **Handover:** would a newcomer understand this from the code and docs?

## 14. Anti-patterns to avoid (from the v1.3.0 findings)

| Anti-pattern                                      | Why it hurts                           | Instead                                         |
| ------------------------------------------------- | -------------------------------------- | ----------------------------------------------- |
| God components (`ImageViewer`, `AdjustmentPanel`) | Untestable, slow to change             | Decompose per tool/section; hooks for behaviour |
| State module that also persists                   | Circular knowledge; hard to test       | Persistence subscribes to the store             |
| Duplicated helpers                                | Drift                                  | One owner; lint/scan                            |
| Renderer lifecycle in two places                  | Leaks, inconsistent disposal           | One `RendererLease`                             |
| Dev-only code in `src/` of production             | Bundle bloat, risk                     | Exclude via build flag/dynamic import           |
| Silent failures (missing model)                   | Users think the feature "does nothing" | Typed error + visible message + fallback        |
| Colour, strings, sizes inline                     | Redesign and i18n become rewrites      | Tokens and catalogues                           |
| Drag-only interactions                            | Inaccessible                           | Keyboard/numeric/menu alternative               |

## 15. Revision history

| Version | Date       | Change                                                                                                                        |
| ------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 0.1     | 2026-09-19 | First draft aligned to SDD 0.1 and Test Plan 0.1                                                                              |
| 1.1     | 2026-12-16 | Brought in line with the code: headless engine and its doors, stores, test folders, and the enforcement that actually exists. |
