import { describe, it, expect, vi, afterEach } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { setLocale } from "@/shared/i18n"
import { NumberField } from "@/shared/components/ui/number-field"

afterEach(async () => {
  await act(() => setLocale("en"))
})

describe("NumberField decimal separators (SRS-I18-009)", () => {
  it("shows the active locale's separator and accepts both . and ,", async () => {
    await act(() => setLocale("id"))
    const onValueCommit = vi.fn()
    render(
      <NumberField
        aria-label="Exposure"
        value={0.5}
        min={-5}
        max={5}
        step={0.01}
        decimals={2}
        onValueCommit={onValueCommit}
      />
    )
    const input = screen.getByLabelText("Exposure") as HTMLInputElement
    expect(input.value).toBe("0,50")

    fireEvent.change(input, { target: { value: "1,25" } })
    fireEvent.keyDown(input, { key: "Enter" })
    expect(onValueCommit).toHaveBeenLastCalledWith(1.25)
    fireEvent.change(input, { target: { value: "0.75" } })
    fireEvent.keyDown(input, { key: "Enter" })
    expect(onValueCommit).toHaveBeenLastCalledWith(0.75)
  })
})
