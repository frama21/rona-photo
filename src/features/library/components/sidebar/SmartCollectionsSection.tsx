import { useState } from "react"
import { FolderPlus, Plus, FolderCog } from "lucide-react"
import {
  builtinSmartKey,
  type SmartCollection,
  type SmartRule,
  type SmartRuleField,
  type SmartRuleOp
} from "@/shared/entities/project-db"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helpers"
import { uuid } from "@/shared/helpers/uuid.helpers"
import {
  Button,
  confirmDialog,
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  IconTooltip
} from "@/shared/components/ui"
import { moveDirectionForKey, reorderedIds } from "../../helpers/reorder.helpers"
import { moveCollection } from "../../helpers/move-actions.helpers"
import { MoveMenuItems } from "./MoveMenuItems"
import { coerceRuleValue } from "../../helpers/smart-rules.helpers"
import { BOOLEAN_FIELDS, RULE_FIELDS, RULE_OPS } from "@/features/library/constants/smart-rules.constants"
import type { RuleDraft } from "@/features/library/types/smart-rules.types"
import { RowButton, SectionHeader } from "./Parts"
import { useT } from "@/shared/i18n"
import { NEW_RULE } from "./constants/smart-collections-section.constants"

/** SMART COLLECTIONS: rule-based collections, with the "New Smart Collection" dialog. */
export function SmartCollectionsSection({
  activeSmartId,
  onFilter
}: Readonly<{
  activeSmartId: string | null
  onFilter: (updates: { smartCollectionId: string; collectionId: null }) => void
}>) {
  const t = useT()

  const smartCollections = useAppStore(s => s.catalog.smartCollections)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [name, setName] = useState("")
  const [match, setMatch] = useState<"all" | "any">("all")
  const [rules, setRules] = useState<RuleDraft[]>([NEW_RULE])
  const [dragId, setDragId] = useState<string | null>(null)

  /**
   * The display name: built-in collections are stored in English and shown translated.
   * @param sc - The smart collection.
   * @returns The name to show.
   */
  const smartName = (sc: SmartCollection): string => {
    const key = builtinSmartKey(sc)
    return key ? t(`library.smart-builtin.${key}`) : sc.name
  }

  /**
   * Changes one draft rule.
   * @param index - The rule's index.
   * @param updates - The changes.
   */
  const updateRule = (index: number, updates: Partial<RuleDraft>) => {
    setRules(prev => prev.map((r, i) => (i === index ? { ...r, ...updates } : r)))
  }

  /** Creates the smart collection from the valid draft rules. */
  const create = () => {
    const trimmed = name.trim()
    const validRules: SmartRule[] = rules
      .filter(r => r.value.trim() !== "" || BOOLEAN_FIELDS.has(r.field))
      .map(r => ({ field: r.field, op: r.op, value: coerceRuleValue(r.field, r.value || "true") }))
    if (!trimmed || validRules.length === 0) return
    useAppStore.getState().catalog.createSmartCollection({ id: uuid(), name: trimmed, match, rules: validRules })
    setDialogOpen(false)
    setName("")
    setMatch("all")
    setRules([NEW_RULE])
  }

  return (
    <>
      <section>
        <SectionHeader
          title={t("common.smart-collections")}
          action={
            <IconTooltip label={t("library.smart-collections-section.new-smart-collection")}>
              <Button
                variant="text"
                size="small"
                className="size-6 pointer-coarse:size-11"
                label={t("library.smart-collections-section.new-smart-collection")}
                onClick={() => setDialogOpen(true)}
                icon={<Plus aria-hidden className="size-3.5!" />}
              />
            </IconTooltip>
          }
        />
        {smartCollections.length === 0 && (
          <p className="px-4 py-1 text-xs text-muted-foreground">
            {t("library.smart-collections-section.no-smart-collections")}
          </p>
        )}
        {smartCollections.map((sc, i) => (
          <ContextMenu key={sc.id}>
            <ContextMenuTrigger
              render={
                <div
                  draggable
                  onDragStart={() => setDragId(sc.id)}
                  onDragOver={e => {
                    if (dragId && dragId !== sc.id) e.preventDefault()
                  }}
                  onDrop={e => {
                    e.preventDefault()
                    if (dragId) {
                      useAppStore.getState().catalog.reorderSmartCollections(
                        reorderedIds(
                          smartCollections.map(x => x.id),
                          dragId,
                          sc.id
                        )
                      )
                    }
                    setDragId(null)
                  }}
                  onDragEnd={() => setDragId(null)}
                  className={cn("cursor-grab", dragId === sc.id && "opacity-40")}
                >
                  <RowButton
                    onKeyDown={e => {
                      const dir = moveDirectionForKey(e)
                      if (!dir) return
                      e.preventDefault()
                      moveCollection("smart", sc.id, dir)
                    }}
                    active={activeSmartId === sc.id}
                    onClick={() => onFilter({ smartCollectionId: sc.id, collectionId: null })}
                  >
                    <span className="inline-flex items-center gap-2">
                      <FolderCog aria-hidden className="h-3.5 w-3.5 shrink-0" />
                      {smartName(sc)}
                    </span>
                  </RowButton>
                </div>
              }
            />
            <ContextMenuContent className="w-44">
              <MoveMenuItems
                onMove={dir => moveCollection("smart", sc.id, dir)}
                isFirst={i === 0}
                isLast={i === smartCollections.length - 1}
              />
              <ContextMenuItem
                className="text-status-error"
                onSelect={() => {
                  void confirmDialog({
                    title: t("library.smart-collections-section.confirm-delete", { name: smartName(sc) }),
                    description: t("library.smart-collections-section.confirm-delete-description"),
                    confirmLabel: t("common.delete"),
                    destructive: true
                  }).then(ok => ok && useAppStore.getState().catalog.deleteSmartCollection(sc.id))
                }}
              >
                {t("common.delete")}
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        ))}
      </section>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("library.smart-collections-section.new-smart-collection-2")}</DialogTitle>
            <DialogDescription>
              {t("library.smart-collections-section.photos-matching-the-rules")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Input
                id="smart-collection-name"
                name="smart-collection-name"
                aria-label={t("library.smart-collections-section.smart-collection-name")}
                placeholder={t("common.name")}
                className="h-8 flex-1 text-sm"
                value={name}
                onChange={e => setName(e.target.value)}
              />
              <Select value={match} onValueChange={v => setMatch(v as "all" | "any")}>
                <SelectTrigger
                  aria-label={t("library.smart-collections-section.match-mode")}
                  className="h-8 w-28 text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("library.smart-collections-section.match-all")}</SelectItem>
                  <SelectItem value="any">{t("library.smart-collections-section.match-any")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {rules.map((rule, i) => (
              <div
                key={i} // NOSONAR: rules are append-only and edited in place, so the index is their stable identity
                className="flex items-center gap-1.5"
              >
                <Select value={rule.field} onValueChange={v => updateRule(i, { field: v as SmartRuleField })}>
                  <SelectTrigger
                    aria-label={t("library.smart-collections-section.rule-field", { number: i + 1 })}
                    className="h-8 w-32 text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RULE_FIELDS.map(f => (
                      <SelectItem key={f.value} value={f.value}>
                        {t(f.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={rule.op} onValueChange={v => updateRule(i, { op: v as SmartRuleOp })}>
                  <SelectTrigger
                    aria-label={t("library.smart-collections-section.rule-operator", { number: i + 1 })}
                    className="h-8 w-24 text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RULE_OPS.map(o => (
                      <SelectItem key={o.value} value={o.value}>
                        {t(o.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  id={`smart-rule-${i + 1}-value`}
                  name={`smart-rule-${i + 1}-value`}
                  aria-label={t("library.smart-collections-section.rule-value", { number: i + 1 })}
                  placeholder={
                    BOOLEAN_FIELDS.has(rule.field)
                      ? t("library.smart-collections-section.true-false")
                      : t("library.smart-collections-section.value")
                  }
                  className="h-8 flex-1 text-xs"
                  value={rule.value}
                  onChange={e => updateRule(i, { value: e.target.value })}
                />
              </div>
            ))}
            {rules.length < 3 && (
              <Button
                variant="text"
                size="small"
                className="self-start"
                onClick={() => setRules(prev => [...prev, NEW_RULE])}
              >
                <FolderPlus aria-hidden className="size-3.5!" />
                {t("library.smart-collections-section.add-rule")}
              </Button>
            )}
          </div>
          <DialogFooter>
            <Button variant="text" size="regular" onClick={() => setDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="flat" color="accent" size="regular" onClick={create} disabled={!name.trim()}>
              {t("common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
