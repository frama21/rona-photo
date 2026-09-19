import { useMemo, useState } from "react"
import { ChevronRight, FolderPlus, Images, Layers, Plus, Sparkles, Tag, Trash2, X } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ColorLabel, Flag, Rating } from "@engine/domain/image-record"
import type { SmartRule, SmartRuleField, SmartRuleOp } from "@engine/domain/project-db"
import { buildKeywordTree, confirmDeleteFromDisk, rejectedImageIds, type KeywordNode } from "@features/catalog"
import { ColorLabelDot, RatingStars } from "@features/rating-labeling"
import {
  Button,
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  ToggleGroup,
  ToggleGroupItem
} from "@shared/ui"
import { cn } from "@shared/lib/cn"
import { uuid } from "@shared/lib/uuid"

const LABEL_OPTIONS: Exclude<ColorLabel, "none">[] = ["red", "yellow", "green", "blue", "purple"]

const RULE_FIELDS: { value: SmartRuleField; label: string }[] = [
  { value: "rating", label: "Rating" },
  { value: "colorLabel", label: "Color Label" },
  { value: "flag", label: "Flag" },
  { value: "iso", label: "ISO" },
  { value: "camera", label: "Camera" },
  { value: "lens", label: "Lens" },
  { value: "keyword", label: "Keyword" },
  { value: "fileName", label: "File Name" },
  { value: "isRaw", label: "Is RAW" },
  { value: "processed", label: "Processed" }
]

const RULE_OPS: { value: SmartRuleOp; label: string }[] = [
  { value: "eq", label: "is" },
  { value: "neq", label: "is not" },
  { value: "gt", label: ">" },
  { value: "gte", label: "≥" },
  { value: "lt", label: "<" },
  { value: "lte", label: "≤" },
  { value: "contains", label: "contains" }
]

const NUMERIC_FIELDS = new Set<SmartRuleField>(["rating", "iso", "aperture", "focalLength"])
const BOOLEAN_FIELDS = new Set<SmartRuleField>(["isRaw", "processed"])

interface RuleDraft {
  field: SmartRuleField
  op: SmartRuleOp
  value: string
}

/** Callback ref that focuses inline-edit inputs when they appear. */
function focusOnMount(el: HTMLInputElement | null): void {
  el?.focus()
}

function coerceRuleValue(field: SmartRuleField, raw: string): string | number | boolean {
  if (BOOLEAN_FIELDS.has(field)) return raw.trim().toLowerCase() === "true"
  if (NUMERIC_FIELDS.has(field)) return Number(raw)
  return raw
}

function SectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex h-7 items-center justify-between px-3">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</span>
      {action}
    </div>
  )
}

function RowButton({
  active,
  onClick,
  children,
  count
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
  count?: number
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-11 w-full min-w-0 items-center gap-2 px-3 text-left text-sm md:h-7 md:text-xs",
        "transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        active ? "bg-selection/20 text-foreground" : "text-muted-foreground"
      )}
      aria-current={active ? "true" : undefined}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count != null && <span className="shrink-0 tabular-nums text-muted-foreground">{count}</span>}
    </button>
  )
}

/** One row of the hierarchical keyword tree (PRD FR-META-005), rendered recursively. */
function KeywordTreeRow({
  node,
  depth,
  expanded,
  onToggle,
  activePath,
  onSelect
}: {
  node: KeywordNode
  depth: number
  expanded: ReadonlySet<string>
  onToggle: (path: string) => void
  activePath: string
  onSelect: (path: string) => void
}) {
  const isExpanded = expanded.has(node.path)
  const hasChildren = node.children.length > 0
  const active = activePath === node.path

  return (
    <>
      <div className="flex items-center" style={{ paddingLeft: depth * 12 }}>
        {hasChildren ? (
          <button
            type="button"
            aria-label={`${isExpanded ? "Collapse" : "Expand"} keyword ${node.name}`}
            aria-expanded={isExpanded}
            className="ml-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            onClick={() => onToggle(node.path)}
          >
            <ChevronRight aria-hidden className={cn("h-3 w-3 transition-transform", isExpanded && "rotate-90")} />
          </button>
        ) : (
          <span aria-hidden className="ml-1.5 h-5 w-5 shrink-0" />
        )}
        <button
          type="button"
          title={node.path}
          onClick={() => onSelect(node.path)}
          className={cn(
            "flex h-11 min-w-0 flex-1 items-center gap-2 pl-1 pr-3 text-left text-sm md:h-7 md:text-xs",
            "transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            active ? "bg-selection/20 text-foreground" : "text-muted-foreground"
          )}
          aria-current={active ? "true" : undefined}
        >
          <Tag aria-hidden className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{node.name}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">{node.count}</span>
        </button>
      </div>
      {isExpanded &&
        node.children.map(child => (
          <KeywordTreeRow
            key={child.path}
            node={child}
            depth={depth + 1}
            expanded={expanded}
            onToggle={onToggle}
            activePath={activePath}
            onSelect={onSelect}
          />
        ))}
    </>
  )
}

