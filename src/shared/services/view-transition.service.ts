import type { TransitionDirection } from "@/shared/types/view-transition.types"
import { prefersReducedMotion } from "@/shared/helpers/motion.helper"

/** Which transition is the latest, so an older one finishing (or being skipped) cannot clear the markers of a newer one. */
let current = 0

/**
 * Whether the browser can animate a screen change as one transition (Chromium, Safari 18+) and the user wants motion.
 * Elsewhere, and under reduced motion, the change simply happens.
 * @returns True when `startViewTransition` should be used.
 */
export function canViewTransition(): boolean {
  return typeof document !== "undefined" && "startViewTransition" in document && !prefersReducedMotion()
}

/**
 * Runs `update` inside a View Transition: the browser keeps the old screen, `update` swaps in the new one synchronously,
 * and the two slide and fade (with the shared element, if one is named). `data-vt` / `data-vt-dir` on `<html>` tell the
 * CSS and the new screen (which must not also play its own enter animation) that one is running; they are removed, with
 * the shared-element names, when the transition ends.
 * @param update - Changes the DOM synchronously.
 * @param direction - Forward or back, which sets the slide direction.
 */
export function runViewTransition(update: () => void, direction: TransitionDirection): void {
  const root = document.documentElement
  const mine = ++current
  root.dataset.vt = ""
  root.dataset.vtDir = direction
  /** Takes the markers off when this transition is over (or was skipped), unless a newer one has started. */
  const clear = () => {
    if (mine !== current) return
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
