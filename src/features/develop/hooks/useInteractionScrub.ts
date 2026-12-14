import { useScrubPair } from "@/shared/hooks"
import { useEditorStore } from "../stores"

/**
 * Marks a drag as a running interaction while it lasts, so the canvas renders a draft (see `renderFrame`). Repeated
 * states are ignored and an unmount mid-drag ends the interaction (see `useScrubPair`).
 * @returns `scrub(true)` when a drag starts, `scrub(false)` when it ends or is cancelled.
 */
export function useInteractionScrub(): (scrubbing: boolean) => void {
  const { beginInteraction, endInteraction } = useEditorStore.getState()
  return useScrubPair(beginInteraction, endInteraction)
}
