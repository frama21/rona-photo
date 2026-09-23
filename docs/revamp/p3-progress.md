# P3 progress log — accessibility, performance, Indonesian completion

Branch `refactor/revamp-p1`. One entry per batch; work packages refer to [SDD §17](../SDD.md). P2 exit: [r2-release.md](r2-release.md).

## WP-3.1 plan (accessible spatial tools) — audit of what exists

| SRS               | State at the start of P3                                                                                         | Batch |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | ----- |
| CTL-016 announcer | Two live regions exist; no debounce                                                                              | 3.1a  |
| CTL-017 shortcuts | Rebinding and persistence exist; no conflict detection, no way to turn single keys off, keys fire inside dialogs | 3.1a  |
| CTL-011 crop      | Drag-only handles; only an angle slider in the panel                                                             | 3.1b  |
| CTL-012 / 013     | Gradient and spot gizmos are drag-only                                                                           | 3.1c  |
| CTL-014 / 015     | Reorder helper exists (`reorder.ts`); "Move up/down/top/bottom" and the gesture alternatives to be audited       | 3.1d  |
| CTL-018, A11-009  | Dialog trap comes from Base UI; roving focus in the grid; focus-not-obscured is not checked                      | 3.1e  |

## Batch 3.1a — announcer debounce, shortcut conflicts, single-key switch (WP-3.1, part 1)

- **Announcer (SRS-CTL-016, TC-071).** Repeated polite updates are spoken at most every 250 ms, latest wins (a slider drag or an arrow-key nudge no longer floods a screen reader); errors on the assertive region are never delayed. Test with fake timers.
- **Conflict detection (SRS-CTL-017).** `findShortcutConflict` refuses a binding that another action already uses in an overlapping context (a global key conflicts with every view; `0` may still fit in Develop and label in Library). The rebind dialog shows the reason inline and announces it assertively; the message is localised.
- **Single-key shortcuts can be turned off (SRS-A11-007, WCAG 2.1.4).** Settings ▸ Shortcuts ▸ "Single-key shortcuts" (persisted, default on). Only printable-character shortcuts stop (letters, digits, Shift+letter); chords and arrows stay.
- **Inert while an overlay has focus.** The global handler ignores keys whose target is inside a dialog, alert dialog or menu — pressing `P` in the Export dialog no longer flags the photo behind it.
- **Tests.** 4 conflict/classification unit tests, 3 dispatcher tests (default, off, dialog), 1 announcer test, 1 flow (switch off in Settings, chords still work, switch on, a taken key is refused). 500 unit, 45 flows, CI green; 675 keys.

## Batch 3.1b — crop by keyboard and by numbers (WP-3.1, part 2)

- **Focusable handles (SRS-CTL-011, WCAG 2.5.7).** The eight crop handles are real buttons ("Resize crop, top-left corner"…), reachable with Tab, 24 px hit area. An arrow key moves the focused edge or corner that way (→ on the right edge grows the crop, ← shrinks it; Shift = 10 px), through the same `applyDrag` as the mouse, so aspect lock, clamps and minimum size are identical. One history entry per key press or hold.
- **Numeric fields.** Crop panel: X, Y, Width, Height in source pixels (after any quarter-turn), next to the existing aspect select and angle field. Position clamps into the frame; size resizes from the top-left and, with an aspect lock, the other dimension follows and nothing exceeds the image. Commit on Enter/blur adds one history entry.
- **Announcements.** Every nudge and numeric commit announces "Crop 3000 × 2000 px, at 600, 400" (localised, debounced by the 3.1a announcer).
- **Code.** Pure `viewer/lib/crop-keys.ts` (nudge, pixel conversion, numeric set) with 6 tests; `develop/lib/use-crop-source.ts` replaces the panel's private aspect hook.
- **axe with the crop tool active (desktop).** Handles on the frame's edge are clipped by the viewer, so axe cannot measure them; they are excluded from the target-size rule, the numeric fields being the equivalent control (WCAG 2.5.8 "equivalent" exception).
- **Tests.** 506 unit, 46 flows (new: focus a handle, Shift+← twice shrinks the width, announcement, numeric width and X), CI green; 689 keys.

## Batch 3.1c — gradient masks and spots by keyboard and numbers (WP-3.1, part 3)

