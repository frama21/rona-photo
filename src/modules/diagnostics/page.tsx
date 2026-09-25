/** "Copy diagnostics" (SRS-FTR-040/041, TC-134): shown for review; copies to the clipboard only on the button press. */
import { useEffect, useState } from "react"
import { Check, Copy } from "lucide-react"
import { useAppStore } from "@/app/stores"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ScrollArea
} from "@/shared/components/ui"
import { announce } from "@/shared/components/a11y"
import { useT } from "@/shared/i18n"
import { buildDiagnostics, formatDiagnostics } from "./helpers/diagnostics.helper"

export function DiagnosticsDialog() {
  const t = useT()

  const open = useAppStore(s => s.ui.diagnosticsOpen)
  const setOpen = useAppStore(s => s.ui.setDiagnosticsOpen)
  const [text, setText] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open) {
      setText(null)
      setCopied(false)
      return
    }
    let cancelled = false
    void buildDiagnostics().then(bundle => {
      if (!cancelled) setText(formatDiagnostics(bundle))
    })
    return () => {
      cancelled = true
    }
  }, [open])

  /** Copies the diagnostics text to the clipboard and confirms it. */
  const copy = async () => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      announce(t("diagnostics.dialog.copied"))
    } catch {
      announce(t("diagnostics.dialog.copy-failed"), "assertive")
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("diagnostics.dialog.title")}</DialogTitle>
          <DialogDescription>{t("diagnostics.dialog.description")}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-72 rounded-md border border-panel-border bg-surface-hover p-3">
          <pre className="whitespace-pre-wrap wrap-break-word font-mono text-xs text-foreground">
            {text ?? t("diagnostics.dialog.building")}
          </pre>
        </ScrollArea>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("ui.dialog.close")}
          </Button>
          <Button onClick={() => void copy()} disabled={!text}>
            {copied ? (
              <>
                <Check aria-hidden="true" className="mr-1.5 size-3.5" />
                {t("diagnostics.dialog.copied")}
              </>
            ) : (
              <>
                <Copy aria-hidden="true" className="mr-1.5 size-3.5" />
                {t("diagnostics.dialog.copy")}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
