/**
 * Shared right-click menu body for a photo, used by the Library grid and the
 * Develop viewer so both offer the SAME actions. Callers toggle the two
 * context-specific entries:
 *   - `onEditInDevelop` shows "Edit in Develop" (Library only — hidden in Develop)
 *   - `onEnhance` shows "Enhancement" (Develop only; RAW files only)
 */
import { Sparkles } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { ColorLabel, ImageRecord, Rating } from "@/shared/entities/image-record"
import { confirmDeleteFromDisk } from "@/app/stores/catalog/services"
import { ColorLabelDot } from "@/shared/components/rating"
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from "@/shared/components/ui"
import { useT, type MessageKey } from "@/shared/i18n"

const LABEL_MENU: { value: ColorLabel; labelKey: MessageKey }[] = [
  { value: "none", labelKey: "metadata.color-label.none" },
  { value: "red", labelKey: "metadata.color-label.red" },
  { value: "yellow", labelKey: "metadata.color-label.yellow" },
  { value: "green", labelKey: "metadata.color-label.green" },
  { value: "blue", labelKey: "metadata.color-label.blue" },
  { value: "purple", labelKey: "metadata.color-label.purple" }
]

interface PhotoMenuItemsProps {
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

export function PhotoMenuItems({ image, targetIds, onEditInDevelop, onEnhance, onMove }: PhotoMenuItemsProps) {
  const t = useT()

  return (
    <ContextMenuContent className="w-56">
      {onEditInDevelop ? (
        <ContextMenuItem onSelect={onEditInDevelop}>
          {t("metadata.photo-menu-items.edit-in-develop")}
        </ContextMenuItem>
      ) : null}
      {onEnhance ? <EnhanceMenuItem targetIds={targetIds} onEnhance={onEnhance} /> : null}
      <ContextMenuSub>
        <ContextMenuSubTrigger>{t("common.rating")}</ContextMenuSubTrigger>
        <ContextMenuSubContent>
          {([0, 1, 2, 3, 4, 5] as Rating[]).map(r => (
            <ContextMenuItem key={r} onSelect={() => useAppStore.getState().catalog.setRating(targetIds(), r)}>
              {r === 0 ? t("metadata.photo-menu-items.no-rating") : `${"★".repeat(r)}${"☆".repeat(5 - r)}`}
            </ContextMenuItem>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSub>
        <ContextMenuSubTrigger>{t("common.color-label")}</ContextMenuSubTrigger>
        <ContextMenuSubContent>
          {LABEL_MENU.map(l => (
            <ContextMenuItem
              key={l.value}
              onSelect={() => useAppStore.getState().catalog.setColorLabel(targetIds(), l.value)}
            >
              <span className="flex items-center gap-2">
                <ColorLabelDot label={l.value} size={8} />
                {t(l.labelKey)}
              </span>
            </ContextMenuItem>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSub>
        <ContextMenuSubTrigger>{t("common.flag")}</ContextMenuSubTrigger>
        <ContextMenuSubContent>
          <ContextMenuItem onSelect={() => useAppStore.getState().catalog.setFlag(targetIds(), "pick")}>
            {t("common.pick")}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => useAppStore.getState().catalog.setFlag(targetIds(), "none")}>
            {t("common.unflagged")}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => useAppStore.getState().catalog.setFlag(targetIds(), "reject")}>
            {t("common.reject")}
          </ContextMenuItem>
        </ContextMenuSubContent>
      </ContextMenuSub>
      {onMove ? (
        <ContextMenuSub>
          <ContextMenuSubTrigger>{t("library.reorder.in-collection")}</ContextMenuSubTrigger>
          <ContextMenuSubContent>
            {(["up", "down", "top", "bottom"] as const).map(direction => (
              <ContextMenuItem key={direction} onSelect={() => onMove(direction)}>
                {t(`library.reorder.${direction}`)}
              </ContextMenuItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>
      ) : null}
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
                ? t("metadata.photo-menu-items.confirm-remove-many", { count: ids.length })
                : t("metadata.photo-menu-items.confirm-remove-one", { name: image.fileName })
            )
          ) {
            useAppStore.getState().catalog.removeImages(ids)
          }
        }}
      >
        {t("metadata.photo-menu-items.remove-from-catalog")}
      </ContextMenuItem>
      <ContextMenuItem
        className="text-status-error"
        onSelect={() => {
          const ids = targetIds()
          void confirmDeleteFromDisk(
            ids,
            ids.length > 1
              ? t("metadata.photo-menu-items.subject-many", { count: ids.length })
              : t("metadata.photo-menu-items.subject-one", { name: image.fileName })
          )
        }}
      >
        {t("metadata.photo-menu-items.delete-from-disk")}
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
  const t = useT()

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
        {rawCount > 1
          ? t("metadata.photo-menu-items.enhancement-count", { count: rawCount })
          : t("metadata.photo-menu-items.enhancement")}
        {rawCount === 0 ? (
          <span className="ml-auto text-xs text-muted-foreground">{t("metadata.photo-menu-items.raw-only")}</span>
        ) : null}
      </span>
    </ContextMenuItem>
  )
}

function AddToCollectionSub({ targetIds }: { targetIds: () => string[] }) {
  const t = useT()

  const collections = useAppStore(s => s.catalog.collections)
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>{t("metadata.photo-menu-items.add-to-collection")}</ContextMenuSubTrigger>
      <ContextMenuSubContent>
        {collections.length === 0 ? (
          <ContextMenuItem disabled>{t("metadata.photo-menu-items.no-collections")}</ContextMenuItem>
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
  const t = useT()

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
      {t("metadata.photo-menu-items.sync-settings-from-active")}
    </ContextMenuItem>
  )
}
