import { cn } from "@/shared/helpers/cn.helper"

export function SectionHeader({ title, action }: Readonly<{ title: string; action?: React.ReactNode }>) {
  return (
    <div className="flex h-7 items-center justify-between px-3">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</span>
      {action}
    </div>
  )
}

export function RowButton({
  active,
  onClick,
  onKeyDown,
  children,
  count
}: Readonly<{
  active: boolean
  onClick: () => void
  onKeyDown?: (e: React.KeyboardEvent) => void
  children: React.ReactNode
  count?: number
}>) {
  return (
    <button
      type="button"
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cn(
        "flex h-11 w-full min-w-0 items-center gap-2 px-3 text-left text-sm md:h-7 md:text-xs",
        "transition-[color,background-color,scale] duration-(--dur-base) active:scale-[.98] hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        active ? "bg-selection/20 text-foreground" : "text-muted-foreground"
      )}
      aria-current={active ? "true" : undefined}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count != null && <span className="shrink-0 tabular-nums text-muted-foreground">{count}</span>}
    </button>
  )
}
