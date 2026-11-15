/** Develop view (UID §7.2 desktop, §8.2 mobile): viewer + tools + panels. Composition only. */
import { DesktopAdjustmentPanel } from "./components/DesktopAdjustmentPanel"
import { DevelopEffects } from "./components/DevelopEffects"
import { DevelopGate } from "./components/DevelopGate"
import { DevelopMobileChrome } from "./components/DevelopMobileChrome"
import { DevelopViewerMain } from "./components/DevelopViewerMain"
import { MobileInfoDialog } from "./components/MobileInfoDialog"
import { Filmstrip } from "./components/filmstrip"
import { MobileHistogramOverlay } from "./components/histogram"
import { DevelopLeftPanel } from "./components/left-panel"
import { RetouchHint } from "./components/viewer"

export function DevelopPage() {
  return (
    // The navbar, banners and status bar come from AppShell (app/router/layouts); this is the page between them.
    <>
      <DevelopEffects />
      <DevelopGate>
        <div className="relative flex min-h-0 flex-1">
          <DevelopLeftPanel />
          <DevelopViewerMain />
          <DesktopAdjustmentPanel />
        </div>

        {/* Desktop only: mobile hides the filmstrip entirely (UID §8.2);
            MobileToolbar below already pads the safe-area inset on <md. */}
        <div className="hidden md:block">
          <Filmstrip safeAreaBottom={false} />
        </div>

        <MobileHistogramOverlay />
        <DevelopMobileChrome />
        <RetouchHint />
        <MobileInfoDialog />
      </DevelopGate>
    </>
  )
}
