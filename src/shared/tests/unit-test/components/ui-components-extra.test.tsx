/** Small UI parts: fields and boxes, rows and headers, fallbacks, the brand mark, selects, toasts, tooltips and dialogs. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { renderToString } from "react-dom/server"
import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  ChipTabs,
  CheckboxField,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  IconTooltip,
  Input,
  KeyValueList,
  KeyValueRow,
  ListGroup,
  ListRow,
  LookStrip,
  ModalFallback,
  NumberField,
  PanelFallback,
  PanelSectionHeader,
  RonaMark,
  RonaWordmark,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectionBar,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  confirmDialog,
  toast
} from "@/shared/components/ui"
import { ConfirmDialogGate } from "@/shared/components/ui/ConfirmDialogGate"
import { ConfirmDialogHost } from "@/shared/components/ui/ConfirmDialog"
import { FieldBox } from "@/shared/components/ui/FieldBox"
import { OuterIcons } from "@/shared/components/ui/OuterIcons"
import { RouteLoader } from "@/shared/components/ui/RouteLoader"
import { SelectionMark } from "@/shared/components/ui/SelectionMark"
import { SkipLink } from "@/shared/components/ui/SkipLink"
import { Toaster } from "@/shared/components/ui/Toast"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import { clippingRect } from "@/shared/components/ui/helpers"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services"

afterEach(() => {
  cleanup()
  unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Makes a layout size read `get()` on every element (the fake DOM has no layout; it may live on either prototype). */
function stubSize(prop: string, get: () => number): void {
  const root = document.documentElement
  for (const target of [Element.prototype, HTMLElement.prototype, Object.getPrototypeOf(root), root])
    stubGetter(target, prop, get)
}

/** A DOMRect for a stubbed `getBoundingClientRect` (the fake DOM has no layout). */
const rect = (l: number, t: number, r: number, b: number) =>
  ({
    left: l,
    top: t,
    right: r,
    bottom: b,
    width: r - l,
    height: b - t,
    x: l,
    y: t,
    toJSON: () => ({})
  }) as DOMRect

describe("Accordion", () => {
  it("reports every open item as a list when several may be open", () => {
    const onValueChange = vi.fn()
    render(
      <Accordion type="multiple" defaultValue={[]} onValueChange={onValueChange}>
        <AccordionItem value="a">
          <AccordionTrigger>First</AccordionTrigger>
          <AccordionContent>one</AccordionContent>
        </AccordionItem>
        <AccordionItem value="b">
          <AccordionTrigger>Second</AccordionTrigger>
          <AccordionContent>two</AccordionContent>
        </AccordionItem>
      </Accordion>
    )
    fireEvent.click(screen.getByRole("button", { name: "First" }))
    fireEvent.click(screen.getByRole("button", { name: "Second" }))
    expect(onValueChange.mock.calls).toEqual([[["a"]], [["a", "b"]]])
  })
})

describe("CheckboxField", () => {
  it("toggles from its label and is described by the sentence under it", () => {
    const onCheckedChange = vi.fn()
    render(
      <CheckboxField label="Write sidecars" description="Next to each photo" onCheckedChange={onCheckedChange} />
    )
    const box = screen.getByRole("checkbox", { name: "Write sidecars" })
    expect(box.getAttribute("aria-describedby")).not.toBeNull()
    expect(document.getElementById(box.getAttribute("aria-describedby")!)?.textContent).toBe("Next to each photo")
    fireEvent.click(screen.getByText("Write sidecars"))
    expect(onCheckedChange.mock.calls[0][0]).toBe(true)
  })

  it("has no description link without a description", () => {
    render(<CheckboxField label="Plain" />)
    expect(screen.getByRole("checkbox", { name: "Plain" }).getAttribute("aria-describedby")).toBeNull()
  })
})

