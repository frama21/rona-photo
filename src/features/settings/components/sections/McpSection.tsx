import { useAppStore } from "@/app/stores"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Input,
  Label,
  Separator,
  Spinner,
  Switch
} from "@/shared/components/ui"
import { MCP_BRIDGE_PORTS } from "@/core/entities/mcp-bridge"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { agentConfigSnippet, statusTone } from "./helpers"
import { MCP_AGENT_GROUPS, MCP_EXAMPLE_PROMPT, MCP_STATUS_KEY } from "./constants"
import { McpConfigBlock } from "./McpConfigBlock"

/**
 * Settings > MCP (design system: foundations/Mcp.mdx, SettingsDialog): the opt-in switch, the connection status, the
 * port and how to connect any AI agent that supports MCP, with a copyable config per agent (the first section, the
 * shared `mcpServers` format, starts open). Desktop only.
 */
export function McpSection() {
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

  const source = { origin: location.origin }
  const defaultPort = MCP_BRIDGE_PORTS["rona-photo"]
  /**
   * Renders the `code` spans of a message.
   * @param text - The message, with code between backticks.
   * @returns The text and `<code>` nodes.
   */
  const withCode = (text: string) =>
    text.split("`").map((part, i) =>
      i % 2 ? (
        <code
          key={i} // NOSONAR: the parts come from splitting a fixed message and are never reordered, so the position is their identity
          className="font-mono text-xs"
        >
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
          <Label htmlFor="mcp-enabled" className="text-sm">
            {t("settings.mcp.allow")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("settings.mcp.allow-hint")}</p>
        </div>
        <Switch id="mcp-enabled" checked={enabled} onCheckedChange={setEnabled} />
      </div>
      <Separator />

      <dl className="flex items-center justify-between gap-3 text-sm">
        <dt className="text-muted-foreground">{t("settings.mcp.status")}</dt>
        <dd className={cn("flex items-center gap-2 text-right", statusTone(status))} data-testid="mcp-status">
          {status === "waiting" && <Spinner />}
          {t(MCP_STATUS_KEY[status])}
        </dd>
      </dl>
      <Separator />

      <div className="flex items-center justify-between gap-3">
        <div>
          <Label htmlFor="mcp-port" className="text-sm">
            {t("settings.mcp.port")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("settings.mcp.port-hint")}</p>
        </div>
        <Input
          key={port}
          id="mcp-port"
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
        <h3 className="text-sm font-medium">{t("settings.mcp.connect")}</h3>
        <p className="text-xs text-muted-foreground">{t("settings.mcp.connect-hint")}</p>
        <ol className="min-w-0 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li className="min-w-0">
            {withCode(t("settings.mcp.step-config"))}
            <p className="mt-2 text-xs text-muted-foreground">{withCode(t("settings.mcp.agents-hint"))}</p>
            <Accordion
              type="multiple"
              defaultValue={MCP_AGENT_GROUPS.slice(0, 1).map(group => group.id)}
              className="mt-1 border-t border-border"
            >
              {MCP_AGENT_GROUPS.map(group => {
                const title = group.agents.map(agent => agent.name).join(", ")
                const [only] = group.agents
                return (
                  <AccordionItem key={group.id} value={group.id}>
                    <AccordionTrigger className="group px-0 text-foreground">
                      <span className="min-w-0 text-left">{title}</span>
                      <span className="ml-auto shrink-0 pl-3 text-[13px] font-normal tabular-nums text-muted-foreground group-data-[panel-open]:hidden">
                        {group.summary}
                      </span>
                    </AccordionTrigger>
                    <AccordionContent className="px-0">
                      {group.agents.length === 1 && only ? (
                        <p className="text-muted-foreground">{withCode(t(only.howKey))}</p>
                      ) : (
                        <ul className="space-y-1.5 text-muted-foreground">
                          {group.agents.map(agent => (
                            <li key={agent.name}>
                              <span className="font-medium text-foreground">{agent.name}</span>:{" "}
                              {withCode(t(agent.howKey))}
                            </li>
                          ))}
                        </ul>
                      )}
                      <McpConfigBlock
                        text={agentConfigSnippet(group.format, source, port, defaultPort)}
                        copyLabel={t("settings.mcp.copy-config-for", { agent: title })}
                      />
                    </AccordionContent>
                  </AccordionItem>
                )
              })}
            </Accordion>
          </li>
          <li>{t("settings.mcp.step-enable")}</li>
          <li>{t("settings.mcp.step-ask", { example: MCP_EXAMPLE_PROMPT })}</li>
        </ol>
      </div>
    </div>
  )
}
