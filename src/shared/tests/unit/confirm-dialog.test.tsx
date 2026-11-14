import { describe, it, expect } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { ConfirmDialogHost } from "@/shared/components/ui/confirm-dialog"
import { confirmDialog, promptDialog } from "@/shared/components/ui/services/confirm-dialog.service"

describe("confirmDialog / promptDialog (in-app modal, no window.confirm)", () => {
  it("resolves true on OK and false on Cancel", async () => {
    render(<ConfirmDialogHost />)
    const yes = confirmDialog({ title: "Delete it?", destructive: true })
    // A destructive confirm says what it does (a verb and the trash icon), not "OK".
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }))
    await expect(yes).resolves.toBe(true)

    const no = confirmDialog({ title: "Delete it?" })
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }))
    await expect(no).resolves.toBe(false)
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("returns the trimmed text, or null when left empty", async () => {
    render(<ConfirmDialogHost />)
    const named = promptDialog({ title: "Name", label: "Snapshot name", defaultValue: "  Before  " })
    fireEvent.click(await screen.findByRole("button", { name: "OK" }))
    await expect(named).resolves.toBe("Before")

    const empty = promptDialog({ title: "Name", label: "Snapshot name" })
    fireEvent.click(await screen.findByRole("button", { name: "OK" }))
    await expect(empty).resolves.toBeNull()
  })
})
