import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui"
import type { SelectFieldProps } from "@/modules/export/types/select-row.types"

/** Just the Select (no label), for rows that pair it with other controls. */
export function SelectField<T extends string>({
  id,
  value,
  options,
  onChange,
  triggerClass = "w-40",
  itemClass = "text-xs"
}: Readonly<SelectFieldProps<T>>) {
  return (
    <Select value={value} onValueChange={v => onChange(v as T)}>
      <SelectTrigger id={id} size="regular" className={`${triggerClass} text-xs`}>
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
