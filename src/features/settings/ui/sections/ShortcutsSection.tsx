import { useAppStore } from "@shared/store"
import { Button } from "@shared/ui"

export function ShortcutsSection() {
  const setShortcutsHelpOpen = useAppStore(s => s.ui.setShortcutsHelpOpen)
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        LUMEN supports Lightroom-style keyboard shortcuts for rating, flagging, and editing.
      </p>
      <Button variant="outline" size="sm" onClick={() => setShortcutsHelpOpen(true)}>
        View Keyboard Shortcuts
      </Button>
    </div>
  )
}