/**
 * PRD FR-META-003: "Option to permanently delete rejected files from disk."
 * Sits with the reject filter because that is where a cull ends — you flag the
 * misses, hide them, then get rid of them. Hidden when nothing is rejected so
 * the destructive action is never idly present.
 */
function DeleteRejectedButton() {
  // Count, not ids: a fresh array from the selector would re-render this on
  // every unrelated catalog change. The ids are read once, on click.
  const count = useAppStore(s => s.catalog.images.filter(img => img.flag === "reject").length)
  const [busy, setBusy] = useState(false)
  if (count === 0) return null

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={busy}
      className="self-start text-status-error hover:text-status-error"
      onClick={() => {
        setBusy(true)
        void confirmDeleteFromDisk(rejectedImageIds(), `${count} rejected photo${count === 1 ? "" : "s"}`).finally(
          () => setBusy(false)
        )
      }}
    >
      <Trash2 aria-hidden className="size-3!" />
      Delete {count} rejected…
    </Button>
  )
}

/** Left sidebar: catalog tree, collections, smart collections, keywords, filters (UID §7.1). */
export function CatalogSidebar() {
  const sidebarOpen = useAppStore(s => s.ui.sidebarOpen)
  const mobileOpen = useAppStore(s => s.ui.mobileSidebarOpen)
  const setMobileSidebarOpen = useAppStore(s => s.ui.setMobileSidebarOpen)
  const images = useAppStore(s => s.catalog.images)
  const collections = useAppStore(s => s.catalog.collections)
  const smartCollections = useAppStore(s => s.catalog.smartCollections)
  const filter = useAppStore(s => s.catalog.filter)
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)
  const setFilter = useAppStore(s => s.catalog.setFilter)
  const resetFilter = useAppStore(s => s.catalog.resetFilter)

  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState("")
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState("")

  const [smartDialogOpen, setSmartDialogOpen] = useState(false)
  const [smartName, setSmartName] = useState("")
  const [smartMatch, setSmartMatch] = useState<"all" | "any">("all")
  const [rules, setRules] = useState<RuleDraft[]>([{ field: "rating", op: "gte", value: "" }])

  const [expandedKeywords, setExpandedKeywords] = useState<ReadonlySet<string>>(new Set())
  const keywordTree = useMemo(() => buildKeywordTree(images), [images])

  // Drag-to-reorder (FR-CAT-003): one drag id per list.
  const [dragCollId, setDragCollId] = useState<string | null>(null)
  const [dragSmartId, setDragSmartId] = useState<string | null>(null)

  if (!sidebarOpen && !mobileOpen) return null

  const allPhotosActive = !filter.collectionId && !filter.smartCollectionId

  const commitCreate = () => {
    const name = newName.trim()
    if (name) {
      const id = useAppStore.getState().catalog.createCollection(name)
      useAppStore.getState().catalog.setFilter({ collectionId: id, smartCollectionId: null })
    }
    setNewName("")
    setCreating(false)
  }

  const commitRename = () => {
    const name = renameValue.trim()
    if (renamingId && name) {
      useAppStore.getState().catalog.renameCollection(renamingId, name)
    }
    setRenamingId(null)
  }

  /** Moves `dragId` to `targetId`'s slot and returns the new id order. */
  const reorderedIds = (ids: string[], dragId: string, targetId: string): string[] => {
    const from = ids.indexOf(dragId)
    const to = ids.indexOf(targetId)
    if (from < 0 || to < 0 || from === to) return ids
    const next = [...ids]
    next.splice(from, 1)
    next.splice(to, 0, dragId)
    return next
  }

  const createSmart = () => {
    const name = smartName.trim()
    const validRules: SmartRule[] = rules
      .filter(r => r.value.trim() !== "" || BOOLEAN_FIELDS.has(r.field))
      .map(r => ({
        field: r.field,
        op: r.op,
        value: coerceRuleValue(r.field, r.value || "true")
      }))
    if (!name || validRules.length === 0) return
    useAppStore.getState().catalog.createSmartCollection({
      id: uuid(),
      name,
      match: smartMatch,
      rules: validRules
    })
    setSmartDialogOpen(false)
    setSmartName("")
    setSmartMatch("all")
    setRules([{ field: "rating", op: "gte", value: "" }])
  }

  const updateRule = (index: number, updates: Partial<RuleDraft>) => {
    setRules(prev => prev.map((r, i) => (i === index ? { ...r, ...updates } : r)))
  }

  /** Apply a catalog/collection filter and, on mobile, close the drawer so the
   *  result is visible immediately. Filters (rating/labels) keep it open. */
  const navFilter = (updates: Partial<typeof filter>) => {
    setFilter(updates)
    if (mobileOpen) setMobileSidebarOpen(false)
  }

  const sidebarBody = (
    <div className="flex flex-col gap-4 py-3">
      {/* CATALOG */}
      <section>
        <SectionHeader title="Catalog" />
        <RowButton
          active={allPhotosActive}
          count={images.length}
          onClick={() => navFilter({ collectionId: null, smartCollectionId: null })}
        >
          <span className="inline-flex items-center gap-2">
            <Images aria-hidden className="h-3.5 w-3.5 shrink-0" />
            All Photos
          </span>
        </RowButton>
      </section>

      {/* COLLECTIONS */}
      <section>
        <SectionHeader
          title="Collections"
          action={
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5"
              aria-label="New collection"
              onClick={() => setCreating(true)}
            >
              <Plus aria-hidden className="size-3.5!" />
            </Button>
          }
        />
        {collections.length === 0 && !creating && (
          <p className="px-3 py-1 text-xs text-muted-foreground/70">No collections yet</p>
        )}
        {collections.map(c =>
          renamingId === c.id ? (
            <div key={c.id} className="px-2 py-0.5">
              <Input
                ref={focusOnMount}
                id="collection-rename-input"
                name="collection-rename-input"
                aria-label="Rename collection"
                className="h-7 text-xs"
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
              <ContextMenuTrigger asChild>
                <div
                  draggable
                  onDragStart={() => setDragCollId(c.id)}
                  onDragOver={e => {
                    if (dragCollId && dragCollId !== c.id) e.preventDefault()
                  }}
                  onDrop={e => {
                    e.preventDefault()
                    if (dragCollId) {
                      useAppStore.getState().catalog.reorderCollections(
                        reorderedIds(
                          collections.map(x => x.id),
                          dragCollId,
                          c.id
                        )
                      )
                    }
                    setDragCollId(null)
                  }}
                  onDragEnd={() => setDragCollId(null)}
                  className={cn("cursor-grab", dragCollId === c.id && "opacity-40")}
                >
                  <RowButton
                    active={filter.collectionId === c.id}
                    count={c.imageIds.length}
                    onClick={() => navFilter({ collectionId: c.id, smartCollectionId: null })}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Layers aria-hidden className="h-3.5 w-3.5 shrink-0" />
                      {c.name}
                    </span>
                  </RowButton>
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent className="w-52">
                <ContextMenuItem
                  onSelect={() => {
                    setRenameValue(c.name)
                    setRenamingId(c.id)
                  }}
                >
                  Rename
                </ContextMenuItem>
                {selectedCount > 0 && (
                  <ContextMenuItem
                    onSelect={() => {
                      const st = useAppStore.getState().catalog
                      st.addToCollection(st.selectedImageIds, c.id)
                    }}
                  >
                    Add {selectedCount} selected
                  </ContextMenuItem>
                )}
                <ContextMenuSeparator />
                <ContextMenuItem
                  className="text-status-error"
                  onSelect={() => {
                    if (window.confirm(`Delete collection “${c.name}”?`)) {
                      useAppStore.getState().catalog.deleteCollection(c.id)
                    }
                  }}
                >
                  Delete
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          )
        )}
        {creating && (
          <div className="px-2 py-0.5">
            <Input
              ref={focusOnMount}
              id="collection-new-name"
              name="collection-new-name"
              aria-label="New collection name"
              placeholder="Collection name"
              className="h-7 text-xs"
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

      {/* SMART COLLECTIONS */}
      <section>
        <SectionHeader
          title="Smart Collections"
          action={
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5"
              aria-label="New smart collection"
              onClick={() => setSmartDialogOpen(true)}
            >
              <Plus aria-hidden className="size-3.5!" />
            </Button>
          }
        />
        {smartCollections.length === 0 && (
          <p className="px-3 py-1 text-xs text-muted-foreground/70">No smart collections</p>
        )}
        {smartCollections.map(sc => (
          <ContextMenu key={sc.id}>
            <ContextMenuTrigger asChild>
              <div
                draggable
                onDragStart={() => setDragSmartId(sc.id)}
                onDragOver={e => {
                  if (dragSmartId && dragSmartId !== sc.id) e.preventDefault()
                }}
                onDrop={e => {
                  e.preventDefault()
                  if (dragSmartId) {
                    useAppStore.getState().catalog.reorderSmartCollections(
                      reorderedIds(
                        smartCollections.map(x => x.id),
                        dragSmartId,
                        sc.id
                      )
                    )
                  }
                  setDragSmartId(null)
                }}
                onDragEnd={() => setDragSmartId(null)}
                className={cn("cursor-grab", dragSmartId === sc.id && "opacity-40")}
              >
                <RowButton
                  active={filter.smartCollectionId === sc.id}
                  onClick={() => navFilter({ smartCollectionId: sc.id, collectionId: null })}
                >
                  <span className="inline-flex items-center gap-2">
                    <Sparkles aria-hidden className="h-3.5 w-3.5 shrink-0" />
                    {sc.name}
                  </span>
                </RowButton>
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-44">
              <ContextMenuItem
                className="text-status-error"
                onSelect={() => {
                  if (window.confirm(`Delete smart collection “${sc.name}”?`)) {
                    useAppStore.getState().catalog.deleteSmartCollection(sc.id)
                  }
                }}
              >
                Delete
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        ))}
      </section>

      {/* KEYWORDS (PRD FR-META-005) */}
      <section>
        <SectionHeader title="Keywords" />
        {keywordTree.length === 0 && <p className="px-3 py-1 text-xs text-muted-foreground/70">No keywords yet</p>}
        {keywordTree.map(node => (
          <KeywordTreeRow
            key={node.path}
            node={node}
            depth={0}
            expanded={expandedKeywords}
            onToggle={path =>
              setExpandedKeywords(prev => {
                const next = new Set(prev)
                if (next.has(path)) {
                  next.delete(path)
                } else {
                  next.add(path)
                }
                return next
              })
            }
            activePath={filter.search}
            onSelect={path => setFilter({ search: path })}
          />
        ))}
      </section>

      {/* FILTERS */}
      <section className="flex flex-col gap-3 px-3">
        <SectionHeader title="Filters" />
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Min rating</span>
          <RatingStars rating={filter.minRating as Rating} size="sm" onChange={r => setFilter({ minRating: r })} />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Labels</span>
          <div className="flex items-center gap-1.5" role="group" aria-label="Filter by color label">
            {LABEL_OPTIONS.map(label => {
              const active = filter.labels.includes(label)
              return (
                <button
                  key={label}
                  type="button"
                  aria-label={`Filter ${label} label`}
                  aria-pressed={active}
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                    active ? "bg-accent ring-1 ring-selection" : "hover:bg-accent"
                  )}
                  onClick={() =>
                    setFilter({
                      labels: active ? filter.labels.filter(l => l !== label) : [...filter.labels, label]
                    })
                  }
                >
                  <ColorLabelDot label={label} size={10} />
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Flag</span>
          <ToggleGroup
            type="multiple"
            size="sm"
            aria-label="Filter by flag"
            value={filter.flags}
            onValueChange={v => setFilter({ flags: v as Flag[] })}
          >
            <ToggleGroupItem value="pick" aria-label="Picked" className="h-6 px-1.5 text-xs">
              Pick
            </ToggleGroupItem>
            <ToggleGroupItem value="none" aria-label="Unflagged" className="h-6 px-1.5 text-xs">
              Unflagged
            </ToggleGroupItem>
            <ToggleGroupItem value="reject" aria-label="Rejected" className="h-6 px-1.5 text-xs">
              Reject
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">File type</span>
          <Select
            value={filter.fileType}
            onValueChange={v => setFilter({ fileType: v as "all" | "raw" | "non-raw" })}
          >
            <SelectTrigger aria-label="File type filter" className="h-7 w-28 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="raw">RAW</SelectItem>
              <SelectItem value="non-raw">Non-RAW</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="hide-rejected" className="text-xs text-muted-foreground">
            Hide rejected
          </Label>
          <Switch
            id="hide-rejected"
            checked={filter.hideRejected}
            onCheckedChange={v => setFilter({ hideRejected: v })}
          />
        </div>

        <DeleteRejectedButton />

        <Button variant="ghost" size="sm" className="self-start" onClick={() => resetFilter()}>
          <X aria-hidden className="size-3!" />
          Reset filters
        </Button>
      </section>
    </div>
  )

  return (
    <>
      {/* Desktop: a collapsible static column (collapse toggle lives in the
          navbar). Hidden entirely on mobile, where the drawer below takes over. */}
      {sidebarOpen && (
        <aside
          aria-label="Catalog sidebar"
          className="hidden w-60 shrink-0 flex-col overflow-y-auto border-r border-panel-border bg-panel md:flex"
        >
          {sidebarBody}
        </aside>
      )}

      {/* Mobile: a slide-in drawer with its own header + close, dismissed by the
          backdrop. Always starts closed (mobileSidebarOpen is never persisted). */}
      {mobileOpen && (
        <div className="md:hidden" role="dialog" aria-modal="true" aria-label="Catalog">
          <button
            type="button"
            aria-label="Close catalog"
            className="animate-fade-in fixed inset-0 z-299 bg-background/70 backdrop-blur-sm"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="animate-drawer-in fixed inset-y-0 left-0 z-300 flex w-[min(20rem,85vw)] flex-col border-r border-panel-border bg-panel shadow-xl">
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-panel-border px-4 pt-[env(safe-area-inset-top)]">
              <span className="text-sm font-semibold text-foreground">Catalog</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close catalog"
                onClick={() => setMobileSidebarOpen(false)}
              >
                <X aria-hidden className="size-4!" />
              </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">{sidebarBody}</div>
          </aside>
        </div>
      )}

      {/* Smart collection creation dialog */}
      <Dialog open={smartDialogOpen} onOpenChange={setSmartDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Smart Collection</DialogTitle>
            <DialogDescription>Photos matching the rules below are included automatically.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Input
                id="smart-collection-name"
                name="smart-collection-name"
                aria-label="Smart collection name"
                placeholder="Name"
                className="h-8 flex-1 text-sm"
                value={smartName}
                onChange={e => setSmartName(e.target.value)}
              />
              <Select value={smartMatch} onValueChange={v => setSmartMatch(v as "all" | "any")}>
                <SelectTrigger aria-label="Match mode" className="h-8 w-28 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Match all</SelectItem>
                  <SelectItem value="any">Match any</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {rules.map((rule, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <Select value={rule.field} onValueChange={v => updateRule(i, { field: v as SmartRuleField })}>
                  <SelectTrigger aria-label={`Rule ${i + 1} field`} className="h-8 w-32 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RULE_FIELDS.map(f => (
                      <SelectItem key={f.value} value={f.value}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={rule.op} onValueChange={v => updateRule(i, { op: v as SmartRuleOp })}>
                  <SelectTrigger aria-label={`Rule ${i + 1} operator`} className="h-8 w-24 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RULE_OPS.map(o => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  id={`smart-rule-${i + 1}-value`}
                  name={`smart-rule-${i + 1}-value`}
                  aria-label={`Rule ${i + 1} value`}
                  placeholder={BOOLEAN_FIELDS.has(rule.field) ? "true / false" : "Value"}
                  className="h-8 flex-1 text-xs"
                  value={rule.value}
                  onChange={e => updateRule(i, { value: e.target.value })}
                />
              </div>
            ))}
            {rules.length < 3 && (
              <Button
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() => setRules(prev => [...prev, { field: "rating", op: "gte", value: "" }])}
              >
                <FolderPlus aria-hidden className="size-3.5!" />
                Add rule
              </Button>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSmartDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createSmart} disabled={!smartName.trim()}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
