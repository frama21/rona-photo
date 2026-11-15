import { useT } from "@/shared/i18n"
import { KeyCombo } from "./KeyCombo"
import type { LegendItem } from "./types/shortcut-legend.types"

/**
 * All the keys of one shortcut: the combination, then "–" and the end of a range, or "or" and an alternative.
 * @param item - The legend item.
 * @returns The keys.
 */
export function LegendKeys({ item }: Readonly<{ item: LegendItem }>) {
  const t = useT()
  return (
    <span className="inline-flex items-center gap-1.5">
      <KeyCombo keys={item.keys} />
      {item.to && (
        <>
          <span aria-hidden="true">–</span>
          <KeyCombo keys={item.to} />
        </>
      )}
      {item.or && (
        <>
          <span>{t("common.shortcut-legend.or")}</span>
          <KeyCombo keys={item.or} />
        </>
      )}
    </span>
  )
}
