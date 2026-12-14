import { ScrollArea } from "@/shared/components/ui"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { GROUPS } from "../constants"
import { useShortcutCapture } from "../hooks"
import { ShortcutRow } from "./ShortcutRow"

/**
 * Every shortcut by group (design guide ShortcutHelp, grouped guide): a group title with a line under it, rows split by
 * a thin line. Listens for the new key while one is being rebound.
 */
export function ShortcutList({ className }: Readonly<{ className?: string }>) {
  const t = useT()
  useShortcutCapture()
  return (
    <ScrollArea className={cn("-mr-3 max-h-[60dvh] pr-3", className)}>
      <div className="space-y-6">
        {GROUPS.map(group => (
          <section key={group.titleKey} aria-label={t(group.titleKey)}>
            <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
              {t(group.titleKey)}
            </h3>
            <ul>
              {group.actions.map(action => (
                <ShortcutRow key={action} action={action} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </ScrollArea>
  )
}
