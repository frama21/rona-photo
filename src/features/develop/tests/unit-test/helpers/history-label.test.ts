/** History entries are stored in English and translated when shown: qualifiers, phrases and the values that follow. */
import { describe, expect, it } from "bun:test"
import { t } from "@/shared/i18n"
import { historyLabelText } from "../../../helpers"

describe("historyLabelText", () => {
  it("translates a whole known label", () => {
    expect(historyLabelText(t, "Auto Enhance")).toBe(t("develop.history-label.auto-enhance"))
  })

  it("translates the phrase and keeps what the user typed after it", () => {
    expect(historyLabelText(t, "Snapshot Holiday 2026")).toBe(
      `${t("develop.history-label.snapshot")} Holiday 2026`
    )
  })

  it("translates the On/Off a phrase ends with", () => {
    expect(historyLabelText(t, "Defringe On")).toBe(
      `${t("develop.optics-panel.defringe")} ${t("develop.history-label.on")}`
    )
    expect(historyLabelText(t, "Defringe Off")).toBe(
      `${t("develop.optics-panel.defringe")} ${t("develop.label.off")}`
    )
  })

  it("puts the translated qualifier before the translated phrase", () => {
    expect(historyLabelText(t, "Reset Profile")).toBe(`${t("common.reset")} ${t("develop.profile.label")}`)
  })

  it("translates a leading qualifier in front of an unknown remainder, and leaves an unknown label alone", () => {
    expect(historyLabelText(t, "Mask 12 strokes")).toBe(`${t("develop.history-label.mask")} 12 strokes`)
    expect(historyLabelText(t, "Something else")).toBe("Something else")
  })
})
