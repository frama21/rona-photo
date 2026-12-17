import { describe, expect, it } from "bun:test"
import { en } from "@/app/i18n/catalogues/en"
import { id } from "@/app/i18n/catalogues/id"

/** The orchestrator merges every `locales/{en,id}.ts` part found by glob (ADR-0020). */
describe("message catalogue parts", () => {
  const parts = {
    en: import.meta.glob<Record<string, string>>("/src/**/locales/en.ts", { eager: true, import: "en" }),
    id: import.meta.glob<Record<string, string>>("/src/**/locales/id.ts", { eager: true, import: "id" })
  }

  it("has one en and one id part per folder", () => {
    const folder = (f: string): string => f.replace(/\/(en|id)\.ts$/, "")
    expect(Object.keys(parts.en).map(folder).sort()).toEqual(Object.keys(parts.id).map(folder).sort())
  })

  it("declares no key twice: the merged size is the sum of the parts", () => {
    for (const [locale, catalogue] of [
      ["en", en],
      ["id", id]
    ] as const)
      expect(Object.keys(catalogue)).toHaveLength(
        Object.values(parts[locale]).reduce((n, p) => n + Object.keys(p).length, 0)
      )
  })

  it("has the same keys in en and id", () => {
    expect(Object.keys(id).sort()).toEqual(Object.keys(en).sort())
  })
})
