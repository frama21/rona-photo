import { TooltipProvider } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { WelcomeMainProps } from "../types/welcome.types"

/**
 * The Welcome landmark. Its id matches SkipLink's target, as Library and Develop do — without it the skip link has
 * nowhere to go on the first screen a user lands on.
 */
export function WelcomeMain({ children }: Readonly<WelcomeMainProps>) {
  const t = useT()
  return (
    <TooltipProvider>
      <main
        id="main-content"
        aria-label={t("welcome.welcome-page.welcome")}
        className="relative flex min-h-full flex-col items-center gap-6 bg-background px-4 pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] [@media(min-height:600px)]:pb-[calc(5rem+env(safe-area-inset-bottom))] sm:[@media(min-height:600px)]:pb-[calc(3rem+env(safe-area-inset-bottom))]"
      >
        {children}
      </main>
    </TooltipProvider>
  )
}
