/** Base UI overlays behind the v1.x names (WP-2.3): menus, context menu keyboard trigger, tooltip, popover. */
import { describe, it, expect, vi, afterEach } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/shared/components/ui/dropdown-menu"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from "@/shared/components/ui/context-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/components/ui/popover"
import { Button } from "@/shared/components/ui/button"

afterEach(cleanup)

describe("DropdownMenu", () => {
  it("opens from a trigger composed with render, and onSelect (the v1.x name) fires and closes the menu", async () => {
    const onSelect = vi.fn()
    render(
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="flat" color="accent" size="small">
              Actions
            </Button>
          }
        />
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={onSelect}>Rename</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
    fireEvent.click(screen.getByRole("button", { name: "Actions" }))
    const item = await screen.findByRole("menuitem", { name: "Rename" })
    fireEvent.click(item)
    expect(onSelect).toHaveBeenCalledTimes(1)
    await act(async () => {})
    expect(screen.queryByRole("menuitem", { name: "Rename" })).toBeNull()
  })
})

describe("ContextMenu", () => {
  const setup = () =>
    render(
      <ContextMenu>
        <ContextMenuTrigger render={<button type="button">photo</button>} />
        <ContextMenuContent>
          <ContextMenuItem>Rate</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )

  it("opens on the contextmenu event (right click)", async () => {
    setup()
    fireEvent.contextMenu(screen.getByText("photo"))
    expect(await screen.findByRole("menuitem", { name: "Rate" })).toBeInTheDocument()
  })

  it("opens from the keyboard: Shift+F10 and the Menu key (SRS-CTL-015)", async () => {
    for (const key of [{ key: "F10", shiftKey: true }, { key: "ContextMenu" }]) {
      const { unmount } = setup()
      fireEvent.keyDown(screen.getByText("photo"), key)
      expect(await screen.findByRole("menuitem", { name: "Rate" })).toBeInTheDocument()
      unmount()
    }
  })

  it("F10 without Shift does nothing", async () => {
    setup()
    fireEvent.keyDown(screen.getByText("photo"), { key: "F10" })
    await act(async () => {})
    expect(screen.queryByRole("menuitem")).toBeNull()
  })
})

describe("Popover", () => {
  it("opens on click and shows its content", async () => {
    render(
      <Popover>
        <PopoverTrigger
          render={
            <Button variant="flat" color="accent" size="small">
              Info
            </Button>
          }
        />
        <PopoverContent>details</PopoverContent>
      </Popover>
    )
    fireEvent.click(screen.getByRole("button", { name: "Info" }))
    expect(await screen.findByText("details")).toBeInTheDocument()
  })
})
