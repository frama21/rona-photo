import type { FieldAddonProps } from "../types/field-addons.types"

/**
 * Splits the shared icon props from the rest, and says which wrappers a field needs.
 * @param props - A field's props.
 * @returns The addon props, the remaining props, and whether an outer row / an inner box is needed.
 */
export function splitFieldAddons<T extends FieldAddonProps>(props: T) {
  const { prependIcon, appendIcon, prependInnerIcon, appendInnerIcon, loading, ...rest } = props
  return {
    addons: { prependIcon, appendIcon, prependInnerIcon, appendInnerIcon, loading },
    rest,
    outer: Boolean(prependIcon || appendIcon),
    inner: Boolean(prependInnerIcon || appendInnerIcon || loading)
  }
}
