# ADR-0040 — Suite components: Button, selection mark, checkbox tone, arrow tooltip, docked sheet, launcher motion

**Status:** Accepted · 2026-11-14 (owner decisions for the creative-suite design system, workspace Notion hub row E1-6).
Changes no earlier decision; ADR-0006 (Base UI primitives, no `asChild`) still holds.

**Context.** The design guide (`design-system/`, ADR-0037) specifies the shared components. RONA keeps its own
implementations on Base UI and follows the guide; this ADR records where RONA now matches it.

**Decision.**

- **Button.** One component with six shapes (`elevated`, `flat`, `tonal`, `outlined` default, `text`, `plain`), three colours
  (`neutral`, `accent`, `danger`) and three sizes (`small` 32 px, `regular` 40 px, `large` 48 px; 44 px on touch). An icon-only
  button is `icon` plus a required `label` and is round; `prependIcon` and `appendIcon` hold action and direction
  icons; `loading` hides the content, keeps the width and shows a spinner in the text colour. `danger` only fills. The v1
  names are gone: primary is `flat` + `accent`, secondary `tonal`, ghost `text`, outline `outlined`, destructive `flat` +
  `danger`, `size="icon"` the `icon` prop.
- **Density.** Dense work panels (Develop) use `small`; dialogs, the launcher and Settings use `regular`.
- **Selection.** A selected thumbnail draws the two-layer line (the page background, then 2 px `--accent-strong`) and the
  suite's selection mark, a dot in the top-right corner (`--mark-piece`, `--accent`).
- **Checkbox.** A 16 px box with `radius-xs` and a `tone` prop: `neutral` (default, foreground fill), `accent`, `danger`. The
  tick fades and scales in.
- **Tooltip.** Arrow, 8 px offset, flip and shift on collision, fade and `scale(0.96)` from the arrow's side, no animation
  for the next tooltip within 300 ms.
- **Dialog and sheets.** The scrim is `--scrim` with no blur; the panel is surface-2. A modal dialog is `data-modal="true"`;
  the Develop phone sheet is a docked, non-modal sheet (`data-modal="false"`, no scrim, taps outside never close it) that
  slides up with `--ease-sheet` (transform and opacity, never height).
- **Toast.** Bottom right on desktop, bottom centre above the action bar on phones; it enters and leaves through the bottom.
- **Launcher.** The logo, heading, tagline, buttons and recent list rise 8 px with a fade (360 ms, 60 ms apart); the logo
  piece settles into its corner (420 ms, after 240 ms); leaving the launcher is a fade with `scale(0.98)` over 200 ms and the
  work screen appears with no animation.
- **Other.** The browser chrome colour (`theme-color`, manifest) is surface-1 of the active theme; the Keyboard shortcuts
  menu entry only shows with a fine pointer.

**Consequences.** All 138 Button call sites were migrated by a script that kept today's look (default became `flat` +
`accent`, size `small`), so a design pass can later demote the extra accent buttons the guide forbids (one per screen).
CSS grows by about 4.5 KB because of the Button variants; the initial JS stays under its budget.
