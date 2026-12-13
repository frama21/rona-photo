import { useEffect, useState } from "react"
import { Check, Copy } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button, DialogFooter, ScrollArea } from "@/shared/components/ui"
import { announce } from "@/shared/components/a11y"
import { useT } from "@/shared/i18n"
import { buildDiagnostics, formatDiagnostics } from "../helpers/diagnostics.helpers"

/** The diagnostics text for review, and the footer that copies it (only on the button press). */
export function DiagnosticsReport() {
  const t = useT()
  const open = useAppStore(s => s.ui.diagnosticsOpen)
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
    <>
      <ScrollArea className="max-h-72 rounded-md border border-panel-border bg-surface-hover p-3">
        <pre className="whitespace-pre-wrap wrap-break-word font-mono text-xs text-foreground">
          {text ?? t("diagnostics.dialog.building")}
        </pre>
      </ScrollArea>
      <DialogFooter>
        <Button variant="text" size="regular" onClick={() => useAppStore.getState().ui.setDiagnosticsOpen(false)}>
          {t("ui.dialog.close")}
        </Button>
        <Button
          variant="flat"
          color="accent"
          size="regular"
          className="min-w-28"
          onClick={() => void copy()}
          disabled={!text}
        >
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
    </>
  )
}
