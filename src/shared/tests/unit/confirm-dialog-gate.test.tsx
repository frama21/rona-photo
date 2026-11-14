import { describe, it, expect } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { ConfirmDialogGate } from "@/shared/components/ui/confirm-dialog-gate"
import { confirmDialog } from "@/shared/components/ui/services/confirm-dialog.service"

describe("ConfirmDialogGate", () => {
  it("renders nothing until a question is asked, then loads the host and shows it", async () => {
    render(<ConfirmDialogGate />)
    expect(screen.queryByRole("dialog")).toBeNull()
    const answer = confirmDialog({ title: "Remove it?", destructive: true })
    // The host is a lazy chunk: allow for the dynamic import on a busy machine.
    expect(await screen.findByRole("dialog", {}, { timeout: 10_000 })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Delete" }))
    await expect(answer).resolves.toBe(true)
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })
})