- **Gradient handles (SRS-CTL-012, TC-067).** `MaskKeyHandles`: a focusable button on every gizmo handle — linear start and end points; radial centre and the two radius handles (laid on the rotated ellipse) — with pointer events passing through to the gizmo. Arrows nudge 1 display px, Shift 10 px; points and the centre move that way, a radius grows with →/↓ and shrinks with ←/↑ and never falls below 0.5 %. One history entry per key press or hold; each nudge is announced with the new value.
- **Gradient numbers.** The mask card gets X, Y, and either Direction and Feather (linear: start point %, direction °, length % of the image height — moving X/Y carries the whole gradient) or Radius X/Y (radial: centre % and radii %). Pure `engine/domain/masks/model/gradient-fields.ts` (11 tests) handles the aspect, so a gradient turned to 0° is horizontal on screen whatever the photo's shape. Every mask slider (density, adjustments, radial feather and angle) now has a numeric field beside it, not just a read-out.
- **Spots (SRS-CTL-013, TC-068).** `RetouchKeyHandles`: a button on each destination ring and (heal/clone) source ring, arrows nudge the focused ring. The Retouch panel lists each spot as a disclosure with numeric X, Y and, for heal/clone, the source as an offset (ΔX, ΔY) from the destination. Pure `viewer/lib/retouch-keys.ts` with 3 tests.
- **Tests.** 519 unit (handles component tests included), 48 flows (new: gradients by keys and numbers; spots by keys and numbers), goldens, visual and axe unchanged/green; coverage `ui` 10.5 → 11.7 %; 713 keys.

## Batch 3.1d — reorder without dragging, gesture alternatives (WP-3.1, part 4)

- **Reorder without dragging (SRS-CTL-014, TC-069).** Collections and smart collections: Alt+↑ / Alt+↓ on the focused row (add Shift for the top or bottom) and a context menu with **Move up / Move down / Move to top / Move to bottom**. Photos inside a manually ordered collection: the same keys on a focused photo and an "Order in collection" submenu in the photo menu. Every move announces "Alpha moved to position 2 of 3" (localised). Pure `moveIds` / `moveDirectionForKey` (`sidebar/lib/reorder.ts`) and `move-actions.ts`; drag-and-drop stays as the fast path.
- **Gesture alternatives (SRS-CTL-015, TC-070).** Audit result: zoom buttons, the sidebar toggle and the Import menu entry already existed. Added the two missing ones as visible controls at the bottom-left of the Develop viewer — **Previous photo / Next photo** (instead of swiping) and **Rate, label and flag** (the long-press quick-rating menu, now opened from a button; focus moves into it, Escape closes). The "Fit" readout is localised.
- **Tests.** 525 unit (move logic for collections, smart collections and photos; alt-key mapping), 50 flows (new: collections reorder by keys and by menu with the announcement; the alternatives to touch gestures), goldens and visual unchanged; 723 keys.
- **Not automated:** reordering photos inside a collection has unit tests but no e2e (it needs a seeded, manually sorted collection).

## Batch 3.1e — focus management (WP-3.1, part 5 — closes WP-3.1)

- **Focus geometry check (SRS-A11-009, TC-073/081).** New flow `focus.spec.ts` presses Tab through Welcome, Library and Develop at desktop and phone width (60–70 stops each) and fails if the focused element is entirely covered or off-screen (five sample points, `elementFromPoint`; `pointer-events: none` controls such as the histogram zones are tested as if they took hits).
- **Bugs it found and fixed.**
  - **A toast could hide the focused control.** "Imported 1 photo" sat exactly over the keyword field at the bottom of the right panel. Toasts are transient and already announced, so one that would cover the element that just took focus is now dismissed (`Toaster`, `focusin`).
  - **A lazy-loaded dialog did not take focus.** Settings (mounted already open) left focus on its trigger, so the first Tab went to the page behind the modal and Escape lost the opener. `DialogContent` now moves focus inside when the popup attaches and, because Settings and Shortcuts are opened from the store (no trigger), remembers the last element focused outside a dialog and gives focus back to it on close.
- **Trap check.** The flow tabs forward and backward 40 times past both ends of the Settings dialog: focus wraps through the primitive's guard and never leaves; Escape returns focus to the Settings button.
- **Not in this batch.** Roving focus for the photo grid and the filmstrip (SRS-CTL-018) is WP-3.2; the toolbars already use it.
- **WP-3.1 summary.** Announcer with debounce; shortcut conflicts, single-key switch and inert overlays; crop, gradients and spots by keyboard and numbers; reorder without dragging; visible alternatives to touch gestures; focus not obscured. 54 flows, 525 unit tests.
- **Tests.** 54 flows (new: three focus flows + phone), goldens, visual, stories and axe green.

## Batch 3.2 — grid semantics and roving focus in virtualised lists (WP-3.2)

