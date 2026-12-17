import { afterEach, describe, expect, it } from "bun:test"
import { cleanup, render } from "@testing-library/react"
import { SegmentedControl } from "@/shared/components/ui"

afterEach(cleanup)

const options = [
  { value: "heal", label: "Heal" },
  { value: "clone", label: "Clone" }
]

/**
 * The sliding background of the rendered control.
 * @param container - The render container.
 * @returns The thumb element.
 */
const thumbOf = (container: HTMLElement): HTMLElement => container.querySelector<HTMLElement>("[aria-hidden]")!

describe("SegmentedControl thumb", () => {
  it("is hidden while no option is chosen (Healing before a tool is armed)", () => {
    const { container } = render(
      <SegmentedControl label="Tool" options={options} value="none" onChange={() => {}} />
    )
    expect(thumbOf(container).style.opacity).toBe("0")
  })

  it("shows under the chosen option, without sliding in from the edge", async () => {
    const { container, rerender } = render(
      <SegmentedControl label="Tool" options={options} value="none" onChange={() => {}} />
    )
    rerender(<SegmentedControl label="Tool" options={options} value="clone" onChange={() => {}} />)
    const thumb = thumbOf(container)
    expect(thumb.style.opacity).toBe("")
    expect(thumb.style.transform).toMatch(/^translateX\(/)
    expect(thumb.style.transition).toBe("none") // jumps into place
    await new Promise(r => requestAnimationFrame(r))
    expect(thumb.style.transition).toBe("") // and slides again from the next frame on
  })
})
