import type { DragMode } from "@/features/develop/components/viewer/types/crop-drag.types"
import type { MessageKey } from "@/shared/i18n/index"

export const HANDLE_CURSORS: Record<Exclude<DragMode, "move">, string> = {
  nw: "cursor-nwse-resize",
  se: "cursor-nwse-resize",
  ne: "cursor-nesw-resize",
  sw: "cursor-nesw-resize",
  n: "cursor-ns-resize",
  s: "cursor-ns-resize",
  e: "cursor-ew-resize",
  w: "cursor-ew-resize"
}

export const HANDLE_LABELS: Record<Exclude<DragMode, "move">, MessageKey> = {
  nw: "develop.crop-chrome.handle-nw",
  n: "develop.crop-chrome.handle-n",
  ne: "develop.crop-chrome.handle-ne",
  e: "develop.crop-chrome.handle-e",
  se: "develop.crop-chrome.handle-se",
  s: "develop.crop-chrome.handle-s",
  sw: "develop.crop-chrome.handle-sw",
  w: "develop.crop-chrome.handle-w"
}

/** Fine rotation guide spacing in display px. */
export const FINE_GRID_PX = 24
