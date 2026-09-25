import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui"
import type { MessageKey } from "@/shared/i18n"

interface SelectFieldProps<T extends string> {
  id: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  triggerClass?: string
  itemClass?: string
}

/** Just the Select (no label), for rows that pair it with other controls. */
export function SelectField<T extends string>({
  id,
  value,
  options,
  onChange,
  triggerClass = "w-40",
  itemClass = "text-xs"
}: SelectFieldProps<T>) {
  return (
    <Select value={value} onValueChange={v => onChange(v as T)}>
      <SelectTrigger id={id} className={`h-8 ${triggerClass} text-xs`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(o => (
          <SelectItem key={o.value} value={o.value} className={itemClass}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** A labelled Select row ("Format  [JPEG ▾]") — the form repeats this shape for every enum option. */
export function SelectRow<T extends string>({ label, ...field }: SelectFieldProps<T> & { label: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={field.id} className="text-xs">
        {label}
      </Label>
      <SelectField {...field} />
    </div>
  )
}

/**
 * `{ jpeg: "export.key" }` + `t` → options in the active language.
 * @param labels - Message key per value.
 * @param t - The translate function.
 * @returns The select options.
 */
export function translatedOptions<T extends string>(
  labels: Record<T, MessageKey>,
  t: (key: MessageKey) => string
): Array<{ value: T; label: string }> {
  return (Object.keys(labels) as T[]).map(value => ({ value, label: t(labels[value]) }))
}

/**
 * `{ jpeg: "JPEG" }` → `[{ value: "jpeg", label: "JPEG" }]`
 * @param labels - Label per value.
 * @returns The select options.
 */
export function optionsOf<T extends string>(labels: Record<T, string>): Array<{ value: T; label: string }> {
  return (Object.keys(labels) as T[]).map(value => ({ value, label: labels[value] }))
}
