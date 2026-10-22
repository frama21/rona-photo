/** Welcome / onboarding screen (UID §14.1). Composition only. */
import { BusyIndicator } from "./components/BusyIndicator"
import { ImportProgress } from "./components/ImportProgress"
import { NewProjectAction } from "./components/NewProjectAction"
import { OpenFolderAction } from "./components/OpenFolderAction"
import { PrivacyNote } from "./components/PrivacyNote"
import { RecentProjects } from "./components/RecentProjects"
import { WelcomeDropTarget } from "./components/WelcomeDropTarget"
import { WelcomeFooter } from "./components/WelcomeFooter"
import { WelcomeHero } from "./components/WelcomeHero"
import { WelcomeMain } from "./components/WelcomeMain"
import { WelcomeTopBar } from "./components/WelcomeTopBar"

// Settings is not needed for first paint: it loads (with the primitives only it uses) when first opened.

export function WelcomePage() {
  return (
    <WelcomeMain>
      <WelcomeTopBar />
      <WelcomeDropTarget />
      <WelcomeHero />
      <div className="flex flex-col items-center gap-3 [animation-delay:240ms] animate-rise">
        <NewProjectAction />
        <OpenFolderAction />
        <PrivacyNote />
        <ImportProgress />
        <BusyIndicator />
      </div>
      <RecentProjects />
      <WelcomeFooter />
    </WelcomeMain>
  )
}
