import type { TransitionDirection } from "@/shared/types/view-transition.types"
import { prefersReducedMotion } from "./motion.helper"

/**
 * Whether the browser can animate a screen change as one transition (Chromium, Safari 18+) and the user wants motion.
 * Elsewhere, and under reduced motion, the change simply happens.
 * @returns True when `startViewTransition` should be used.
 */
export function canViewTransition(): boolean {
  return typeof document !== "undefined" && "startViewTransition" in document && !prefersReducedMotion()
}

/**
 * Runs `update` inside a View Transition: the browser keeps the old screen, `update` swaps in the new one, and the two
 * cross-fade (with the shared element, if one is named). `data-vt` / `data-vt-dir` on `<html>` tell the CSS (and the
 * page-enter animation, which would fade a second time) that one is running, and are removed when it ends.
 * @param update - Changes the DOM; may be async (it can wait for a lazy chunk).
 * @param direction - Forward or back, which sets the slide direction.
 */
export function runViewTransition(update: () => void | Promise<void>, direction: TransitionDirection): void {
  const root = document.documentElement
  root.dataset.vt = ""
  root.dataset.vtDir = direction
  /** Takes the markers off when the transition is over (or was skipped). */
  const clear = () => {
    delete root.dataset.vt
    delete root.dataset.vtDir
    for (const el of document.querySelectorAll<HTMLElement>("[data-vt-shared]")) {
      el.style.viewTransitionName = ""
      delete el.dataset.vtShared
    }
  }
  const transition = document.startViewTransition(update)
  void transition.finished.then(clear, clear)
}

/**
 * Names an element so the browser morphs it from the old screen into the same-named element of the new one (a grid
 * thumbnail becoming the Develop photo). Call it before the screen changes; the name is removed when the transition ends.
 * @param el - The element.
 * @param name - The shared name (unique per screen).
 */
export function nameSharedElement(el: HTMLElement, name: string): void {
  if (!canViewTransition()) return
  el.style.viewTransitionName = name
  el.dataset.vtShared = ""
}
