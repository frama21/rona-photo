import { useRef } from "react"
import { Input } from "@/shared/components/ui"
import { NAMING_TOKENS } from "@/modules/export/constants/export-form.constant"
import { insertAtCursor } from "@/modules/export/helpers/naming-token.helper"
import { FormSection } from "./FormSection"
import { useT } from "@/shared/i18n"

/**
 * File name: the template, tokens that insert themselves at the cursor, and a live preview of the first name.
 * @param props - `template`, `preview` (first file's name) and `onChange`.
 * @returns The section.
 */
export function FileNameSection({
  template,
  preview,
  onChange
}: Readonly<{
  template: string
  preview: string | null
  onChange: (template: string) => void
}>) {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)

  /**
   * Inserts a token where the cursor is (or at the end) and keeps focus in the field.
   * @param token - The token text.
   */
  const insert = (token: string) => {
    const el = input.current
    const { value, caret } = insertAtCursor(template, token, el?.selectionStart ?? null, el?.selectionEnd ?? null)
    onChange(value)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(caret, caret)
    })
  }

  return (
    <FormSection title={t("export.section.file-name")} hint={t("export.section.file-name-hint")}>
      <Input
        size="regular"
        ref={input}
        id="export-naming"
        aria-label={t("export.section.file-name")}
        value={template}
        onChange={e => onChange(e.target.value)}
        className="font-mono text-xs"
      />
      <div // NOSONAR: a wrapping row of token chips; <fieldset> brings its own border and padding
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label={t("export.naming-and-presets.tokens")}
      >
        {NAMING_TOKENS.map(token => (
          <button
            key={token}
            type="button"
            onClick={() => insert(token)}
            aria-label={t("export.naming.insert-token", { token })}
            className="rounded-full border border-panel-border bg-surface-hover px-2 py-0.5 font-mono text-xs hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:py-1.5"
          >
            {token}
          </button>
        ))}
      </div>
      {preview && (
        <p className="truncate text-xs text-muted-foreground">
          {t("export.naming-and-presets.preview")} <span className="font-mono text-foreground">{preview}</span>
        </p>
      )}
    </FormSection>
  )
}