describe("ChipTabs", () => {
  it("scrolls the row so the chosen chip stays 8 px inside its edge", () => {
    stubGetter(HTMLElement.prototype, "offsetLeft", function (this: HTMLElement) {
      return this.getAttribute("role") === "tab" ? Number(this.dataset.at ?? 0) : 0
    })
    const tabs = ["a", "b", "c"].map(v => ({ value: v, label: v.toUpperCase(), content: <p>{v}</p> }))
    const at = (v: string) => screen.getByRole("tab", { name: v.toUpperCase() })
    const Harness = () => {
      const [v, setV] = useState("a")
      return <ChipTabs aria-label="Sections" tabs={tabs} value={v} onValueChange={setV} />
    }
    // happy-dom has no layout: give the tabs a position and the row a width through the properties the effect reads
    stubGetter(HTMLElement.prototype, "offsetWidth", () => 100)
    stubSize("clientWidth", () => 150)
    const { container } = render(<Harness />)
    const list = screen.getByRole("tablist")
    ;["a", "b", "c"].forEach((v, i) => (at(v).dataset.at = String(i * 100)))
    fireEvent.click(at("c"))
    expect(list.scrollLeft).toBe(308 - 150)
    fireEvent.click(at("a"))
    expect(list.scrollLeft).toBe(0)
    expect(container.querySelector("[role=tabpanel]")?.textContent).toBe("a")
  })
})

describe("confirmDialog description and the lazy gate", () => {
  it("shows the description under the title of a confirmation", async () => {
    render(<ConfirmDialogHost />)
    const answer = confirmDialog({ title: "Replace it?", description: "The old file is overwritten." })
    expect((await screen.findByRole("dialog")).textContent).toContain("The old file is overwritten.")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await expect(answer).resolves.toBe(false)
  })

  it("renders nothing on the server, where no question can have been asked", () => {
    expect(renderToString(<ConfirmDialogGate />)).toBe("")
  })
})

describe("Dialog", () => {
  const Harness = ({ layout }: { layout?: "auto" | "center" }) => {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>opener</button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent layout={layout}>
            <DialogTitle>Title</DialogTitle>
            <DialogDescription>Body</DialogDescription>
            <button onClick={() => setOpen(false)}>done</button>
          </DialogContent>
        </Dialog>
      </>
    )
  }

  it("draws the sheet grabber for the auto layout and leaves it out for the centred one", () => {
    const { unmount } = render(<Harness />)
    fireEvent.click(screen.getByText("opener"))
    expect(screen.getByRole("dialog").querySelector("span.h-1")).not.toBeNull()
    unmount()
    render(<Harness layout="center" />)
    fireEvent.click(screen.getByText("opener"))
    expect(screen.getByRole("dialog").querySelector("span.h-1")).toBeNull()
  })

  it("moves focus inside when it opens and hands it back to the opener when it closes", async () => {
    render(<Harness />)
    const opener = screen.getByText("opener")
    opener.focus()
    fireEvent.click(opener)
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true)
    fireEvent.click(screen.getByText("done"))
    await waitFor(() => expect(document.activeElement === opener).toBe(true))
  })
})

