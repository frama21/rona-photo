import { useMemo, useRef, useState } from "react"
import { ArrowUp } from "lucide-react"
import { Button } from "@/shared/components/ui"
import { useVariableRange } from "@/shared/hooks"
import { useT } from "@/shared/i18n"
import { CHANGELOG_RAW, RELEASE_ESTIMATE } from "../../constants"
import { parseChangelog } from "../../helpers"
import { ReleaseCard } from "./ReleaseCard"

/** Settings ▸ Changelog: CHANGELOG.md as a timeline, newest first; only the releases near the viewport are mounted. */
export default function ChangelogSection() {
  const t = useT()
  const releases = useMemo(() => parseChangelog(CHANGELOG_RAW), [])
  const scrollRef = useRef<HTMLElement>(null)
  const [scrolled, setScrolled] = useState(false)
  const { items, totalSize, measureRef } = useVariableRange({
    scrollRef,
    count: releases.length,
    estimate: () => RELEASE_ESTIMATE
  })
  // The first release that is not [Unreleased] is the latest published one.
  const latestIndex = releases.findIndex(r => r.date !== null)

  return (
    <div className="relative min-h-0 flex-1" lang="en">
      <section
        ref={scrollRef}
        // A scroll area must be reachable by keyboard (WCAG 2.1.1).
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0} // NOSONAR: a scrollable region has to take focus so the keyboard can scroll it
        aria-label={t("settings.changelog.region")}
        onScroll={e => setScrolled(e.currentTarget.scrollTop > 240)}
        className="focus-inset h-full overflow-y-auto overscroll-contain rounded-md p-1 pr-3"
      >
        <div className="relative w-full" style={{ height: totalSize }}>
          {items.map(({ index, start }) => (
            <div
              key={releases[index].version}
              ref={measureRef(index)}
              className="absolute inset-x-0 top-0"
              style={{ transform: `translateY(${start}px)` }}
            >
              <ReleaseCard release={releases[index]} latest={index === latestIndex} />
            </div>
          ))}
        </div>
      </section>
      {scrolled && (
        <Button
          variant="outlined"
          size="small"
          className="animate-fade-in absolute right-5 bottom-3 shadow-md"
          onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <ArrowUp aria-hidden="true" />
          {t("settings.changelog.top")}
        </Button>
      )}
    </div>
  )
}
