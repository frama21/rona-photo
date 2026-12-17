import { Copy } from "lucide-react"
import { Button, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/**
 * A copyable config block of Settings > MCP (design system: SettingsDialog): mono 12 px on `surface-2`, scrolls
 * sideways instead of wrapping, with an icon-only copy button in its top-right corner.
 * @param props - The config text and the copy button's accessible name.
 */
export function McpConfigBlock({ text, copyLabel }: Readonly<{ text: string; copyLabel: string }>) {
  const t = useT()
  /** Copies the config to the clipboard and confirms it. */
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      toast({ type: "success", title: t("settings.mcp.copied") })
    } catch {
      toast({ type: "error", title: t("settings.mcp.copy-failed") })
    }
  }
  return (
    <div className="relative mt-2 min-w-0 max-w-full">
      <pre
        dir="ltr"
        className="max-w-full overflow-x-auto rounded-md border border-border bg-surface-2 p-3 font-mono text-xs text-foreground"
      >
        {text}
      </pre>
      <Button
        variant="text"
        size="small"
        icon={<Copy aria-hidden="true" />}
        label={copyLabel}
        onClick={copy}
        className="absolute top-1 right-1"
      />
    </div>
  )
}
