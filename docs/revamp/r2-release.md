# R2 release report — new identity, UI kit, i18n (P2 exit)

Date: 2026-09-20 · Branch `refactor/revamp-p1` · Scope: WP-2.1 … WP-2.10 ([p2-progress.md](p2-progress.md)). Design approved by the owner (Q-17, 2026-09-20).
R2 changes what the app looks like and says, not what it does. The evidence is the same golden suite as R1 (54 renders, unchanged), the compatibility corpus, 44 flows, 24 screenshot baselines (60 images), story and page-level axe, and the offline journey.

## 1. Exit gate (SRS R2 test cases)

| Area                 | Test cases                 | Status                    | Evidence                                                                                                                                                                                                                                                            |
| -------------------- | -------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and tokens  | TC-030, 050, 051, 055, 056 | Met                       | Tokens, one font (Inter), brand assets, theme script parity (2.1); `check:tokens`, `check:contrast` (58 pairs, both themes, four accents).                                                                                                                          |
| UI kit               | TC-046, 047, 048           | Met                       | Radix and TanStack removed (`check:deps`); Base UI 1.8.0 owns every primitive in the ownership matrix; domain controls with contracts (2.2–2.5).                                                                                                                    |
| Stories              | TC-049                     | Partial (cut line 1)      | 11 `shared/ui` components + 2 domain controls, all states, both themes and languages, story-level axe. Overlays, Tabs, Accordion, Tooltip, AdjustmentSlider, ColorWheel, Histogram have no story yet (ADR-0015 update).                                             |
| Layout and screens   | TC-052, 057                | Met, with gaps            | 60 baselines: Welcome, Settings, Library, Export, Develop × 3 widths × 2 themes × 2 languages. No baselines for Compare, Import or the read-only/failed-save banners. Compare is not on phone by decision (peek instead).                                           |
| Motion               | TC-053                     | Partial                   | `prefers-reduced-motion` handled in `tokens.css`/`globals.css`; no automated assertion yet.                                                                                                                                                                         |
| Preference migration | TC-054                     | Met                       | Versioned registry (`store/migrations.ts`, v0 → v2), v1.x fixtures with `system` and `amber`, unknown values, newer-than-known stores, corrupt payloads.                                                                                                            |
| Sliders              | TC-058 … 064               | Met                       | WP-2.4 (custom slider, live/commit, keyboard and numeric entry, ARIA, target size).                                                                                                                                                                                 |
| Accessibility        | TC-074, 078, 084, 087      | Met on the tested states  | axe (WCAG 2.0–2.2 A/AA) on Welcome, Help, Settings ×4, Library, Import, Export, Develop, Compare, both themes; phone width too. Not yet run in Indonesian or on read-only/failed-save states. `<html lang>` follows the locale.                                     |
| Focus                | TC-081                     | Open                      | Focus-obscured geometry check is not automated.                                                                                                                                                                                                                     |
| i18n                 | TC-114 … 122               | Met                       | 672 keys en/id (typed parity), 0 literals in JSX, ICU plurals, `Intl` formatting, decimal `,`/`.`, photographic notation locale-free (test), pseudo-locale at three widths. Known gap: `label: "…"` object literals are not scanned.                                |
| PWA                  | TC-124, 125, 126, 127      | Met (125 and 127 in part) | Build guard on the service worker (`check:dist`); update controller (never mid-edit: unit-tested, banner + Reload); offline journey on the production build with zero failed requests. A real "deploy new SW mid-edit" e2e and a cache-cleanup e2e are not written. |
| Performance          | TC-138, 143, 154           | Met, 154 open             | Perf gates green (desktop, low-end); initial JS 219.3 of 252 KB; egress unchanged. CI performance jobs cannot be judged until CI runs on GitHub.                                                                                                                    |
| Visual regression    | TC-153                     | Met (macOS)               | Baselines are `*-darwin.png`; a Linux set is recorded when CI first runs.                                                                                                                                                                                           |

## 2. Decisions taken in P2

- Design frozen by the owner (Q-17); Indonesian uses "kamu" (glossary owner review still pending before R3, A-16/Q-16).
- English catalogue is a lazy chunk like Indonesian; `useT()` identity changes with the locale so the React Compiler re-renders (2.8a).
- Catalogues exempt from the 400-line guideline (ADR-0016 amendment); Storybook narrowed (ADR-0015 update).
- `"sideEffects"` declared in `package.json`: initial JS 252.0 → 219.0 KB; `develop` and `use-edge-swipe` budgets re-set (2.9a).
- Phone: no Compare; holding a finger on the photo peeks the original (owner, 2026-09-20).
- Update policy: a waiting service worker applies only with no project open or on "Reload"; `registerType: "prompt"`.

## 3. Carried into P3 / open

| Item                                                                                                                    | Where                 |
| ----------------------------------------------------------------------------------------------------------------------- | --------------------- |
| The CI workflow has never run on GitHub; Linux screenshot and golden baselines; make golden/flows/axe/pwa jobs required | First push            |
| Canary channel: workflow and runbook written ([canary.md](canary.md)), secret not configured, never run                 | Owner action          |
| Indonesian glossary and string review (A-16, Q-16), sign-off before R3                                                  | Owner                 |
| Real-GPU baseline (F-17) and WebGL2/WebGPU divergence (F-8/F-9)                                                         | With a device         |
| Q-18 export GPS default                                                                                                 | Before R4             |
| Scanner for `label: "…"` in object literals; stories for overlays/Tabs/Accordion/Tooltip and the heavy domain controls  | WP-3.x                |
| axe in Indonesian and on read-only/failed-save states; baselines for Compare, Import and banners; focus-obscured check  | WP-3.1                |
| Real deploy-mid-edit and cache-cleanup e2e for the update controller                                                    | With the first canary |
| "Copy diagnostics" (REQ-FTR-008)                                                                                        | P3                    |

## 4. Verdict

R2 is **releasable to a canary**: the new identity, the component kit and both languages are in place, and every gate that can run locally is green. It is **not yet promotable to production**: the canary has not run, CI has not run on GitHub, and the Indonesian review is pending. Those three are owner actions, not code.