- **Grid semantics (SRS-LIB-004, TC-073).** The photo grid is now `role="grid"` (it was a `listbox` whose every photo was a tab stop — 10,000 tab stops at 10k photos): `aria-rowcount`, `aria-colcount`, rows with `aria-rowindex`, cells (`gridcell`) with `aria-colindex`, `aria-selected` and the photo's full description. Only the visible rows are in the DOM, so the counts describe the whole grid, not the window.
- **Keyboard.** One cell is in the tab order (roving tabindex; it follows focus and starts on the active photo). ←/→ move by cell, ↑/↓ by row keeping the column and stopping at the ends (no holes in a short last row), PageUp/PageDown by a viewport of rows, Home/End to the first and last photo, Shift+arrows extend the selection, Space toggles it, Enter opens. Focus moves onto a cell that is not in the DOM yet by scrolling its row into view first; the row holding the tab stop is always kept mounted so Tab can always enter the grid. The global ←/→ "previous/next photo" no longer fires on top of it. Pure `gridNavigate` (`shared/lib/virtual-grid.ts`, 4 tests).
- **Filmstrip.** Same model on the `listbox`: one tab stop (the active photo, kept mounted), ←/→ move to and open the neighbour, Home/End the ends; focus follows to a cell rendered on demand.
- **Tests.** 56 flows (new: grid counts and indexes, exactly one tab stop among ≥ 100 cells, arrows/Page/Home/End/Space through 500 photos, Tab leaves and Shift+Tab returns; filmstrip keys); about 60 existing e2e references moved from `option`/`listbox` to `gridcell`/`grid` for the photo grid. 529 unit, goldens, visual, offline and both perf gates green (grid DOM unchanged in size: ≤ 150 cells at 3,000 photos).

## Batch 3.3 — low-end performance and the soak test (WP-3.3)

- **Welcome LCP on the low-end profile (4× CPU, Slow-4G): 2,698 → 2,301 ms** (SRS-NFR-002 gate ≤ 2.9 s, R3 goal ≤ 2.5 s — met). FCP 2,278 → 1,852 ms; transfer 304 → 263 KB. Two changes, both found by reading what the first paint actually waits for:
  - **framer-motion removed** (one dependency for the toast animation and a `MotionConfig`): the toast now enters and leaves with CSS keyframes (the existing `prefers-reduced-motion` block already covers them; a dismissed toast stays mounted for its 200 ms exit, unit-tested). `ui-vendor` 46.2 → 6.0 KB gzip; **initial JS 231 → 190.5 KB**.
  - **English catalogue preloaded from the HTML** (`modulepreload`, build-time plugin): it is awaited before the first render, but only the entry script knew to import it, so it started a round trip late. It counts in "initial JS" now (+11 KB) — the first render cannot happen without it.
  - Tried and dropped: preloading the Inter latin font (competes with the scripts for a 1.4 Mbit/s link; no gain).
- **Soak (SRS-NFR-004).** `pnpm test:soak` (own Playwright project, not part of `test:perf`): production build, 40 imported photos; each round edits Exposure by keys, toggles before/after, undoes and moves to the next photo (wrapping), reading the JS heap after a forced GC every 10 s. Passes when the slope after the first fifth of the run stays under 2 MB/min and the peak under 1 GB. `SOAK_MINUTES` sets the length (default 10); results go to `perf/soak.json`.
- **Budgets.** `ui-vendor` budget 51,177 → 6,600 B; `develop` grew to 71.3 KB (shared code left the initial chunk) — 1.6 KB under its budget.
- **Not measured here.** INP and slider-drag scripting time have no gate until a real-GPU device baseline exists (F-17); the software-GL numbers are unchanged.
- **Tests.** 531 unit, 56 flows, goldens, visual, offline, stories, both perf gates and CI green; low-end LCP 2,301 ms.

## Batch 3.4 — Indonesian completion, glossary, review pack (WP-3.4)

