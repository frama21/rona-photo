import * as React from "react"
import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion"
import { ChevronRight } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helpers"
import type { RootProps } from "./types/accordion.types"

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
    const toArray = (v: string | string[] | undefined) => {
      if (v === undefined || Array.isArray(v)) return v
      return v === "" ? [] : [v]
    }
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
  <AccordionPrimitive.Item ref={ref} className={cn("border-b border-border", className)} {...props} />
))
AccordionItem.displayName = "AccordionItem"

/**
 * The flat head of a panel section (design system: Accordion): 40 px high, the chevron at the LEFT (pointing right when
 * closed, down when open), the title 14 px / 500. Not a pill or a box; sections are told apart by a 1 px line.
 */
const AccordionTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Header className="flex">
    <AccordionPrimitive.Trigger
      ref={ref}
      className={cn(
        "focus-inset flex min-h-10 flex-1 items-center gap-2 px-4 text-left text-sm font-medium transition-colors duration-(--dur-fast) focus-visible:outline-none [&[data-panel-open]>svg]:rotate-90",
        className
      )}
      {...props}
    >
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--dur-fast)"
        aria-hidden="true"
      />
      {children}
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
    // No height animation beyond 180 ms (the suite's one exception for RONA); the content has 16 px at the sides.
    className="h-(--accordion-panel-height) overflow-hidden text-sm transition-[height] duration-(--dur-base) ease-(--ease) data-ending-style:h-0 data-starting-style:h-0"
    {...props}
  >
    <div className={cn("px-4 pt-1 pb-3", className)}>{children}</div>
  </AccordionPrimitive.Panel>
))
AccordionContent.displayName = "AccordionContent"

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
