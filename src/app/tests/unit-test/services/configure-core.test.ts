/** The app hands core what core must not know: words, asset addresses and the build mode. */
import { expect, it } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { configureCore } from "@/app/services/configure-core.service"
import { aiConfig } from "@/core/ai/services"
import { IdbWriteError, idbFiles } from "@/core/storage/services"

await mockModule("idb-keyval", () => ({
  createStore: () => ({}),
  set: async () => Promise.reject(new Error("blocked"))
}))

it("words core's storage error in the interface language and hands the AI its addresses", async () => {
  configureCore()
  await expect(idbFiles.write("k", "v")).rejects.toThrow(/private browsing.*blocked/)
  expect(IdbWriteError.describe("x")).toContain("OPFS")
  expect(aiConfig.modelsBase).toBeUndefined() // the build's own model files
  expect((await aiConfig.ortWasm!()).wasm).toContain("ort-wasm-simd-threaded")
})
