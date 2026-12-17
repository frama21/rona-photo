/** Settings > Changelog: inline text, bullets, a release card and the virtualised timeline. */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { installFakeObservers } from "@/test/fake-scroller"
import { unstubAllGlobals } from "@/test/globals"
import { CHANGELOG_RAW } from "../../../constants"
import { BulletList } from "../../../components/changelog/BulletList"
import ChangelogSection from "../../../components/changelog/ChangelogSection"
import { InlineText } from "../../../components/changelog/InlineText"
import { ReleaseCard } from "../../../components/changelog/ReleaseCard"
import type { Bullet, Inline, Release } from "../../../types"

afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

const text = (t: string): Inline => ({ kind: "text", text: t })

describe("InlineText", () => {
  it("renders text, code, bold and italic as elements", () => {
    const nodes: Inline[] = [
      text("plain "),
      { kind: "code", text: "bun test" },
      text(" "),
      { kind: "bold", children: [text("strong"), { kind: "italic", children: [text("both")] }] }
    ]
    const { container } = render(<InlineText nodes={nodes} />)
    expect(container.querySelector("code")?.textContent).toBe("bun test")
    expect(container.querySelector("strong")?.textContent).toBe("strongboth")
    expect(container.querySelector("strong em")?.textContent).toBe("both")
    expect(container.textContent).toBe("plain bun test strongboth")
  })

  it("makes a safe link open in a new tab, and an unsafe one plain text", () => {
    render(
      <InlineText
        nodes={[
          { kind: "link", href: "https://x.dev/a", children: [text("good")] },
          text(" / "),
          { kind: "link", href: null, children: [text("bad")] }
        ]}
      />
    )
    const link = screen.getByRole("link", { name: "good" })
    expect(link.getAttribute("href")).toBe("https://x.dev/a")
    expect(link.getAttribute("target")).toBe("_blank")
    expect(link.getAttribute("rel")).toBe("noreferrer noopener")
    expect(screen.queryByRole("link", { name: "bad" })).toBeNull()
    expect(screen.getByText(/bad/)).toBeInTheDocument()
  })
})

describe("BulletList", () => {
  const bullets: Bullet[] = [
    { inline: [text("first")], children: [{ inline: [text("nested")], children: [] }] },
    { inline: [text("second")], children: [] }
  ]

  it("lists bullets with their nested bullets", () => {
    render(<BulletList bullets={bullets} />)
    const lists = screen.getAllByRole("list")
    expect(lists).toHaveLength(2)
    expect(screen.getAllByRole("listitem")).toHaveLength(3)
    expect(lists[0]!.className).toContain("space-y-1.5")
    expect(lists[1]!.className).toContain("mt-1") // the nested list is tighter
    expect(lists[1]!.textContent).toBe("nested")
  })
})

describe("ReleaseCard", () => {
  const release: Release = {
    version: "1.2.0",
    date: "2026-03-04",
    intro: [text("A short intro.")],
    groups: [
      { title: "Added", bullets: [{ inline: [text("a thing")], children: [] }] },
      { title: "Removed", bullets: [{ inline: [text("an old thing")], children: [] }] }
    ]
  }

  it("shows version, date, Latest badge, intro and groups with their labels", () => {
    const { container } = render(<ReleaseCard release={release} latest />)
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("v1.2.0")
    expect(container.querySelector("time")?.getAttribute("datetime")).toBe("2026-03-04")
    expect(container.querySelector("time")?.textContent).toBe("Mar 4, 2026")
    expect(screen.getByText("Latest")).toBeInTheDocument()
    expect(screen.getByText("A short intro.")).toBeInTheDocument()
    expect(screen.getAllByRole("heading", { level: 4 }).map(h => h.textContent)).toEqual(["Added", "Removed"])
    expect(screen.getByRole("heading", { name: "Removed" }).className).toContain("text-muted-foreground") // fallback style
  })

  it("has no badge or intro for an older release", () => {
    render(<ReleaseCard release={{ ...release, intro: [] }} latest={false} />)
    expect(screen.queryByText("Latest")).toBeNull()
    expect(screen.queryByText("A short intro.")).toBeNull()
  })

  it("calls an undated release Unreleased, without a date or Latest badge", () => {
    const { container } = render(<ReleaseCard release={{ ...release, date: null }} latest />)
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Unreleased")
    expect(container.querySelector("time")).toBeNull()
    expect(screen.queryByText("Latest")).toBeNull()
  })
})

describe("ChangelogSection", () => {
  it("mounts only the first releases of CHANGELOG.md as a keyboard-reachable region", () => {
    const observers = installFakeObservers()
    render(<ChangelogSection />)
    const region = screen.getByRole("region", { name: "Release notes" })
    expect(region.getAttribute("tabindex")).toBe("0")
    expect(region.querySelectorAll("article")).toHaveLength(0) // no viewport size known yet
    Object.defineProperty(region, "clientHeight", { configurable: true, value: 600 })
    act(() => observers.fireResize(region))
    const cards = region.querySelectorAll("article")
    expect(cards.length).toBeGreaterThan(0)
    expect(cards.length).toBeLessThan(CHANGELOG_RAW.split("\n## [").length - 1) // virtualised: not every release
    // The first card is whatever heads CHANGELOG.md: "Unreleased" between releases, the new version right after one.
    const newest = /^## \[([^\]]+)\]/m.exec(CHANGELOG_RAW)![1]
    expect(cards[0]!.querySelector("h3")?.textContent).toContain(newest)
    expect(region.textContent).toContain("Latest") // the newest published release is flagged
    expect(screen.queryByRole("button", { name: "Back to top" })).toBeNull()
  })

  it("offers Back to top once scrolled past 240px and scrolls to the top with it", () => {
    installFakeObservers()
    render(<ChangelogSection />)
    const region = screen.getByRole("region", { name: "Release notes" })
    const scrollTo = vi.fn()
    region.scrollTo = scrollTo as unknown as typeof region.scrollTo
    Object.defineProperty(region, "scrollTop", { configurable: true, value: 500 })
    fireEvent.scroll(region)
    fireEvent.click(screen.getByRole("button", { name: "Back to top" }))
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" })
    Object.defineProperty(region, "scrollTop", { configurable: true, value: 10 })
    act(() => void fireEvent.scroll(region))
    expect(screen.queryByRole("button", { name: "Back to top" })).toBeNull()
  })
})
