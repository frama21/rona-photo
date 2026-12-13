import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import { Skeleton } from "./Skeleton"

/**
 * What a panel shows while its lazy chunk loads: a few shimmering rows instead of nothing. It fades in after 150 ms, so a
 * fast load never flashes it, and tells assistive tech the region is busy.
 * @param props - `rows` (default 3) and an optional `className` for the wrapper.
 * @returns The placeholder.
 */
export function PanelFallback({ rows = 3, className }: Readonly<{ rows?: number; className?: string }>) {
  const t = useT()
  return (
    <output
      aria-busy="true"
      aria-label={t("ui.loading")}
      className={cn("animate-delayed-in flex flex-col gap-2 p-2", className)}
    >
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={cn("h-8", i === rows - 1 && "w-2/3")} />
      ))}
    </output>
  )
}
