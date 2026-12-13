import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/shared/helpers/cn.helpers"
import { FieldBox } from "./FieldBox"
import { splitFieldAddons } from "./helpers/field-addons.helpers"
import { OuterIcons } from "./OuterIcons"
import type { FieldAddonProps, FieldSize } from "./types/field-addons.types"

const Input = React.forwardRef<
  HTMLInputElement,
  Omit<React.ComponentPropsWithoutRef<typeof InputPrimitive>, "size"> & FieldAddonProps & { size?: FieldSize }
>(({ className, disabled, size = "small", ...all }, ref) => {
  const { addons, rest, outer, inner } = splitFieldAddons(all)
  // The wrappers take a plain class string; Base UI also allows a state function, which only the bare input can use.
  const boxClass = typeof className === "string" ? className : undefined
  // With a box around it the input is bare: the box carries the border, the focus ring and the fade.
  const input = (
    <InputPrimitive
      ref={ref}
      disabled={disabled}
      aria-busy={addons.loading ? true : undefined}
      className={cn(
        inner
          ? "min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle pointer-coarse:text-base disabled:cursor-not-allowed"
          : cn(
              size === "regular" ? "h-10" : "h-8",
              "flex pointer-coarse:h-11 pointer-coarse:text-base w-full rounded-md border border-border-strong bg-surface-2 px-3 py-1 text-sm transition-colors duration-(--dur-base) placeholder:text-subtle file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            ),
        !inner && !outer && className
      )}
      {...rest}
    />
  )
  const box = inner ? (
    <FieldBox
      prependInner={addons.prependInnerIcon}
      appendInner={addons.appendInnerIcon}
      loading={addons.loading}
      disabled={disabled}
      size={size}
      className={outer ? undefined : boxClass}
    >
      {input}
    </FieldBox>
  ) : (
    input
  )
  if (!outer) return box
  return (
    <OuterIcons prepend={addons.prependIcon} append={addons.appendIcon} className={boxClass}>
      {box}
    </OuterIcons>
  )
})
Input.displayName = "Input"

export { Input }