describe("FieldBox, Input and OuterIcons markers", () => {
  it("FieldBox shows inner markers, a spinner while loading (instead of the right marker), or nothing", () => {
    const { container, rerender } = render(
      <FieldBox prependInner={<i data-testid="l" />} appendInner={<i data-testid="r" />}>
        <input aria-label="x" />
      </FieldBox>
    )
    expect(screen.getByTestId("l")).toBeInTheDocument()
    expect(screen.getByTestId("r")).toBeInTheDocument()
    rerender(
      <FieldBox appendInner={<i data-testid="r" />} loading disabled size="regular" className="mine">
        <input aria-label="x" />
      </FieldBox>
    )
    expect(screen.queryByTestId("r")).toBeNull()
    expect(container.firstElementChild?.className).toContain("opacity-50")
    expect(container.firstElementChild?.className).toContain("h-10")
    rerender(
      <FieldBox>
        <input aria-label="x" />
      </FieldBox>
    )
    expect(container.querySelectorAll("[aria-hidden]")).toHaveLength(0)
  })

  it("Input puts outside markers around the field, and an inner right marker inside its box", () => {
    const { container } = render(
      <Input aria-label="Path" prependIcon={<i data-testid="out-l" />} appendIcon={<i data-testid="out-r" />} />
    )
    expect(screen.getByTestId("out-l").closest("[aria-hidden]")).not.toBeNull()
    expect(screen.getByTestId("out-r").closest("[aria-hidden]")).not.toBeNull()
    expect(container.firstElementChild?.firstElementChild?.getAttribute("aria-hidden")).toBe("true")
    cleanup()
    render(<Input aria-label="Find" appendInnerIcon={<i data-testid="in-r" />} />)
    expect(screen.getByTestId("in-r").closest("[aria-hidden]")).not.toBeNull()
  })

  it("OuterIcons shows only the markers it is given", () => {
    const { container } = render(
      <OuterIcons className="x">
        <input aria-label="y" />
      </OuterIcons>
    )
    expect(container.querySelectorAll("[aria-hidden]")).toHaveLength(0)
  })

  it("NumberField shows inner markers inside its box, with loading", () => {
    render(
      <NumberField
        aria-label="Amount"
        value={3}
        min={0}
        max={10}
        step={1}
        prependInnerIcon={<i data-testid="p" />}
        appendInnerIcon={<i data-testid="a" />}
        loading
      />
    )
    expect(screen.getByTestId("p")).toBeInTheDocument()
    expect(screen.queryByTestId("a")).toBeNull()
    expect(screen.getByRole("textbox", { name: "Amount" }).getAttribute("aria-busy")).toBe("true")
    cleanup()
    render(
      <NumberField
        aria-label="Amount"
        value={3}
        min={0}
        max={10}
        step={1}
        appendInnerIcon={<i data-testid="a" />}
      />
    )
    expect(screen.getByTestId("a")).toBeInTheDocument()
  })
})

