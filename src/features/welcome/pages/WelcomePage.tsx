/** Welcome / onboarding screen (UID §14.1). Composition only. */
import { BusyIndicator } from "../components/BusyIndicator"
import { ImportProgress } from "../components/ImportProgress"
import { WelcomeDropTarget } from "../components/WelcomeDropTarget"
import { WelcomeFooter } from "../components/WelcomeFooter"
import { WelcomeLauncher } from "../components/WelcomeLauncher"
import { WelcomeMain } from "../components/WelcomeMain"
import { WelcomeTopBar } from "../components/WelcomeTopBar"

// Settings is not needed for first paint: it loads (with the primitives only it uses) when first opened.

export function WelcomePage() {
  return (
    <WelcomeMain>
      <WelcomeTopBar />
      <WelcomeDropTarget />
      {/* The launcher sits at the middle of the screen below the top bar; the footer stays at the bottom edge. */}
      <div className="flex w-full flex-1 items-center justify-center">
        <WelcomeLauncher />
      </div>
      <div className="flex flex-col items-center gap-3 empty:hidden">
        <ImportProgress />
        <BusyIndicator />
      </div>
      <WelcomeFooter />
    </WelcomeMain>
  )
}
