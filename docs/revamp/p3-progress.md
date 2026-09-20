# P3 progress log — accessibility, performance, Indonesian completion

Branch `refactor/revamp-p1`. One entry per batch; work packages refer to [SDD §17](05-SDD.md). P2 exit: [r2-release.md](r2-release.md).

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
