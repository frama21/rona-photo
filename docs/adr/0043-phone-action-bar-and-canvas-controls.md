# ADR-0043 — Phone action bar, canvas toolbar and selection bar follow the design guide

**Status:** Accepted · 2026-11-15 (owner decisions relayed from the creative-suite design guide: ActionBar, CanvasToolbar,
SelectionBar, Filmstrip, PanelSection and TopBar READMEs). Supersedes the phone toolbar behaviour of UID §8.2
(icon-only while a panel is open, a sliding highlight) and the on-canvas rating button of SRS-CTL-015.

**Decision.**

- **Action bar (phone).** The Develop bottom bar is the guide's ActionBar: 56 px plus the safe area, `surface-1`, a line
  on top, no blur. Edit, Masks, Presets and Crop are four equal actions, each a 20 px icon over a 12 px label that is
  always shown (also while a panel is open); the open one is `accent-strong`. No sliding highlight.
- **Canvas toolbar (desktop).** One pill at the bottom right of the canvas: before/after, zoom out, the zoom percentage
  (click for 100 %), zoom in, fit, and (1024–1079 px) the side-panel toggle. Previous/next photo are round buttons at the
  canvas edges for a fine pointer; on touch the photo changes by swiping. The "Rate, label and flag" button is gone:
  rating is 1…5 (Shift+1…5 too), the Info panel's catalog group and the photo menu.
- **Selection bar.** A pill at the bottom centre of the grid (Library: Export, Copy edit, Remove) and of the Develop
  canvas (Sync…, Auto sync) while photos are selected; Ctrl/⌘ and Shift + click in the filmstrip add to the selection
  and the viewed photo keeps its accent line. The sync pills of the filmstrip are removed.
- **Panels and strip.** Flat side panels (240 left, 280 right), a 88 px filmstrip at the foot of the canvas column
  without arrows, and a 40 px file-name head above the canvas.

**Consequences.** The phone no longer has an on-canvas previous/next/rating pill (SRS-CTL-015's visible alternatives are
the action bar, swipe and the photo menu); SRS/Test-Plan wording should follow. Mobile specs that measured the shrinking
bar now assert that it keeps its height and names.
