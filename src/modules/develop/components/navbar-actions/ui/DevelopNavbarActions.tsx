import { UndoRedoButtons } from "./UndoRedoButtons"

/** Develop's top bar actions (the shell renders them through the route's `navbarActions` slot): undo and redo on a desktop; a phone has them in the edit sheet's head. Before/after is in the canvas toolbar. */
export function DevelopNavbarActions() {
  return (
    <span className="hidden items-center gap-1 md:flex">
      <UndoRedoButtons />
    </span>
  )
}
