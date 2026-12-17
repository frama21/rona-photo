import { describe, it, expect, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { formatMessage } from "@/shared/i18n/helpers/format.helpers"
import { pseudo } from "@/shared/i18n/pseudo"
import { detectLocale, getLocale, setLocale, t, translateIn } from "@/shared/i18n/services/runtime.service"
import { en } from "@/app/i18n/catalogues/en"
import { id } from "@/app/i18n/catalogues/id"

afterEach(() => setLocale("en"))

describe("formatMessage", () => {
  it("interpolates params and leaves unknown placeholders visible", () => {
    expect(formatMessage("Hello {name}", { name: "Ayu" })).toBe("Hello Ayu")
    expect(formatMessage("Hello {name}")).toBe("Hello {name}")
  })

  it("plural: one/other, #, exact =0, and per-locale rules", () => {
    const m = "{count, plural, =0 {No photos} one {# photo} other {# photos}}"
    expect(formatMessage(m, { count: 0 })).toBe("No photos")
    expect(formatMessage(m, { count: 1 })).toBe("1 photo")
    expect(formatMessage(m, { count: 1200 })).toBe("1,200 photos")
    // Indonesian has a single plural category: `other` for every n
    expect(formatMessage("{count, plural, other {# foto}}", { count: 1 }, "id")).toBe("1 foto")
  })

  it("supports params inside plural arms and text around the plural", () => {
    expect(
      formatMessage("Imported {count, plural, one {# photo} other {# photos}} into {folder}", {
        count: 2,
        folder: "A"
      })
    ).toBe("Imported 2 photos into A")
  })

  it("never throws on malformed messages", () => {
    expect(formatMessage("broken {oops")).toBe("broken {oops")
  })
})

describe("pseudo-locale (SRS-I18-006)", () => {
  it("accents letters, pads by ~40 % and keeps placeholders and plural syntax intact", () => {
    const out = pseudo("Import {count, plural, one {# photo} other {# photos}} now")
    expect(out).toContain("{count, plural, one {")
    expect(out).toContain("ó") // accented
    expect(out).toMatch(/·{8,}\]$/) // padding grows with the copy
    expect(pseudo("Hi {name}")).toContain("{name}")
  })
})

describe("runtime", () => {
  it("detects Indonesian only when the first supported language is id", () => {
    expect(detectLocale(["id-ID", "en"])).toBe("id")
    expect(detectLocale(["fr", "id"])).toBe("id") // first *supported* language
    expect(detectLocale(["en-US", "id"])).toBe("en")
    expect(detectLocale([])).toBe("en")
  })

  it("starts in English in a runtime that names no languages (bun's navigator)", () => {
    stubGlobal("navigator", {})
    expect(detectLocale()).toBe("en")
    unstubAllGlobals()
  })

  it("switches language without reload: t follows, <html lang> follows", async () => {
    expect(t("language.label")).toBe("Language")
    await setLocale("id")
    expect(getLocale()).toBe("id")
    expect(t("language.label")).toBe("Bahasa")
    expect(document.documentElement.lang).toBe("id")
    await setLocale("en")
    expect(document.documentElement.lang).toBe("en")
  })

  it("falls back to English, then to the key, for a missing string", async () => {
    // @ts-expect-error a key that does not exist
    expect(t("no.such.key")).toBe("no.such.key")
  })

  it("pseudo locale transforms English", async () => {
    await setLocale("pseudo")
    expect(t("language.label")).toMatch(/^\[Láñgúágé·+\]$/)
  })
})

describe("catalogue completeness (SRS-I18-005)", () => {
  it("id has exactly the keys of en", () => {
    expect(Object.keys(id).sort()).toEqual(Object.keys(en).sort())
  })
})

describe("translateIn (what useT binds)", () => {
  it("translates in the given language whatever is active, so useT's function depends on it", async () => {
    await setLocale("id")
    expect(translateIn("en", "common.settings")).toBe(en["common.settings"])
    expect(translateIn("id", "common.settings")).toBe(id["common.settings"])
    expect(t("common.settings")).toBe(id["common.settings"])
  })
})
