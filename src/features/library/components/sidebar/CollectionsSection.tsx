import { useRef, useState } from "react"
import { Layers, Plus } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helpers"
import {
  Button,
  confirmDialog,
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  Input,
  IconTooltip
} from "@/shared/components/ui"
import { moveDirectionForKey, reorderedIds } from "../../helpers/reorder.helpers"
import { moveCollection } from "../../helpers/move-actions.helpers"
import { MoveMenuItems } from "./MoveMenuItems"
import { RowButton, SectionHeader } from "./Parts"
import { focusOnMount } from "./helpers/parts.helpers"
import { useT } from "@/shared/i18n"

/** COLLECTIONS: create, rename, drag-reorder, add the selection, delete. `onFilter` applies a catalog filter. */
export function CollectionsSection({
  activeCollectionId,
  onFilter
}: Readonly<{
  activeCollectionId: string | null
  onFilter: (updates: { collectionId: string | null; smartCollectionId: null }) => void
}>) {
  const t = useT()

  const collections = useAppStore(s => s.catalog.collections)
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)

  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState("")
  const [renamingId, setRenamingId] = useState<string | null>(null)
  /** Rename was chosen in the row menu: the closing menu leaves focus to the input that replaces the row. */
  const renameChosen = useRef(false)
  const [renameValue, setRenameValue] = useState("")
  const [dragId, setDragId] = useState<string | null>(null)

  /** Creates the collection named in the inline input. */
  const commitCreate = () => {
    const name = newName.trim()
    if (name) {
      const id = useAppStore.getState().catalog.createCollection(name)
      useAppStore.getState().catalog.setFilter({ collectionId: id, smartCollectionId: null })
    }
    setNewName("")
    setCreating(false)
  }

  /** Saves the inline rename. */
  const commitRename = () => {
    const name = renameValue.trim()
    if (renamingId && name) {
      useAppStore.getState().catalog.renameCollection(renamingId, name)
    }
    setRenamingId(null)
  }

  return (
    <section>
      <SectionHeader
        title={t("common.collections")}
        action={
          <IconTooltip label={t("library.collections-section.new-collection")}>
            <Button
              variant="text"
              size="small"
              className="size-6 pointer-coarse:size-11"
              label={t("library.collections-section.new-collection")}
              onClick={() => setCreating(true)}
              icon={<Plus aria-hidden className="size-3.5!" />}
            />
          </IconTooltip>
        }
      />
      {collections.length === 0 && !creating && (
        <p className="px-4 py-1 text-xs text-muted-foreground">
          {t("library.collections-section.no-collections-yet")}
        </p>
      )}
      {collections.map((c, i) =>
        renamingId === c.id ? (
          <div key={c.id} className="px-4 py-0.5">
            <Input
              ref={focusOnMount}
              id="collection-rename-input"
              name="collection-rename-input"
              aria-label={t("library.collections-section.rename-collection")}
              value={renameValue}
              onChange={e => setRenameValue(e.target.value)}
              onBlur={commitRename}
              onKeyDown={e => {
                if (e.key === "Enter") commitRename()
                if (e.key === "Escape") setRenamingId(null)
              }}
            />
          </div>
        ) : (
          <ContextMenu key={c.id}>
            <ContextMenuTrigger
              render={
                <div
                  draggable
                  onDragStart={() => setDragId(c.id)}
                  onDragOver={e => {
                    if (dragId && dragId !== c.id) e.preventDefault()
                  }}
                  onDrop={e => {
                    e.preventDefault()
                    if (dragId) {
                      useAppStore.getState().catalog.reorderCollections(
                        reorderedIds(
                          collections.map(x => x.id),
                          dragId,
                          c.id
                        )
                      )
                    }
                    setDragId(null)
                  }}
                  onDragEnd={() => setDragId(null)}
                  className={cn("cursor-grab", dragId === c.id && "opacity-40")}
                >
                  <RowButton
                    onKeyDown={e => {
                      const dir = moveDirectionForKey(e)
                      if (!dir) return
                      e.preventDefault()
                      moveCollection("collection", c.id, dir)
                    }}
                    active={activeCollectionId === c.id}
                    count={c.imageIds.length}
                    onClick={() => onFilter({ collectionId: c.id, smartCollectionId: null })}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Layers aria-hidden className="h-3.5 w-3.5 shrink-0" />
                      {c.name}
                    </span>
                  </RowButton>
                </div>
              }
            />
            {/* Rename swaps this row for an input: the closing menu must hand focus to it, or its blur ends the rename. */}
            <ContextMenuContent
              className="w-52"
              finalFocus={() => {
                const keep = !renameChosen.current
                renameChosen.current = false
                return keep
              }}
            >
              <MoveMenuItems
                onMove={dir => moveCollection("collection", c.id, dir)}
                isFirst={i === 0}
                isLast={i === collections.length - 1}
              />
              <ContextMenuItem
                onSelect={() => {
                  renameChosen.current = true
                  setRenameValue(c.name)
                  setRenamingId(c.id)
                }}
              >
                {t("library.collections-section.rename")}
              </ContextMenuItem>
              {selectedCount > 0 && (
                <ContextMenuItem
                  onSelect={() => {
                    const st = useAppStore.getState().catalog
                    st.addToCollection(st.selectedImageIds, c.id)
                  }}
                >
                  {t("library.collections-section.add-selected", { count: selectedCount })}
                </ContextMenuItem>
              )}
              <ContextMenuSeparator />
              <ContextMenuItem
                className="text-status-error"
                onSelect={() => {
                  void confirmDialog({
                    title: t("library.collections-section.confirm-delete", { name: c.name }),
                    description: t("library.collections-section.confirm-delete-description"),
                    confirmLabel: t("common.delete"),
                    destructive: true
                  }).then(ok => ok && useAppStore.getState().catalog.deleteCollection(c.id))
                }}
              >
                {t("common.delete")}
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        )
      )}
      {creating && (
        <div className="px-4 py-0.5">
          <Input
            ref={focusOnMount}
            id="collection-new-name"
            name="collection-new-name"
            aria-label={t("library.collections-section.new-collection-name")}
            placeholder={t("library.collections-section.collection-name")}
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onBlur={commitCreate}
            onKeyDown={e => {
              if (e.key === "Enter") commitCreate()
              if (e.key === "Escape") {
                setNewName("")
                setCreating(false)
              }
            }}
          />
        </div>
      )}
    </section>
  )
}
