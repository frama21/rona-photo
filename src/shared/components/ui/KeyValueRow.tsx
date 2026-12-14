import { useT } from "@/shared/i18n"

/**
 * One row of a KeyValueList: the name in muted text, the value left-aligned with tabular digits. An empty value
 * ("—" or nothing) reads "None", not a dash.
 */
export function KeyValueRow({
  label,
  value,
  title
}: Readonly<{ label: string; value?: string | null; title?: string }>) {
  const t = useT()
  const empty = value == null || value === "" || value === "—"
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={
          empty ? "min-w-0 text-muted-foreground" : "min-w-0 wrap-break-word text-foreground tabular-nums"
        }
        title={empty ? undefined : (title ?? value)}
      >
        {empty ? t("common.none") : value}
      </dd>
    </>
  )
}
