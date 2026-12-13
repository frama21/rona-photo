import { useAppStore } from "@/app/stores"
import { Copy } from "lucide-react"
import { Button, Input, Label, Separator, Spinner, Switch, toast } from "@/shared/components/ui"
import { MCP_BRIDGE_PORTS } from "@/shared/entities/mcp-bridge"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import { mcpConfigSnippet, statusTone } from "./helpers/claude-code-section.helpers"
import { MCP_EXAMPLE_PROMPT, MCP_STATUS_KEY } from "./constants/claude-code-section.constants"

/** Settings > MCP (Mcp.mdx): the opt-in switch, the connection status and the port. Desktop only. */
export function ClaudeCodeSection() {
  const t = useT()
  const enabled = useAppStore(s => s.mcp.enabled)
  const setEnabled = useAppStore(s => s.mcp.setEnabled)
  const status = useAppStore(s => s.mcp.status)
  const port = useAppStore(s => s.mcp.port)
  const setPort = useAppStore(s => s.mcp.setPort)
  /**
   * Keeps a typed port when it is a whole number in range; anything else snaps back to the current one.
   * @param text - The field's text.
   */
  const commitPort = (text: string) => {
    const n = Number(text)
    if (Number.isInteger(n) && n >= 1024 && n <= 65535 && n !== port) setPort(n)
  }

  const snippet = mcpConfigSnippet({ origin: location.origin }, port, MCP_BRIDGE_PORTS["rona-photo"])
  /** Copies the config to the clipboard and confirms it. */
  const copyConfig = async () => {
    try {
      await navigator.clipboard.writeText(snippet)
      toast({ type: "success", title: t("settings.claude-code.copied") })
    } catch {
      toast({ type: "error", title: t("settings.claude-code.copy-failed") })
    }
  }
  /**
   * Renders the `code` spans of a message.
   * @param text - The message, with code between backticks.
   * @returns The text and `<code>` nodes.
   */
  const withCode = (text: string) =>
    text.split("`").map((part, i) =>
      i % 2 ? (
        <code key={i} className="font-mono text-xs">
          {part}
        </code>
      ) : (
        part
      )
    )

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Label htmlFor="claude-code-enabled" className="text-sm">
            {t("settings.claude-code.allow")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("settings.claude-code.allow-hint")}</p>
        </div>
        <Switch id="claude-code-enabled" checked={enabled} onCheckedChange={setEnabled} />
      </div>
      <Separator />

      <dl className="flex items-center justify-between gap-3 text-sm">
        <dt className="text-muted-foreground">{t("settings.claude-code.status")}</dt>
        <dd
          className={cn("flex items-center gap-2 text-right", statusTone(status))}
          data-testid="claude-code-status"
        >
          {status === "waiting" && <Spinner />}
          {t(MCP_STATUS_KEY[status])}
        </dd>
      </dl>
      <Separator />

      <div className="flex items-center justify-between gap-3">
        <div>
          <Label htmlFor="claude-code-port" className="text-sm">
            {t("settings.claude-code.port")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("settings.claude-code.port-hint")}</p>
        </div>
        <Input
          key={port}
          id="claude-code-port"
          type="number"
          inputMode="numeric"
          min={1024}
          max={65535}
          step={1}
          defaultValue={port}
          onBlur={e => commitPort(e.currentTarget.value)}
          onKeyDown={e => {
            if (e.key === "Enter") commitPort(e.currentTarget.value)
          }}
          size="regular"
          className="w-28"
        />
      </div>
      <Separator />
      <div className="min-w-0 space-y-2">
        <h3 className="text-sm font-medium">{t("settings.claude-code.connect")}</h3>
        <p className="text-xs text-muted-foreground">{t("settings.claude-code.connect-hint")}</p>
        <ol className="min-w-0 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li className="min-w-0">
            {withCode(t("settings.claude-code.step-config"))}
            <div className="relative mt-2 min-w-0 max-w-full">
              <pre
                dir="ltr"
                className="max-w-full overflow-x-auto rounded-md border border-border bg-surface-2 p-3 font-mono text-xs text-foreground"
              >
                {snippet}
              </pre>
              <Button
                variant="text"
                size="small"
                icon={<Copy aria-hidden="true" />}
                label={t("settings.claude-code.copy-config")}
                onClick={copyConfig}
                className="absolute top-1 right-1"
              />
            </div>
          </li>
          <li>{t("settings.claude-code.step-enable")}</li>
          <li>{t("settings.claude-code.step-ask", { example: MCP_EXAMPLE_PROMPT })}</li>
        </ol>
      </div>
    </div>
  )
}
