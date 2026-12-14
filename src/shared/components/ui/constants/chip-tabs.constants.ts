/**
 * The pill look, for chip-style buttons that open something instead of switching a tab. `rona-chip` marks every chip,
 * tab or button, for the dense Develop sheet on phones (globals.css), so all chips there share one size.
 */
export const CHIP_CLASS =
  "rona-chip h-7 shrink-0 rounded-full border border-border px-3 text-[13px] font-medium whitespace-nowrap text-fg-muted transition-[color,background-color,border-color,scale] duration-(--dur-base) ease-out hover:text-foreground focus-visible:outline-none active:scale-95 data-active:border-surface-3 data-active:bg-surface-3 data-active:text-foreground pointer-coarse:h-11 pointer-coarse:px-3"

/** A round icon-only tab (DS GraphEditor `cs-tone-modes`): 32 px, 44 px on touch, a hover fill only with a mouse. */
export const ICON_TAB_CLASS =
  "grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors duration-(--dur-base) ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-fine:hover:bg-surface-2 data-active:text-foreground pointer-coarse:size-11"
