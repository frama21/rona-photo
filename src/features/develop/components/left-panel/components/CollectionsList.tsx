import { builtinSmartKey, type SmartCollection } from "@/shared/entities/project-db"
import type { LucideIcon } from "lucide-react"
import { Images, Layers, FolderCog } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"

function RowButton(
  props: Readonly<{
    active: boolean
    icon: LucideIcon
    label: string
    onClick: () => void
  }>
): React.JSX.Element {
  const { active, icon: Icon, label, onClick } = props
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs transition-colors focus-inset focus-visible:outline-none",
        active
          ? "bg-selection/20 text-foreground"
          : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"
      )}
    >
      <Icon aria-hidden className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  )
}

function GroupLabel({ children }: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  return <p className="px-2 pb-0.5 pt-2 text-xs font-medium text-muted-foreground">{children}</p>
}

/**
 * Collections in the Develop left panel: selecting one filters the filmstrip
 * (and the Library grid) to that collection, so a photographer can develop
 * within a set without leaving Develop.
 */
export function CollectionsList(): React.JSX.Element {
  const t = useT()
  /**
   * A built-in smart collection's translated name; a user's own keeps its stored name.
   * @param sc - The smart collection.
   * @returns The name to show.
   */
  const builtinName = (sc: SmartCollection): string => {
    const key = builtinSmartKey(sc)
    return key ? t(`library.smart-builtin.${key}`) : sc.name
  }

  const collections = useAppStore(s => s.catalog.collections)
  const smartCollections = useAppStore(s => s.catalog.smartCollections)
  const filter = useAppStore(s => s.catalog.filter)
  const setFilter = useAppStore(s => s.catalog.setFilter)

  const allActive = !filter.collectionId && !filter.smartCollectionId

  return (
    <div className="px-2 py-1">
      <RowButton
        active={allActive}
        icon={Images}
        label={t("common.all-photos")}
        onClick={() => setFilter({ collectionId: null, smartCollectionId: null })}
      />
      {collections.length > 0 && <GroupLabel>{t("common.collections")}</GroupLabel>}
      {collections.map(c => (
        <RowButton
          key={c.id}
          active={filter.collectionId === c.id}
          icon={Layers}
          label={c.name}
          onClick={() => setFilter({ collectionId: c.id, smartCollectionId: null })}
        />
      ))}
      {smartCollections.length > 0 && <GroupLabel>{t("common.smart-collections")}</GroupLabel>}
      {smartCollections.map(sc => (
        <RowButton
          key={sc.id}
          active={filter.smartCollectionId === sc.id}
          icon={FolderCog}
          label={builtinName(sc)}
          onClick={() => setFilter({ smartCollectionId: sc.id, collectionId: null })}
        />
      ))}
    </div>
  )
}
