import type { ReactNode } from "react"
import { Loader2 } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helper"

/**
 * The bordered box around a bare input with markers inside it: 16 px, muted, 8 px from the text. The focus ring and
 * the disabled fade follow the whole box. While `loading` a spinner takes the inner right.
 */
export function FieldBox({
  prependInner,
  appendInner,
  loading,
  disabled,
  className,
  children
}: Readonly<{
  prependInner?: ReactNode
  appendInner?: ReactNode
  loading?: boolean
  disabled?: boolean
  className?: string
  children: ReactNode
}>) {
  const marker = "flex shrink-0 items-center text-muted-foreground [&_svg]:size-4"
  return (
    <div
      className={cn(
        "flex h-8 pointer-coarse:h-11 w-full items-center gap-2 rounded-md border border-border-strong bg-transparent px-2.5 transition-colors duration-(--dur-base) has-[:focus-visible]:shadow-[0_0_0_2px_var(--focus-inner),0_0_0_4px_var(--focus-outer)]",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
    >
      {prependInner ? (
        <span aria-hidden="true" className={marker}>
          {prependInner}
        </span>
      ) : null}
      {children}
      {loading ? (
        <span aria-hidden="true" className={marker}>
          <Loader2 className="animate-spin" />
        </span>
      ) : appendInner ? (
        <span aria-hidden="true" className={marker}>
          {appendInner}
        </span>
      ) : null}
    </div>
  )
}
