import { useMemo } from "react"
import { useAppStore } from "@/app/stores"
import type { EnhanceTargets } from "../types/enhance.types"

/**
 * The RAW photos this run acts on (non-RAW are skipped, not processed).
 * @returns The RAW targets, their count, how many are skipped, and the one previewed.
 */
export function useEnhanceTargets(): EnhanceTargets {
  const targetIds = useAppStore(s => s.ui.enhanceTargetIds)
  const images = useAppStore(s => s.catalog.images)
  const targets = useMemo(() => {
    const idSet = new Set(targetIds)
    return images.filter(i => idSet.has(i.id))
  }, [targetIds, images])
  const rawTargets = useMemo(() => targets.filter(t => t.isRaw), [targets])
  return {
    rawTargets,
    rawCount: rawTargets.length,
    skipped: targets.length - rawTargets.length,
    previewImage: rawTargets[0] ?? null
  }
}
