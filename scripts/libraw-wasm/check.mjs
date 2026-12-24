/**
 * Real-WASM checks of RONA's LibRaw fixes, in headless Chromium:
 *   ../scripts/fulltest.sh rona node scripts/libraw-wasm/check.mjs <samples> [vendorDir]
 * <samples> holds CC0 files from https://raw.pixls.us/data/ that are too big for the repo:
 * x3f.x3f (Sigma/DP1), quattro.x3f (dp2 Quattro), dcr.dcr (Kodak DCS760C), crw.crw (a PowerShot G1 CRW),
 * srf.srf (Sony DSC-F828), kdc.kdc (Kodak DC120).
 */
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { chromium } from "@playwright/test"

const samples = process.argv[2]
const vendor = process.argv[3] ?? "src/core/codecs/decode/vendor/libraw"
if (!samples) throw new Error("usage: check.mjs <samples folder> [vendor folder]")

const server = http.createServer((req, res) => {
  const [, dir, name] = req.url.split("/")
  const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" }
  const file = dir && path.join(dir === "s" ? samples : vendor, path.basename(name))
  if (file && !fs.existsSync(file)) return res.writeHead(404, headers).end()
  const type = !file ? "text/html" : file.endsWith(".js") ? "text/javascript" : "application/wasm"
  res.writeHead(200, { ...headers, "Content-Type": type })
  if (!file) return res.end()
  fs.createReadStream(file).pipe(res)
})
await new Promise(ok => server.listen(0, "127.0.0.1", ok))
const browser = await chromium.launch()
let failed = 0
try {
  const page = await browser.newPage()
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  // The as-shot temperature as parseRawColor() derives it (McCamy), from the multipliers and LibRaw's cam_xyz.
  await page.addScriptTag({
    content: `function asShotKelvin({ cam_mul: m, cam_xyz: x }) {
      if (!x[0][0]) return null // Sigma's matrix here is diagonal: the file's white mapped to its neutral
      const [X, Y, Z] = [0, 1, 2].map(i => m[1] / m[i] / x[i][i])
      const n = (X / (X + Y + Z) - 0.332) / (0.1858 - Y / (X + Y + Z))
      return Math.round(449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33)
    }`
  })
  /** Metadata and half-size pixels of a sample, or the error LibRaw reported. */
  const decode = (name, keep) =>
    page.evaluate(
      async ({ name, keep }) => {
        const { default: LibRaw } = await import("/v/index.js")
        const raw = new LibRaw()
        try {
          let bytes = new Uint8Array(await (await fetch("/s/" + name)).arrayBuffer())
          if (keep) bytes = bytes.slice(0, keep)
          await raw.open(bytes, { useCameraWb: true, outputColor: 0, outputBps: 16, halfSize: true })
          const meta = await raw.metadata(true)
          const image = await raw.imageData()
          const c = meta.color_data
          /* Mean linear green of a block, a tenth of each side, at a relative position. */
          const green = (fx, fy) => {
            const { data, width, height, colors } = image
            const [w, h] = [width / 10, height / 10].map(Math.floor)
            let sum = 0
            for (let y = 0; y < h; y++)
              for (let x = 0; x < w; x++) {
                const v =
                  data[
                    ((Math.floor(fy * (height - h)) + y) * width + Math.floor(fx * (width - w)) + x) * colors + 1
                  ] / 65535
                sum += v < 0.081 ? v / 4.5 : ((v + 0.099) / 1.099) ** (1 / 0.45)
              }
            return sum / (w * h)
          }
          return {
            corner: green(0.02, 0.02) / green(0.5, 0.25),
            kelvin: asShotKelvin(c),
            model: meta.camera_model,
            size: [meta.width, meta.height],
            out: image && [image.width, image.height, image.colors],
            wb: c.cam_mul[0],
            ev: c.dng_levels.baseline_exposure
          }
        } catch (error) {
          return { error: error.message }
        } finally {
          raw.dispose()
        }
      },
      { name, keep }
    )
  const check = (label, ok, got) => {
    if (!ok) failed++
    console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok ? "" : " " + JSON.stringify(got)}`)
  }
  const x3f = await decode("x3f.x3f")
  check("x3f: white balance and ISO gain come from the file", x3f.wb > 0 && x3f.ev > 2, x3f)
  // The sky of this DP1 frame: its corner is 0.69 of the middle without the file's shading table, 0.78 with it.
  check("x3f: the shading table of the file is applied", x3f.corner > 0.74, x3f)
  // An overcast winter harbour: the camera neutralised a white far bluer than daylight.
  check("x3f: the as-shot temperature comes from the file", x3f.kelvin > 8000 && x3f.kelvin < 11000, x3f)
  const crw = await decode("crw.crw")
  check("crw: the camera model is read", crw.model === "PowerShot G1", crw)
  const srf = await decode("srf.srf")
  check("srf: 4 camera colours come out as 3", srf.out?.[2] === 3, srf)
  check("srf: half_size does not shrink the reported size", srf.size?.[0] === 3287, srf)
  const kdc = await decode("kdc.kdc")
  check("kdc: the reported width is the output width", kdc.size?.[0] === 1301, kdc)
  const dcr = await decode("dcr.dcr")
  check("dcr: the exposure comes from the file's 18 % grey level", Math.abs(dcr.ev - 0.99) < 0.01, dcr)
  const quattro = await decode("quattro.x3f")
  check("x3f: a Quattro states its as-shot temperature", quattro.kelvin > 5250 && quattro.kelvin < 5350, quattro)
  const broken = await decode("x3f.x3f", 5000)
  check("a damaged file reports why", /^LibRaw: \w+\(\) failed/.test(broken.error ?? ""), broken)
} finally {
  await browser.close()
  server.close()
}
process.exitCode = failed ? 1 : 0
