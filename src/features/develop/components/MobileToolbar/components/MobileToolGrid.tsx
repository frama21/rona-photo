/** The Edit category's tools as a grid of tiles (design guide, ActionBar "Alat bertingkat"): 72 x 64, a 24 px icon over a 12 px label. */

import { useT } from "@/shared/i18n"
import { EDIT_TOOLS } from "../../edit-panel"

export function MobileToolGrid({ onPick }: Readonly<{ onPick: (toolId: string) => void }>) {
  const t = useT()
  return (
    <div
      role="toolbar"
      aria-label={t("common.edit")}
      className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-2 p-2"
    >
      {EDIT_TOOLS.map(tool => {
        const Icon = tool.icon
        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => onPick(tool.id)}
            className="focus-inset flex h-16 min-w-18 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface-2 text-xs font-medium text-muted-foreground active:text-foreground"
          >
            <Icon aria-hidden="true" className="size-6" />
            {t(tool.labelKey)}
          </button>
        )
      })}
    </div>
  )
}
