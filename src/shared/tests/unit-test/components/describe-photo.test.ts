import { describe, it, expect, afterEach } from "bun:test"
import { describePhoto } from "@/shared/components/rating"
import { setLocale, t } from "@/shared/i18n"

afterEach(() => setLocale("en"))

const base = { fileName: "IMG_1.jpg", rating: 0, colorLabel: "none", flag: "none", enhanced: undefined } as const

describe("describePhoto", () => {
  it("is just the file name for an unmarked photo", () => {
    expect(describePhoto(base, t)).toBe("IMG_1.jpg")
  })

  it("adds rating, colour label, flag and AI status as text", () => {
    expect(describePhoto({ ...base, rating: 4, colorLabel: "red", flag: "pick" }, t)).toBe(
      "IMG_1.jpg, 4 stars, Red label, picked"
    )
    expect(describePhoto({ ...base, rating: 1, flag: "reject" }, t)).toBe("IMG_1.jpg, 1 star, rejected")
    expect(describePhoto({ ...base, enhanced: { mode: "x" } as never }, t)).toBe("IMG_1.jpg, AI enhanced")
  })

  it("announces a custom colour as its hex", async () => {
    expect(describePhoto({ ...base, colorLabel: "#14b8a6" }, t)).toBe("IMG_1.jpg, #14b8a6 label")
    await setLocale("id")
    expect(describePhoto({ ...base, colorLabel: "#14b8a6" }, t)).toBe("IMG_1.jpg, label #14b8a6")
  })

  it("follows the language", async () => {
    await setLocale("id")
    expect(describePhoto({ ...base, rating: 3, colorLabel: "green", flag: "pick" }, t)).toBe(
      "IMG_1.jpg, 3 bintang, label Hijau, terpilih"
    )
  })
})