describe("KeyValueList, ListRow groups and PanelSectionHeader", () => {
  it("lists names and values, and says None for an empty value or a dash", () => {
    const { container } = render(
      <KeyValueList>
        <KeyValueRow label="Camera" value="X100V" />
        <KeyValueRow label="Lens" value="23 mm" title="Fixed lens" />
        <KeyValueRow label="ISO" value="—" />
        <KeyValueRow label="Flash" value="" />
        <KeyValueRow label="Notes" />
        <KeyValueRow label="Rating" value={null} />
      </KeyValueList>
    )
    const values = [...container.querySelectorAll("dd")]
    expect(values.map(v => v.textContent)).toEqual(["X100V", "23 mm", "None", "None", "None", "None"])
    expect(values[0].title).toBe("X100V")
    expect(values[1].title).toBe("Fixed lens")
    expect(values[2].title).toBe("")
  })

  it("ListGroup names its rows and shows a title only when it has one", () => {
    const { rerender } = render(
      <ListGroup title="Presets">
        <ListRow label="Warm" onSelect={() => {}} />
      </ListGroup>
    )
    const group = screen.getByRole("group", { name: "Presets" })
    expect(within(group).getByText("Presets")).toBeInTheDocument()
    expect(within(group).getAllByRole("listitem")).toHaveLength(1)
    rerender(
      <ListGroup>
        <ListRow label="Warm" onSelect={() => {}} />
      </ListGroup>
    )
    expect(screen.queryByText("Presets")).toBeNull()
  })

  it("PanelSectionHeader shows the title, and the icon, subtitle and trailing content when given", () => {
    const { container, rerender } = render(<PanelSectionHeader title="Basic" />)
    expect(container.querySelectorAll("[aria-hidden]")).toHaveLength(0)
    expect(screen.getByRole("banner").textContent).toBe("Basic")
    rerender(
      <PanelSectionHeader
        title="Basic"
        icon={<i data-testid="ic" />}
        subtitle="12 changes"
        trailing={<button>Reset</button>}
      />
    )
    expect(screen.getByTestId("ic").closest("[aria-hidden]")).not.toBeNull()
    expect(screen.getByText("12 changes")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Reset" })).toBeInTheDocument()
  })
})

describe("LookStrip", () => {
  const sizes = (scrollLeft: number) => {
    stubSize("scrollWidth", () => 500)
    stubSize("clientWidth", () => 200)
    stubSize("scrollLeft", () => scrollLeft)
  }
  const mask = () => (screen.getByRole("group", { name: "Looks" }) as HTMLElement).style.maskImage

  it("fades only the edge that still hides tiles, and follows the scroll", () => {
    sizes(0)
    render(
      <LookStrip label="Looks">
        <span>tile</span>
      </LookStrip>
    )
    expect(mask()).toContain("calc(100% - 24px)")
    expect(mask()).not.toContain("transparent, currentColor 24px")
    cleanup()
    sizes(300)
    render(
      <LookStrip label="Looks">
        <span>tile</span>
      </LookStrip>
    )
    expect(mask()).toContain("transparent, currentColor 24px")
    expect(mask()).not.toContain("calc(100% - 24px)")
    sizes(100)
    fireEvent.scroll(screen.getByRole("group", { name: "Looks" }))
    expect(mask()).toContain("transparent, currentColor 24px")
    expect(mask()).toContain("calc(100% - 24px)")
  })

  it("has no fade when every tile fits", () => {
    render(
      <LookStrip label="Looks">
        <span>tile</span>
      </LookStrip>
    )
    expect(mask()).toBe("")
  })
})

describe("fallbacks, brand and landmarks", () => {
  it("ModalFallback and RouteLoader announce loading", () => {
    render(<ModalFallback />)
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument()
    cleanup()
    render(<RouteLoader />)
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument()
    cleanup()
    render(<RouteLoader label="Opening Develop" className="extra" />)
    expect(screen.getByRole("status", { name: "Opening Develop" }).className).toContain("extra")
  })

  it("PanelFallback shows the asked number of rows and marks the region busy", () => {
    const { container, rerender } = render(<PanelFallback />)
    const region = screen.getByRole("status", { name: "Loading" })
    expect(region.getAttribute("aria-busy")).toBe("true")
    expect(container.querySelectorAll("output > *")).toHaveLength(3)
    rerender(<PanelFallback rows={5} className="mine" />)
    expect(container.querySelectorAll("output > *")).toHaveLength(5)
    expect(screen.getByRole("status").className).toContain("mine")
  })

  it("RonaMark uses the small cut under 32 px, and the mono or ember piece", () => {
    const small = render(<RonaMark size={20} mono pieceClassName="p" />)
    const smallPath = small.container.querySelector("path")?.getAttribute("d")
    expect(small.container.querySelector("circle")?.getAttribute("class")).toContain("fill-current")
    expect(small.container.querySelector("circle")?.getAttribute("class")).toContain("p")
    cleanup()
    const large = render(<RonaMark size={40} className="big" />)
    expect(large.container.querySelector("path")?.getAttribute("d")).not.toBe(smallPath)
    expect(large.container.querySelector("circle")?.getAttribute("class")).toContain("fill-brand-ember")
    expect(large.container.querySelector("svg")?.getAttribute("class")).toContain("big")
  })

  it("RonaWordmark is named RONA, or hidden when decorative", () => {
    render(<RonaWordmark height={20} />)
    expect(screen.getByRole("img", { name: "RONA" })).toBeInTheDocument()
    cleanup()
    const { container } = render(<RonaWordmark decorative className="c" />)
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true")
    expect(container.querySelector("svg")?.getAttribute("role")).toBeNull()
  })

  it("SelectionMark is a decorative dot, SkipLink jumps to the main content", () => {
    const { container } = render(<SelectionMark className="extra" />)
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true")
    expect(container.firstElementChild?.className).toContain("extra")
    cleanup()
    render(<SkipLink />)
    expect(screen.getByRole("link", { name: "Skip to main content" }).getAttribute("href")).toBe("#main-content")
  })
})

describe("SelectionBar", () => {
  it("counts the selection, clears it with the button, and offers the actions it is given", () => {
    const onCancel = vi.fn()
    render(
      <SelectionBar count={3} onCancel={onCancel}>
        <button>Export</button>
      </SelectionBar>
    )
    const bar = screen.getByRole("toolbar", { name: "Actions for the selection" })
    expect(bar.textContent).toContain("3 selected")
    expect(within(bar).getByRole("button", { name: "Export" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it("clears on Escape, unless the key was used already, a field has focus or a dialog is open", () => {
    const onCancel = vi.fn()
    render(
      <>
        <input aria-label="field" />
        <SelectionBar count={1} onCancel={onCancel} />
      </>
    )
    fireEvent.keyDown(document.body, { key: "Enter" })
    expect(onCancel).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByLabelText("field"), { key: "Escape" })
    expect(onCancel).not.toHaveBeenCalled()
    const used = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    used.preventDefault()
    act(() => void document.body.dispatchEvent(used))
    expect(onCancel).not.toHaveBeenCalled()
    const modal = document.createElement("div")
    modal.dataset.modal = "true"
    document.body.append(modal)
    fireEvent.keyDown(document.body, { key: "Escape" })
    expect(onCancel).not.toHaveBeenCalled()
    modal.remove()
    fireEvent.keyDown(document.body, { key: "Escape" })
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it("stops listening for Escape once it is gone", () => {
    const onCancel = vi.fn()
    const { unmount } = render(<SelectionBar count={1} onCancel={onCancel} />)
    unmount()
    fireEvent.keyDown(document.body, { key: "Escape" })
    expect(onCancel).not.toHaveBeenCalled()
  })
})

describe("Select", () => {
  const open = () => {
    const trigger = screen.getByRole("combobox")
    fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" })
    fireEvent.mouseDown(trigger, { button: 0 })
    fireEvent.click(trigger)
  }

  it("opens, lists the items, marks the chosen one, picks another and reports its value", async () => {
    const onValueChange = vi.fn()
    render(
      <Select value="auto" onValueChange={onValueChange}>
        <SelectTrigger
          aria-label="Backend"
          prependInnerIcon={<i data-testid="pi" />}
          appendInnerIcon={<i data-testid="ai" />}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">Auto-detect</SelectItem>
          <SelectItem value="webgl2">WebGL2</SelectItem>
          <SelectItem value="cpu" disabled>
            CPU
          </SelectItem>
        </SelectContent>
      </Select>
    )
    expect(screen.getByTestId("pi")).toBeInTheDocument()
    expect(screen.getByTestId("ai")).toBeInTheDocument()
    open()
    const option = await screen.findByRole("option", { name: "WebGL2" })
    expect(screen.getAllByRole("option")).toHaveLength(3)
    expect(screen.getByRole("option", { name: "Auto-detect" }).getAttribute("aria-selected")).toBe("true")
    fireEvent.pointerDown(option, { pointerType: "mouse", button: 0 })
    fireEvent.click(option)
    expect(onValueChange).toHaveBeenCalledWith("webgl2")
  })

  it("puts outside markers around the trigger and class names on the wrapper", () => {
    const { container } = render(
      <Select value="a" onValueChange={() => {}}>
        <SelectTrigger
          aria-label="Mode"
          prependIcon={<i data-testid="o1" />}
          appendIcon={<i data-testid="o2" />}
          className="wrap"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>
    )
    expect(screen.getByTestId("o1").closest("[aria-hidden]")).not.toBeNull()
    expect(screen.getByTestId("o2").closest("[aria-hidden]")).not.toBeNull()
    expect(container.firstElementChild?.className).toContain("wrap")
  })

  it("shows a spinner for loading and takes a regular size", () => {
    render(
      <Select value="a" onValueChange={() => {}}>
        <SelectTrigger aria-label="Mode" loading size="regular" className="t">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>
    )
    const trigger = screen.getByRole("combobox")
    expect(trigger.getAttribute("aria-busy")).toBe("true")
    expect(trigger.className).toContain("h-10")
  })
})

describe("Toaster", () => {
  beforeEach(() => {
    for (const t of getSnapshot()) dismissToast(t.id)
  })

  it("dismisses a toast that would cover the control that just got focus, and keeps the others", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this instanceof HTMLElement && this.dataset.toastId) return rect(0, 0, 100, 50)
      if (this.getAttribute("aria-label") === "under") return rect(10, 10, 40, 30)
      return rect(300, 300, 340, 320)
    })
    render(
      <>
        <button aria-label="under">under</button>
        <button aria-label="away">away</button>
        <Toaster />
      </>
    )
    act(() => void toast({ type: "info", title: "Saved", duration: 0 }))
    expect(screen.getByText("Saved")).toBeInTheDocument()
    act(() => screen.getByRole("button", { name: "away" }).focus())
    expect(screen.getByText("Saved")).toBeInTheDocument()
    act(() => screen.getByRole("button", { name: "under" }).focus())
    expect(getSnapshot()).toHaveLength(0)
    await waitFor(() => expect(screen.queryByText("Saved")?.textContent).toBeUndefined())
  })

  it("leaves a toast alone when focus moves inside it", () => {
    render(<Toaster />)
    act(
      () =>
        void toast({
          type: "info",
          title: "Update ready",
          duration: 0,
          action: { label: "Update now", onClick() {} }
        })
    )
    act(() => screen.getByRole("button", { name: "Update now" }).focus())
    expect(getSnapshot()).toHaveLength(1)
    act(() => dismissToast(getSnapshot()[0].id))
  })
})

describe("Tooltip", () => {
  it("shows an icon tooltip with its label and shortcut while hovered", async () => {
    render(
      <TooltipProvider delay={0}>
        <IconTooltip label="Save" kbd="Ctrl+S" side="top">
          <button>save</button>
        </IconTooltip>
      </TooltipProvider>
    )
    const trigger = screen.getByText("save")
    fireEvent.pointerEnter(trigger, { pointerType: "mouse" })
    fireEvent.mouseEnter(trigger)
    fireEvent.pointerMove(trigger, { pointerType: "mouse" })
    fireEvent.mouseMove(trigger)
    const tip = await screen.findByRole("tooltip")
    expect(tip.textContent).toContain("Save")
    expect(tip.textContent).toContain("Ctrl+S")
  })

  it("shows a plain tooltip through Tooltip, TooltipTrigger and TooltipContent", async () => {
    render(
      <TooltipProvider delay={0}>
        <Tooltip>
          <TooltipTrigger render={<button>info</button>} />
          <TooltipContent side="right" className="x">
            More about it
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
    const trigger = screen.getByText("info")
    fireEvent.pointerEnter(trigger, { pointerType: "mouse" })
    fireEvent.mouseEnter(trigger)
    fireEvent.pointerMove(trigger, { pointerType: "mouse" })
    fireEvent.mouseMove(trigger)
    expect((await screen.findByRole("tooltip")).textContent).toContain("More about it")
  })
})

describe("clippingRect", () => {
  it("is the screen cut down by every ancestor that clips or scrolls", () => {
    stubSize("clientWidth", () => 1000)
    stubSize("clientHeight", () => 800)
    const { container } = render(
      <div id="panel" style={{ overflowY: "auto", overflowX: "hidden" }}>
        <div id="plain">
          <button>trigger</button>
        </div>
      </div>
    )
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return this.id === "panel" ? rect(200, 100, 700, 500) : rect(0, 0, 1000, 800)
    })
    expect(container.querySelector("#panel")).not.toBeNull()
    expect(clippingRect(screen.getByText("trigger"))).toEqual({ x: 200, y: 100, width: 500, height: 400 })
  })

  it("is the whole screen when nothing clips, and never negative", () => {
    stubSize("clientWidth", () => 1000)
    stubSize("clientHeight", () => 800)
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(rect(0, 0, 1000, 800))
    render(<button>free</button>)
    expect(clippingRect(screen.getByText("free"))).toEqual({ x: 0, y: 0, width: 1000, height: 800 })
    cleanup()
    render(
      <div id="gone" style={{ overflow: "hidden" }}>
        <button>cut</button>
      </div>
    )
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(rect(900, 900, 800, 700))
    expect(clippingRect(screen.getByText("cut"))).toEqual({ x: 900, y: 900, width: 0, height: 0 })
  })
})
