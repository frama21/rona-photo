import type { ReactNode } from "react"
import { cn } from "@/shared/helpers/cn.helper"

/**
 * One titled group of the export form, with a one-line hint so every setting explains itself.
 * @param props - `title`, optional `hint`, optional `action` (right of the title), `children`, `className`.
 * @returns The section.
 */
export function FormSection({
  title,
  hint,
  action,
  children,
  className
}: Readonly<{
  title: string
  hint?: string
  action?: ReactNode
  children?: ReactNode
  className?: string
}>) {
  return (
    <section className={cn("flex flex-col gap-2.5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
