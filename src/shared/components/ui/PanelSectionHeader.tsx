import type { ReactNode } from "react"

/**
 * The head of a side-panel section (design system: PanelSection): a 16 px muted icon, the title (14 px, weight 500), an
 * optional 12 px line under it and optional content on the right (a count, a percentage or one small text button).
 * At least 40 px high.
 */
export function PanelSectionHeader({
  title,
  icon,
  subtitle,
  trailing
}: Readonly<{ title: string; icon?: ReactNode; subtitle?: string; trailing?: ReactNode }>) {
  return (
    <header className="flex min-h-10 items-center gap-2 px-4">
      {icon ? (
        <span aria-hidden="true" className="flex shrink-0 text-muted-foreground [&_svg]:size-4">
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-foreground">{title}</span>
        {subtitle ? <span className="truncate text-xs text-muted-foreground">{subtitle}</span> : null}
      </span>
      {trailing ? <span className="flex shrink-0 items-center">{trailing}</span> : null}
    </header>
  )
}
