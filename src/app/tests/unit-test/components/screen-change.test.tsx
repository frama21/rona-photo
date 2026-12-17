/** <ScreenChange /> runs the screen-change routine each time a screen mounts it. */
import { describe, it, expect, afterEach, beforeEach } from "bun:test"
import { cleanup, render } from "@testing-library/react"
import { getAnnouncerState, resetAnnouncer } from "@/shared/components/a11y/services/announcer.service"
import { resetScreenChange } from "../../../router/layouts/screen/services/screen-change.service"
import { ScreenChange } from "../../../router/layouts/screen"

beforeEach(() => {
  resetScreenChange()
  resetAnnouncer()
  document.body.innerHTML = ""
})
afterEach(cleanup)

function Screen({ label }: { label: string }) {
  return (
    <>
      <main id="main-content" aria-label={label} />
      <ScreenChange />
    </>
  )
}

describe("ScreenChange", () => {
  it("names the tab after the screen on mount, without announcing the first screen", () => {
    render(<Screen label="Photo library" />)
    expect(getAnnouncerState().polite).toBe("")
    expect(document.title).toBe("Photo library — RONA")
  })

  it("announces the new screen when another one was shown before", () => {
    render(<Screen label="Welcome" />)
    cleanup()
    render(<Screen label="Photo library" />)
    expect(getAnnouncerState().polite).toBe("Photo library")
  })
})
