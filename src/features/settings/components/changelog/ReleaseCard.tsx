import { useT } from "@/shared/i18n"
import { cn } from "@/shared/helpers/cn.helpers"
import { GROUP_LABEL_KEY, GROUP_STYLE, GROUP_STYLE_FALLBACK } from "../../constants/changelog.constants"
import { formatReleaseDate } from "../../helpers/changelog.helpers"
import type { Release } from "../../types/changelog.types"
import { BulletList } from "./BulletList"
import { InlineText } from "./InlineText"

/** One release on the timeline: a dot on the rail, "version, date", its intro and its groups. */
export function ReleaseCard({ release, latest }: { release: Release; latest: boolean }) {
  const t = useT()
  const unreleased = release.date === null
  return (
    <article className="relative pb-8 pl-7">
      <span aria-hidden="true" className="absolute top-2 bottom-0 left-[7px] w-px bg-panel-border" />
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-1.5 left-0 size-[15px] rounded-full border-2 border-background",
          latest || unreleased ? "bg-accent ring-4 ring-accent/20" : "bg-border"
        )}
      />
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="text-base font-semibold tracking-tight">
          {unreleased ? t("settings.changelog.unreleased") : `v${release.version}`}
        </h3>
        {release.date && (
          <time dateTime={release.date} className="text-xs text-muted-foreground">
            {formatReleaseDate(release.date)}
          </time>
        )}
        {latest && !unreleased && (
          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-on-soft">
            {t("settings.changelog.latest")}
          </span>
        )}
      </header>
      {release.intro.length > 0 && (
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          <InlineText nodes={release.intro} />
        </p>
      )}
      {release.groups.map(g => (
        <section key={g.title} className="mt-3">
          <h4
            className={cn(
              "mb-1.5 inline-block rounded-md px-2 py-0.5 text-xs font-semibold",
              GROUP_STYLE[g.title] ?? GROUP_STYLE_FALLBACK
            )}
          >
            {GROUP_LABEL_KEY[g.title] ? t(GROUP_LABEL_KEY[g.title]) : g.title}
          </h4>
          <BulletList bullets={g.bullets} />
        </section>
      ))}
    </article>
  )
}
