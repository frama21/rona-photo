import { useAppStore } from "@/app/stores"
import { Input, Label, Separator, Spinner, Switch } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import { statusTone } from "./helpers/claude-code-section.helper"
import { MCP_STATUS_KEY } from "./constants/claude-code-section.constant"

/** Settings > Claude Code (Mcp.mdx): the opt-in switch, the connection status and the port. Desktop only. */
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
          className="w-28 text-xs"
        />
      </div>
      <Separator />
      <p className="text-xs text-muted-foreground">{t("settings.claude-code.how-to")}</p>
    </div>
  )
}
