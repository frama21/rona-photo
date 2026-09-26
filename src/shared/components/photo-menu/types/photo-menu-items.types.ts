import type { ImageRecord } from "@/shared/entities/image-record/index"

export interface PhotoMenuItemsProps {
  image: ImageRecord
  /** Ids the actions apply to (selection-aware). */
  targetIds: () => string[]
  /** When set, renders "Edit in Develop" (Library). */
  onEditInDevelop?: () => void
  /** When set, renders "Enhancement" (Develop); disabled for non-RAW images. */
  onEnhance?: () => void
  /** When set (a manually ordered collection), renders "Order in collection" — reorder without dragging. */
  onMove?: (direction: "up" | "down" | "top" | "bottom") => void
}

/** A submenu that acts on the target photos. */
export interface TargetIdsProps {
  targetIds: () => string[]
}

export interface EnhanceMenuItemProps extends TargetIdsProps {
  onEnhance: () => void
}

export interface EditInDevelopItemProps {
  onSelect: () => void
}

export interface MoveSubProps {
  onMove: NonNullable<PhotoMenuItemsProps["onMove"]>
}

export interface RemoveItemsProps extends TargetIdsProps {
  image: PhotoMenuItemsProps["image"]
}
