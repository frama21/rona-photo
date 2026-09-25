import * as React from "react"
import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion"
import { ChevronDown } from "lucide-react"

import { cn } from "@/shared/helpers/cn.helper"

type RootProps = Omit<
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Root>,
  "value" | "defaultValue" | "onValueChange" | "multiple"
> &
  (
    | {
        type: "single"
        /** Accepted for v1.x call sites; Base UI single mode is always collapsible. */
        collapsible?: boolean
        value?: string
        defaultValue?: string
        onValueChange?: (value: string) => void
      }
    | { type: "multiple"; value?: string[]; defaultValue?: string[]; onValueChange?: (value: string[]) => void }
  )

/**
 * Keeps the v1.x call shape (`type`, string value in single mode) on top of Base UI's array-valued accordion, so
 * screens migrate without edits. In single mode a closed accordion reports `""`.
 */
const Accordion = React.forwardRef<HTMLDivElement, RootProps>(
  ({ type, value, defaultValue, onValueChange, ...rest }, ref) => {
    const single = type === "single"
    const props = { ...rest } as Record<string, unknown>
    delete props.collapsible
    /**
     * Normalises Radix-style single/multiple values to Base UI's array form.
     * @param v - A value, a list of values, or undefined.
     * @returns The values as an array, or undefined.
     */
    const toArray = (v: string | string[] | undefined) =>
      v === undefined ? undefined : Array.isArray(v) ? v : v === "" ? [] : [v]
    return (
      <AccordionPrimitive.Root
        ref={ref}
        multiple={!single}
        value={toArray(value)}
        defaultValue={toArray(defaultValue)}
        onValueChange={next => {
          if (!onValueChange) return
          if (single) (onValueChange as (v: string) => void)((next[0] as string | undefined) ?? "")
          else (onValueChange as (v: string[]) => void)(next as string[])
        }}
        {...props}
      />
    )
  }
)
Accordion.displayName = "Accordion"

const AccordionItem = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Item>
>(({ className, ...props }, ref) => (
  <AccordionPrimitive.Item ref={ref} className={cn("border-b border-panel-border", className)} {...props} />
))
AccordionItem.displayName = "AccordionItem"

const AccordionTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Header className="flex">
    <AccordionPrimitive.Trigger
      ref={ref}
      className={cn(
        "flex flex-1 items-center justify-between py-2.5 text-xs font-medium uppercase tracking-wide transition-colors duration-(--dur-base) focus-visible:outline-none [&[data-panel-open]>svg]:rotate-180",
        className
      )}
      {...props}
    >
      {children}
      <ChevronDown
        className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--dur-base)"
        aria-hidden="true"
      />
    </AccordionPrimitive.Trigger>
  </AccordionPrimitive.Header>
))
AccordionTrigger.displayName = "AccordionTrigger"

const AccordionContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Panel>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Panel
    ref={ref}
    className="h-(--accordion-panel-height) overflow-hidden text-sm transition-[height] duration-(--dur-base) ease-(--ease) data-ending-style:h-0 data-starting-style:h-0"
    {...props}
  >
    <div className={cn("pb-3 pt-0", className)}>{children}</div>
  </AccordionPrimitive.Panel>
))
AccordionContent.displayName = "AccordionContent"

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
