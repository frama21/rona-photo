import { useAppStore } from "@/app/stores"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditingImage } from "../hooks/use-editing-image.hook"
import type { DevelopGateProps } from "../types/develop-page.types"

/** Shows Develop only with a photo open; otherwise a way back to the Library. */
export function DevelopGate({ children }: Readonly<DevelopGateProps>) {
  const t = useT()
  const image = useEditingImage()
  if (image) return <>{children}</>
  return (
    <main
      id="main-content"
      aria-label={t("common.develop")}
      className="flex flex-1 flex-col items-center justify-center gap-3 bg-canvas"
    >
      <p className="text-sm text-muted-foreground">{t("develop.develop-page.no-image-selected-for")}</p>
      <Button
        variant="flat"
        color="accent"
        size="small"
        onClick={() => useAppStore.getState().ui.setView("library")}
      >
        {t("develop.develop-page.back-to-library")}
      </Button>
    </main>
  )
}
