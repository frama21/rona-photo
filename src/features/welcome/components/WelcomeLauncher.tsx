import { LauncherFrame } from "./LauncherFrame"
import { RecentProjects } from "./RecentProjects"
import { WelcomeHero } from "./WelcomeHero"

/**
 * The first screen's layout, by the width of its container (not the window): two equal columns above 800 px —
 * logo, title and recents on the left, the frame on the right — and one column below it: head, frame, recents.
 * The left column is always top-aligned with the frame and the recents card is as tall as its content, 32 px under the
 * purpose line; the hero never moves when the recents finish loading (or turn out to be empty).
 */
export function WelcomeLauncher() {
  return (
    <div className="@container w-full max-w-[1000px]">
      <div className="grid gap-6 @[800px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @[800px]:grid-rows-[auto_auto_1fr] @[800px]:gap-x-12 @[800px]:gap-y-8">
        <WelcomeHero className="@[800px]:col-start-1 @[800px]:row-start-1" />
        <LauncherFrame className="@[800px]:col-start-2 @[800px]:row-span-3 @[800px]:row-start-1" />
        <RecentProjects className="@[800px]:col-start-1 @[800px]:row-start-2" />
      </div>
    </div>
  )
}
