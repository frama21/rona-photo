import { cn } from "@/shared/helpers/cn.helper"
import { useWelcomeStore } from "../stores/welcome.store"
import { LauncherFrame } from "./LauncherFrame"
import { RecentProjects } from "./RecentProjects"
import { WelcomeHero } from "./WelcomeHero"

/**
 * The first screen's layout, by the width of its container (not the window): two equal columns above 800 px —
 * logo, title and recents on the left, the frame on the right — and one column below it: head, frame, recents.
 * The left column is top-aligned with the frame and the recents card is as tall as its content, 32 px under the purpose line;
 * without recent projects the left column sits at the middle of the frame's height.
 */
export function WelcomeLauncher() {
  const empty = useWelcomeStore(s => s.recentsLoaded && s.recents.length === 0)
  return (
    <div className="@container w-full max-w-[1000px]">
      <div className="grid gap-6 @[800px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @[800px]:grid-rows-[auto_auto_1fr] @[800px]:gap-x-12 @[800px]:gap-y-8">
        <WelcomeHero
          className={cn(
            "@[800px]:col-start-1 @[800px]:row-start-1",
            empty && "@[800px]:row-span-3 @[800px]:self-center"
          )}
        />
        <LauncherFrame className="@[800px]:col-start-2 @[800px]:row-span-3 @[800px]:row-start-1" />
        <RecentProjects className="@[800px]:col-start-1 @[800px]:row-start-2" />
      </div>
    </div>
  )
}
