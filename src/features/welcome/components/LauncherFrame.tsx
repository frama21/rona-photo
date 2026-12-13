import { useState } from "react"
import { FolderOpen } from "lucide-react"
import { supportsFileSystemAccess } from "@/core/storage/helpers/filesystem-api.helpers"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import { openFolderProject } from "../services/welcome-actions.service"
import { useWelcomeStore } from "../stores/welcome.store"
import { NewProjectAction } from "./NewProjectAction"
import { NewProjectForm } from "./NewProjectForm"
import { OpenFolderAction } from "./OpenFolderAction"

/**
 * The logo-framed target holding "Open folder" and "New project". The frame is not a button (no button inside a
 * button): its buttons are the focusable actions, and a click on the bare frame runs the main one. Dropping photos or
 * a folder is handled window-wide (WelcomeDropTarget). The corner piece is the logo's own, the only decoration here.
 */
export function LauncherFrame({ className }: Readonly<{ className?: string }>) {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  const canOpenFolder = supportsFileSystemAccess()
  const [naming, setNaming] = useState(false)
  return (
    // The click on the bare frame is a pointer shortcut; keyboard users have the buttons inside.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events
    <div
      onClick={e => {
        // Only the bare frame: its buttons and the name field do their own thing.
        if ((e.target as HTMLElement).closest("button, input, form")) return
        if (canOpenFolder && !busy) void openFolderProject()
      }}
      className={cn(
        "animate-rise relative flex flex-col items-center justify-center gap-4 rounded-[28px] border border-dashed border-border-strong [@media(pointer:coarse)_and_(hover:none)]:border-solid [@media(pointer:coarse)_and_(hover:none)]:border-border bg-surface-1 p-6 @[800px]:py-8 text-center transition-colors duration-(--dur-fast) [animation-delay:180ms] @[800px]:min-h-80 pointer-fine:hover:border-foreground/30 pointer-fine:hover:bg-surface-2",
        canOpenFolder && "cursor-pointer",
        className
      )}
    >
      {/* The logo's piece sits on the frame's corner, ringed in the background colour so it cuts the dashed line. */}
      <span
        aria-hidden="true"
        className="animate-piece-in pointer-events-none absolute hidden @[800px]:block -top-3.5 -right-3.5 size-14 rounded-full bg-accent ring-4 ring-background"
      />
      {/* The big folder tile is for the desktop frame when a folder can be opened; the buttons carry their own icons. */}
      {canOpenFolder && (
        <span
          aria-hidden="true"
          className="hidden size-16 items-center justify-center rounded-[20px] bg-surface-3 text-muted-foreground @[800px]:flex"
        >
          <FolderOpen className="size-7" />
        </span>
      )}
      <div className="flex w-full flex-col items-stretch justify-center gap-3 @[800px]:flex-row @[800px]:items-center">
        <OpenFolderAction />
        <NewProjectAction primary={!canOpenFolder} expanded={naming} onOpen={() => setNaming(true)} />
      </div>
      {/* The name row has its own slot, reserved on the wide frame, so opening it moves nothing above it. */}
      <div className={cn("w-full justify-center @[800px]:flex @[800px]:min-h-10", naming ? "flex" : "hidden")}>
        {naming && <NewProjectForm onCancel={() => setNaming(false)} />}
      </div>
      {canOpenFolder && (
        <p className="max-w-[32ch] text-[13px] leading-[18px] text-muted-foreground [@media(pointer:coarse)_and_(hover:none)]:hidden">
          {t("welcome.welcome-page.open-folder-hint")}
        </p>
      )}
    </div>
  )
}
