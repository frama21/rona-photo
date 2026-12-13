import { cn } from "@/shared/helpers/cn.helpers"

/**
 * The suite's selection mark: RONA's piece of the logo, a dot, in the top-right corner of a selected item (design guide
 * SelectionMark). It never stands alone: the item also draws a 2 px `--accent-strong` line. Put it inside a `relative` item.
 * @param props - Extra classes.
 * @param props.className - Extra classes.
 * @returns The dot.
 */
export function SelectionMark({ className }: Readonly<{ className?: string }>) {
  return (
    <span
      aria-hidden="true"
      className={cn("absolute right-1.5 top-1.5 size-(--mark-piece) rounded-full bg-accent", className)}
    />
  )
}
