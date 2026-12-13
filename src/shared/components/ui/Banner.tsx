import * as React from "react"
import { AlertTriangle, Info } from "lucide-react"

import { cn } from "@/shared/helpers/cn.helpers"
import { ICON_TONE } from "./constants/banner.constants"

/**
 * A non-blocking strip for screen states that need explaining (read-only, save failed, update ready — UI/UX §5.4).
 * `warning` and `info` are announced politely (`role=status`); `error` interrupts (`role=alert`).
 */
export function Banner({
  tone = "info",
  title,
  children,
  action,
  className
}: Readonly<{
  tone?: "info" | "warning" | "error"
  title: string
  children?: React.ReactNode
  action?: React.ReactNode
  className?: string
}>) {
  const Icon = tone === "info" ? Info : AlertTriangle
  return (
    <div // NOSONAR: role toggles between alert and status; <output> cannot be an alert
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex shrink-0 items-center gap-2 border-b px-3 py-1.5 text-xs",
        tone === "info" && "border-panel-border bg-accent-soft text-foreground",
        tone === "warning" && "border-panel-border bg-surface-hover text-foreground",
        tone === "error" && "border-panel-border bg-surface-hover text-foreground",
        className
      )}
    >
      <Icon className={cn("size-4 shrink-0", ICON_TONE[tone])} aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <span className="font-medium">{title}</span>
        {children ? <span className="text-muted-foreground"> {children}</span> : null}
      </p>
      {action}
    </div>
  )
}
