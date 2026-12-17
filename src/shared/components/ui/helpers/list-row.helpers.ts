/**
 * The pointer and focus handlers that tell a preview pane which row is being looked at.
 * @param onHover - Called with true when the pointer or focus enters the row and false when it leaves; absent for a row without a preview.
 * @returns The four event handlers, or nothing to attach when there is no `onHover`.
 */
export function hoverHandlers(onHover?: (on: boolean) => void) {
  if (!onHover) return {}
  /**
   * Pointer or focus came onto the row.
   * @returns Nothing.
   */
  const enter = () => onHover(true)
  /**
   * Pointer or focus left the row.
   * @returns Nothing.
   */
  const leave = () => onHover(false)
  return { onMouseEnter: enter, onMouseLeave: leave, onFocus: enter, onBlur: leave }
}
