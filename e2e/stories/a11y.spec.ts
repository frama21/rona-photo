/** Every story, in both themes and both languages, has no critical or serious axe violation (SRS-UIK-005, TC-049). */
import { test, expect } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"

interface StoryEntry {
  id: string
  type: string
}

test("every story is axe-clean in both themes and both languages", async ({ page, request }) => {
  test.setTimeout(300_000)
  const index = (await (await request.get("/index.json")).json()) as { entries: Record<string, StoryEntry> }
  const stories = Object.values(index.entries).filter(e => e.type === "story")
  expect(stories.length).toBeGreaterThan(20)

  const failures: string[] = []
  for (const { id } of stories) {
    for (const theme of ["light", "dark"]) {
      for (const locale of ["en", "id"]) {
        await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=theme:${theme};locale:${locale}`)
        await page.locator("#storybook-root > *").first().waitFor()
        await page.waitForFunction(() =>
          document.getAnimations().every(
            // A scroll-driven animation (the scroll-fade edges) runs for as long as its scroller exists: it never settles.
            a =>
              a.timeline !== document.timeline ||
              a.effect?.getComputedTiming().iterations === Infinity ||
              a.playState !== "running"
          )
        )
        const { violations } = await new AxeBuilder({ page })
          .include("#storybook-root")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze()
        for (const v of violations.filter(v => v.impact === "critical" || v.impact === "serious"))
          failures.push(`${id} [${theme}/${locale}] ${v.id}: ${v.nodes[0]?.target.join(" ")}`)
      }
    }
  }
  expect(failures).toEqual([])
})
