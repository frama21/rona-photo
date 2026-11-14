import * as React from "react"
import { Trash2 } from "lucide-react"
import { useT } from "@/shared/i18n"
import { Button } from "./button"
import { Input } from "./input"
import { Dialog } from "./constants/dialog.constant"
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog"
import { currentDialog, settleDialog, subscribeDialogs } from "./services/confirm-dialog.service"

/** Renders the confirmation / prompt on screen (from `confirmDialog` / `promptDialog`). Mount once at the app root. */
export function ConfirmDialogHost() {
  const t = useT()
  const request = React.useSyncExternalStore(subscribeDialogs, currentDialog, currentDialog)
  const [text, setText] = React.useState("")
  React.useEffect(() => {
    if (request?.kind === "prompt") setText(request.defaultValue ?? "")
  }, [request])

  if (!request) return null
  const isPrompt = request.kind === "prompt"
  const destructive = request.kind === "confirm" && request.destructive
  /** Confirms: true for a question, the trimmed text (or null when empty) for a prompt. */
  const answer = (): void => {
    settleDialog(isPrompt ? text.trim() || null : true)
  }

  return (
    <Dialog open onOpenChange={open => !open && settleDialog(isPrompt ? null : false)}>
      <DialogContent className="max-w-sm">
        <form
          className="grid gap-4"
          onSubmit={e => {
            e.preventDefault()
            answer()
          }}
        >
          <DialogHeader>
            <DialogTitle>{request.title}</DialogTitle>
            {request.kind === "confirm" && request.description ? (
              <DialogDescription>{request.description}</DialogDescription>
            ) : null}
          </DialogHeader>
          {isPrompt ? (
            <Input aria-label={request.label} value={text} onChange={e => setText(e.target.value)} />
          ) : null}
          <DialogFooter>
            <Button
              variant="outlined"
              size="small"
              type="button"
              onClick={() => settleDialog(isPrompt ? null : false)}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="flat" color={destructive ? "danger" : "accent"} size="regular">
              {destructive ? <Trash2 aria-hidden="true" /> : null}
              {request.confirmLabel ?? t(destructive ? "ui.confirm.delete" : "ui.confirm.ok")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
