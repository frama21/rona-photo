import { describe, it, expect, afterEach } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useRovingFocus } from "@/shared/components/a11y"

afterEach(cleanup)

function Bar({
  orientation = "vertical",
  loop = true
}: {
  orientation?: "horizontal" | "vertical"
  loop?: boolean
}) {
  const roving = useRovingFocus<HTMLDivElement>({ orientation, loop })
  return (
    <div role="toolbar" aria-label="Tools" {...roving}>
      <button data-roving-item>A</button>
      <button data-roving-item>B</button>
      <button data-roving-item disabled>
        C
      </button>
      <button data-roving-item>D</button>
    </div>
  )
}
const btn = (n: string) => screen.getByRole("button", { name: n })

describe("useRovingFocus", () => {
  it("leaves exactly one item in the tab order", () => {
    render(<Bar />)
    expect([btn("A"), btn("B"), btn("D")].map(b => b.tabIndex)).toEqual([0, -1, -1])
  })

  it("arrows move focus (skipping disabled), and the focused item becomes the tab stop", () => {
    render(<Bar />)
    btn("A").focus()
    fireEvent.keyDown(btn("A"), { key: "ArrowDown" })
    expect(btn("B")).toHaveFocus()
    fireEvent.keyDown(btn("B"), { key: "ArrowDown" })
    expect(btn("D")).toHaveFocus()
    expect([btn("A"), btn("B"), btn("D")].map(b => b.tabIndex)).toEqual([-1, -1, 0])
  })

  it("wraps around, and Home/End jump", () => {
    render(<Bar />)
    btn("D").focus()
    fireEvent.keyDown(btn("D"), { key: "ArrowDown" })
    expect(btn("A")).toHaveFocus()
    fireEvent.keyDown(btn("A"), { key: "ArrowUp" })
    expect(btn("D")).toHaveFocus()
    fireEvent.keyDown(btn("D"), { key: "Home" })
    expect(btn("A")).toHaveFocus()
    fireEvent.keyDown(btn("A"), { key: "End" })
    expect(btn("D")).toHaveFocus()
  })

  it("does not wrap when loop is off, and ignores the other axis", () => {
    render(<Bar loop={false} />)
    btn("D").focus()
    fireEvent.keyDown(btn("D"), { key: "ArrowDown" })
    expect(btn("D")).toHaveFocus()
    fireEvent.keyDown(btn("D"), { key: "ArrowRight" })
    expect(btn("D")).toHaveFocus()
  })
})

describe("useRovingFocus defaults", () => {
  it("is horizontal and wraps when called without options", () => {
    function Default() {
      const roving = useRovingFocus<HTMLDivElement>()
      return (
        <div role="toolbar" aria-label="Plain" {...roving}>
          <button data-roving-item>X</button>
          <button data-roving-item>Y</button>
        </div>
      )
    }
    render(<Default />)
    btn("X").focus()
    fireEvent.keyDown(btn("X"), { key: "ArrowRight" })
    expect(btn("Y")).toHaveFocus()
    fireEvent.keyDown(btn("Y"), { key: "ArrowRight" })
    expect(btn("X")).toHaveFocus()
    fireEvent.keyDown(btn("X"), { key: "ArrowDown" })
    expect(btn("X")).toHaveFocus()
  })
})
