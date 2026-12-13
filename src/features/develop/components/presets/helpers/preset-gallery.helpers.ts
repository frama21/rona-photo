import { confirmDialog } from "@/shared/components/ui"
import type { Preset } from "@/shared/entities/preset/index"
import { useT } from "@/shared/i18n/index"
import { useAppStore } from "@/app/stores/index"
import { toast } from "@/shared/components/ui/index"

/**
 * Groups presets by folder, in first-seen order.
 * @param presets - The presets.
 * @returns Folder name and presets pairs.
 */
export function groupByFolder(presets: Preset[]): Array<[string, Preset[]]> {
  const groups = new Map<string, Preset[]>()
  for (const preset of presets) {
    const folder = preset.folder || "Uncategorized"
    const list = groups.get(folder)
    if (list) list.push(preset)
    else groups.set(folder, [preset])
  }
  return [...groups.entries()]
}

/**
 * Deletes a user preset after a confirmation.
 * @param preset - The preset.
 * @param t - The translate function.
 */
export async function confirmDeletePreset(preset: Preset, t: ReturnType<typeof useT>): Promise<void> {
  const ok = await confirmDialog({
    title: t("presets.presets-panel.confirm-delete", { name: preset.name }),
    destructive: true
  })
  if (!ok) return
  useAppStore.getState().catalog.deletePreset(preset.id)
  toast({ type: "info", title: t("presets.presets-panel.preset-deleted", { name: preset.name }) })
}