- **Where the English was hiding.** The literal guard only saw JSX text and text attributes. A runtime probe in Indonesian found what it missed: Settings section names and accent names, the export-quality and preview-resolution choices, the save indicator ("Saving…", "Saved"), sort and sidebar labels, Guided Upright, Optics and Retouch captions, the histogram description for screen readers, Compare, Enhancement, Import and the shortcut descriptions (35) and group names. All are now catalogue messages (862 keys, was 723).
- **The guard learned the forms it missed** (`check-i18n-literals`): object copy (`{ label: "…" }`, toast `title`/`description`), string branches of (nested) conditionals and template literals in JSX, `.ts` files too. Escape hatches: `i18n-ignore: reason` on the line, key caps and storage names (`Ctrl`, `OPFS`…), and engine labels rendered through `labelOf`. Baseline stays 0. Not caught statically: a string held under a property with another name (`saving: "Saving…"`) — the next check covers that.
- **New flow `i18n-leaks`.** In Indonesian it visits Library, Develop (every tool and panel), Settings (every section), Export and Help, and fails if any visible text or accessible name equals an English message that has a different Indonesian translation. It found the two leaks above on its first run.
- **Glossary guard (SRS-I18-011).** `scripts/glossary-id.json` (UI/UX §8.2 as data: 31 terms, "kept" ones marked): an English term in a message must appear as its Indonesian term in the translation. **Style guard (SRS-I18-012):** no "Anda" (two found and fixed → "kamu" forms), no slang. **Translation guard (SRS-I18-005, 100 %):** an Indonesian message identical to the English one must be on `scripts/i18n-same-as-english.json` (55 reviewed entries: GPS, ISO, LUT, Highlight-style terms photographers keep…); a new untranslated message fails the build. All three run in `pnpm check:i18n`; guard tests added.
- **Owner review pack (TC-123).** `pnpm i18n:review` writes [i18n-review-id.md](i18n-review-id.md): every message, English beside Indonesian by feature, the glossary, the style rules and a correction column. **Sign-off is the owner's (A-16/Q-16) and is still open**; corrections come back as key + text and are applied here.
- **A layout bug the extra Indonesian text exposed.** At phone width the Settings dialog was two columns and cut its content off ("LUMEN", the language select). It now stacks the section list above the content below `sm`; a flow asserts nothing in the dialog is clipped and the four phone baselines were re-recorded.
- **Tests.** 533 unit, 57 flows, goldens, visual, stories and CI green.

## Batch 3.5 — WCAG 2.2 AA audit, AT matrix, cross-browser (WP-3.5 — closes P3)

- **Automated audit checks (`wcag.spec`).** Reflow at 320 px and at 200 % zoom (Welcome, Library, Settings, Export); WCAG 1.4.12 text-spacing overrides; a focus ring on every tab stop of Library and Develop and **label-in-name** (2.5.3) on each; Help in the same top-right place, immediately before Settings, on Welcome, Library and Develop; reduced motion (no animation over 5 ms); a page title and language. All pass.
- **Accessibility-tree spec (`at-tree.spec`).** The six AT scripts of Test Plan §10.4 as assertions on roles, names, values and announcements (grid cell, Exposure value text, crop fields and handles, export dialog, language switch).
- **Two defects found and fixed.**
  - **The Develop canvas had a name but no description (SRS-A11-002):** it now carries `aria-describedby` — "flow.jpg, 3 stars. 1200 × 800 px. 2 edits applied. Showing the edited version." — localised.
  - **A storage failure hung the import.** WebKit's private context rejects Blob writes to IndexedDB with `null`; `(err as Error).message` then threw inside the `catch`, `completeOperation` was skipped and the status bar stayed on "Importing…" for ever. New `errorMessage()` replaces the 20 unsafe `(err as Error).message` sites, `importFiles` completes its operation in a `finally`, the IndexedDB client throws a readable error (localised), and the import toast now includes the first failure's reason. Unit-tested (null, string, object reasons; the IDB mock).
- **Cross-browser (`pnpm test:xbrowser`, SRS-NFR-023/027).** Firefox and WebKit projects with a reduced smoke set. WebKit (Playwright's private context: no OPFS, no Blob in IndexedDB): Welcome, Help, Settings and the language switch pass, and the import journey verifies the clean failure. **Firefox could not be launched in this development sandbox** (its content process is refused by macOS sandboxing); the CI job (`xbrowser`, Linux, non-blocking until it has run) is the place. The full journey on real Safari is part of the AT matrix.
- **Documents.** [wcag-audit-r3.md](wcag-audit-r3.md): every WCAG 2.2 A/AA criterion with status (Automated / Design / Manual / N/A), evidence and findings — **not signed off** (rows marked Manual need people and devices); [at-matrix.md](at-matrix.md): the matrix, the six scripts with expected announcements, and how to record a run — **not run**.
- **Tests.** 536 unit, 64 flows, goldens, visual, offline, stories and CI green; 866 keys.

### P3 exit (R3) — status

| Gate (Test Plan §4)            | State                                                              |
| ------------------------------ | ------------------------------------------------------------------ |
| Manual WCAG audit passed       | Prepared and half automated; **manual rows + owner sign-off open** |
| AT matrix run                  | **Not run** (needs NVDA, VoiceOver, TalkBack)                      |
| Soak and low-end budgets green | Met (LCP 2.3 s, soak slope 0.78 MB/min)                            |
| Indonesian 100 % and reviewed  | 100 % coverage met; **owner review open** (A-16/Q-16)              |
