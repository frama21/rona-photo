import type { ReactNode } from "react"
import { PanelSectionHeader } from "./panel-section-header"

/**
 * One section of a side panel (design system: PanelSection). The panel is flat: sections are not cards, and a full-width
 * 1 px line separates one from the next. 12 px above and below, 16 px at the sides, 8 px from the head to the content.
 */
export function PanelSection({
  title,
  icon,
  subtitle,
  trailing,
  children
}: Readonly<{ title: string; icon?: ReactNode; subtitle?: string; trailing?: ReactNode; children?: ReactNode }>) {
  return (
    <section aria-label={title} className="border-b border-border py-3 last:border-b-0">
      <PanelSectionHeader title={title} icon={icon} subtitle={subtitle} trailing={trailing} />
      {children ? <div className="mt-2 px-4">{children}</div> : null}
    </section>
  )
}
