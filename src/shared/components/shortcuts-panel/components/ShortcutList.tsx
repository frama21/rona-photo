import { ScrollArea } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import { GROUPS } from "../constants/shortcuts-help.constant"
import { useShortcutCapture } from "../hooks/use-shortcut-capture.hook"
import { ShortcutRow } from "./ShortcutRow"

/** Every shortcut by group; listens for the new key while one is being rebound. */
export function ShortcutList({ className }: Readonly<{ className?: string }>) {
  const t = useT()
  useShortcutCapture()
  return (
    <ScrollArea className={cn("-mr-3 max-h-[60dvh] pr-3", className)}>
      <div className="space-y-5">
        {GROUPS.map(group => (
          <section key={group.titleKey} aria-label={t(group.titleKey)}>
            <h3 className="mb-2 text-xs font-semibold text-muted-foreground">{t(group.titleKey)}</h3>
            <ul className="space-y-1">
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
