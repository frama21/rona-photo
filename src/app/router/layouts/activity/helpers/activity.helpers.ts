/**
 * Cuts the trailing "…" and "." of a label ("Detecting subject…" becomes "Detecting subject"). A loop, not a regex: a
 * `[….]+$` pattern backtracks quadratically on a long run of dots that does not end the string.
 * @param label - The operation label.
 * @returns The label without its trailing ellipsis.
 */
export function withoutEllipsis(label: string): string {
  let end = label.length
  while (end > 0 && (label[end - 1] === "…" || label[end - 1] === ".")) end--
  return label.slice(0, end)
}

/**
 * Text color of a step in the checklist: done, current, or still to come.
 * @param index - The step.
 * @param at - The current step.
 * @returns The class name.
 */
export function stepColor(index: number, at: number): string {
  if (index < at) return "text-status-success"
  if (index === at) return "text-foreground"
  return "text-muted-foreground"
}
