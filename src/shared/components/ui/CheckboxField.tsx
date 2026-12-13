import { useId } from "react"
import { Checkbox } from "./Checkbox"
import { Label } from "./Label"

/** A checkbox with its clickable label and an optional one-sentence description under it. */
export function CheckboxField({
  label,
  description,
  ...props
}: Omit<React.ComponentProps<typeof Checkbox>, "id" | "children"> & { label: string; description?: string }) {
  const id = useId()
  const descId = `${id}-desc`
  return (
    <div className="flex items-start gap-2">
      <Checkbox id={id} aria-describedby={description ? descId : undefined} className="mt-0.5" {...props} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <Label htmlFor={id} className="cursor-pointer text-xs">
          {label}
        </Label>
        {description && (
          <span id={descId} className="text-xs text-muted-foreground">
            {description}
          </span>
        )}
      </div>
    </div>
  )
}
