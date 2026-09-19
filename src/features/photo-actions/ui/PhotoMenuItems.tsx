/**
 * Shared right-click menu body for a photo, used by the Library grid and the
 * Develop viewer so both offer the SAME actions. Callers toggle the two
 * context-specific entries:
 *   - `onEditInDevelop` shows "Edit in Develop" (Library only — hidden in Develop)
 *   - `onEnhance` shows "Enhancement" (Develop only; RAW files only)
 */
import { Sparkles } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ColorLabel, ImageRecord, Rating } from "@engine/domain/image-record"
import { confirmDeleteFromDisk } from "@features/catalog"
import { ColorLabelDot } from "@features/rating-labeling"
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from "@shared/ui"

const LABEL_MENU: { value: ColorLabel; label: string }[] = [
  { value: "none", label: "None" },
  { value: "red", label: "Red" },
  { value: "yellow", label: "Yellow" },
  { value: "green", label: "Green" },
  { value: "blue", label: "Blue" },
  { value: "purple", label: "Purple" }
]

export interface PhotoMenuItemsProps {
  image: ImageRecord
  /** Ids the actions apply to (selection-aware). */
  targetIds: () => string[]
  /** When set, renders "Edit in Develop" (Library). */
  onEditInDevelop?: () => void
  /** When set, renders "Enhancement" (Develop); disabled for non-RAW images. */
  onEnhance?: () => void
}

export function PhotoMenuItems({ image, targetIds, onEditInDevelop, onEnhance }: PhotoMenuItemsProps) {
  return (
    <ContextMenuContent className="w-56">
      {onEditInDevelop ? <ContextMenuItem onSelect={onEditInDevelop}>Edit in Develop</ContextMenuItem> : null}
      {onEnhance ? <EnhanceMenuItem targetIds={targetIds} onEnhance={onEnhance} /> : null}
      <ContextMenuSub>
        <ContextMenuSubTrigger>Rating</ContextMenuSubTrigger>
        <ContextMenuSubContent>
          {([0, 1, 2, 3, 4, 5] as Rating[]).map(r => (
            <ContextMenuItem key={r} onSelect={() => useAppStore.getState().catalog.setRating(targetIds(), r)}>
              {r === 0 ? "No rating" : `${"★".repeat(r)}${"☆".repeat(5 - r)}`}
            </ContextMenuItem>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSub>
        <ContextMenuSubTrigger>Color Label</ContextMenuSubTrigger>
        <ContextMenuSubContent>
          {LABEL_MENU.map(l => (
            <ContextMenuItem
              key={l.value}
              onSelect={() => useAppStore.getState().catalog.setColorLabel(targetIds(), l.value)}
            >
              <span className="flex items-center gap-2">
                <ColorLabelDot label={l.value} size={8} />
                {l.label}
              </span>
            </ContextMenuItem>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSub>
        <ContextMenuSubTrigger>Flag</ContextMenuSubTrigger>
        <ContextMenuSubContent>
          <ContextMenuItem onSelect={() => useAppStore.getState().catalog.setFlag(targetIds(), "pick")}>
            Pick
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => useAppStore.getState().catalog.setFlag(targetIds(), "none")}>
            Unflagged
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => useAppStore.getState().catalog.setFlag(targetIds(), "reject")}>
            Reject
          </ContextMenuItem>
        </ContextMenuSubContent>
      </ContextMenuSub>
      <AddToCollectionSub targetIds={targetIds} />
      <SyncSettingsItem />
      <ContextMenuSeparator />
      <ContextMenuItem
        className="text-status-error"
        onSelect={() => {
          const ids = targetIds()
          if (
            window.confirm(
              ids.length > 1
                ? `Remove ${ids.length} photos from the catalog?`
                : `Remove “${image.fileName}” from the catalog?`
            )
          ) {
            useAppStore.getState().catalog.removeImages(ids)
          }
        }}
      >
        Remove from Catalog
      </ContextMenuItem>
      <ContextMenuItem
        className="text-status-error"
        onSelect={() => {
          const ids = targetIds()
          void confirmDeleteFromDisk(ids, ids.length > 1 ? `${ids.length} photos` : `“${image.fileName}”`)
        }}
      >
        Delete from Disk…
      </ContextMenuItem>
    </ContextMenuContent>
  )
}

/**
 * Enhancement entry — enabled when the target set holds ≥1 RAW photo; the count
 * reflects RAW photos only (non-RAW are skipped by the dialog). Renders inside
 * the (lazily-mounted) context-menu content, so the one-pass RAW count runs only
 * while a menu is open.
 */
function EnhanceMenuItem({ targetIds, onEnhance }: { targetIds: () => string[]; onEnhance: () => void }) {
  const rawCount = useAppStore(s => {
    const ids = new Set(targetIds())
    let n = 0
    for (const img of s.catalog.images) if (ids.has(img.id) && img.isRaw) n++
    return n
  })
  return (
    <ContextMenuItem disabled={rawCount === 0} onSelect={onEnhance}>
      <span className="flex w-full items-center gap-2">
        <Sparkles className="size-4" aria-hidden="true" />
        {rawCount > 1 ? `Enhancement (${rawCount})` : "Enhancement"}
        {rawCount === 0 ? <span className="ml-auto text-[10px] text-muted-foreground">RAW only</span> : null}
      </span>
    </ContextMenuItem>
  )
}

function AddToCollectionSub({ targetIds }: { targetIds: () => string[] }) {
  const collections = useAppStore(s => s.catalog.collections)
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>Add to Collection</ContextMenuSubTrigger>
      <ContextMenuSubContent>
        {collections.length === 0 ? (
          <ContextMenuItem disabled>No collections</ContextMenuItem>
        ) : (
          collections.map(c => (
            <ContextMenuItem
              key={c.id}
              onSelect={() => useAppStore.getState().catalog.addToCollection(targetIds(), c.id)}
            >
              {c.name}
            </ContextMenuItem>
          ))
        )}
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}

function SyncSettingsItem() {
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)
  if (!activeImageId || selectedCount <= 1) return null
  return (
    <ContextMenuItem
      onSelect={() => {
        const catalog = useAppStore.getState().catalog
        if (catalog.activeImageId) {
          catalog.syncSettings(catalog.activeImageId, catalog.selectedImageIds)
        }
      }}
    >
      Sync Settings from Active
    </ContextMenuItem>
  )
}
