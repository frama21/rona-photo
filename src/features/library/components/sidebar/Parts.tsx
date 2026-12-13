import { PanelSectionHeader } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helpers"

export function SectionHeader({ title, action }: Readonly<{ title: string; action?: React.ReactNode }>) {
  return <PanelSectionHeader title={title} trailing={action} />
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
        "flex h-11 w-full min-w-0 items-center gap-2 px-4 text-left text-sm md:h-8",
        "transition-[color,background-color,scale] duration-(--dur-base) active:scale-[.98] hover:bg-surface-hover hover:text-foreground focus-inset focus-visible:outline-none",
        active ? "bg-surface-3 text-foreground" : "text-muted-foreground"
      )}
      aria-current={active ? "true" : undefined}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count != null && <span className="shrink-0 tabular-nums text-muted-foreground">{count}</span>}
    </button>
  )
}
