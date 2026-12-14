import type { ReactNode } from "react"

/** Name and value rows (design system: MetadataPanel): a 84 px key column, values left-aligned. */
export function KeyValueList({ children }: Readonly<{ children: ReactNode }>) {
  return <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">{children}</dl>
}
