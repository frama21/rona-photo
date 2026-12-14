export interface SelectFieldProps<T extends string> {
  id: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  triggerClass?: string
  itemClass?: string
}
