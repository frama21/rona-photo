import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import { SuiteAppMark } from "./suite-app-mark"
import { SUITE_APPS } from "./constants/suite-apps.constant"
import type { SuiteAppId } from "./types/suite-apps.types"

/**
 * Moves between the suite's apps from the top bar (design system: SuiteSwitcher). The other apps are links that open in
 * a new tab (every app has its own origin, so folder access does not carry over); the current one is marked
 * `aria-current="page"` on `surface-3`, never with the accent. On a narrow bar only the marks show.
 */
export function SuiteSwitcher({ current, className }: Readonly<{ current: SuiteAppId; className?: string }>) {
  const t = useT()
  return (
    <nav
      aria-label={t("common.suite.label")}
      className={cn("inline-flex gap-0.5 rounded-md border border-border bg-surface-2 p-0.5", className)}
    >
      {SUITE_APPS.map(app => {
        const here = app.id === current
        const content = (
          <>
            <SuiteAppMark app={app.id} />
            <span className="hidden whitespace-nowrap xl:inline">{t(app.jobKey)}</span>
          </>
        )
        const base =
          "inline-flex h-7 items-center gap-2 rounded-md px-2 text-[13px] font-medium no-underline transition-colors duration-(--dur-fast) focus-visible:outline-none"
        // The app you are in is a marker, not a link; the others open in a new tab.
        return here ? (
          <span
            key={app.id}
            aria-current="page"
            title={t("common.suite.this-app", { name: app.name })}
            className={cn(base, "cursor-default bg-surface-3 text-foreground")}
          >
            {content}
          </span>
        ) : (
          <a
            key={app.id}
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            title={t("common.suite.open-other", { name: app.name })}
            className={cn(
              base,
              "text-muted-foreground pointer-fine:hover:bg-surface-1 pointer-fine:hover:text-foreground"
            )}
          >
            {content}
          </a>
        )
      })}
    </nav>
  )
}
