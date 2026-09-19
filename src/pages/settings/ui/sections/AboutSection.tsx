import { APP_VERSION, DB_VERSION } from "@shared/config/constants"
import { Separator } from "@shared/ui"
import { Row } from "./parts"

export function AboutSection() {
  return (
    <div className="space-y-3">
      <Row label="Version" value={APP_VERSION} />
      <Row label="Database format" value={DB_VERSION} />
      <Separator />
      <p className="text-sm text-foreground">LUMEN is a fully client-side photo editor.</p>
      <p className="text-sm text-muted-foreground">
        Your photos never leave this device — all decoding, editing, and storage happens locally in your browser.
      </p>
    </div>
  )
}
