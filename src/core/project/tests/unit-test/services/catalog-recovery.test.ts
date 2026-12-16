// @vitest-environment node
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { hasValidBackup, readCatalog, recoverCatalog, updateCatalog } from "../../../services/catalog-file.service"
import { FakeDir } from "../../../../../test/fake-dir"

const fixture = (f: string) => readFileSync(join(process.cwd(), "design-system/lib/catalog-fixtures", f), "utf8")
const CATALOG = ".creative-suite.json"
const BAK = ".creative-suite.json.bak"

/** A project folder holding these files. */
function folder(files: Record<string, string>): FakeDir {
  const dir = new FakeDir()
  for (const [name, text] of Object.entries(files)) dir.put(name, text)
  return dir
}

const quarantined = (d: FakeDir) => [...d.files.keys()].filter(n => /^\.creative-suite\.corrupt-.+\.json$/.test(n))

describe("recovering a corrupt catalog (E2-8)", () => {
  it("restores a valid backup after quarantining the damaged file", async () => {
    const damaged = fixture("corrupt-truncated.json")
    const good = fixture("valid-full.json")
    const dir = folder({ [CATALOG]: damaged, [BAK]: good })
    expect(await hasValidBackup(dir.handle)).toBe(true)
    await recoverCatalog(dir.handle, "backup")
    expect(await dir.text(CATALOG)).toBe(good)
    const [q] = quarantined(dir)
    expect(await dir.text(q)).toBe(damaged)
    expect((await readCatalog(dir.handle)).status).toBe("valid")
  })

  it("starts a new catalog when there is no valid backup, keeping the damaged copy", async () => {
    const damaged = fixture("corrupt-truncated.json")
    const dir = folder({ [CATALOG]: damaged, [BAK]: "not json" })
    expect(await hasValidBackup(dir.handle)).toBe(false)
    await recoverCatalog(dir.handle, "fresh")
    expect(dir.files.has(CATALOG)).toBe(false)
    expect(await dir.text(quarantined(dir)[0])).toBe(damaged)
    expect(
      await updateCatalog(dir.handle, c => ((c.ext.x = 1), true), { app: "rona-photo", version: "test" })
    ).toBe("written")
    expect((await readCatalog(dir.handle)).status).toBe("valid")
  })

  it("restoring an invalid backup fails and leaves the damaged file where it is", async () => {
    const damaged = fixture("corrupt-truncated.json")
    const dir = folder({ [CATALOG]: damaged, [BAK]: damaged })
    await expect(recoverCatalog(dir.handle, "backup")).rejects.toThrow()
    expect(await dir.text(CATALOG)).toBe(damaged)
    expect(quarantined(dir)).toHaveLength(0)
  })

  it("leaves a catalog that is not damaged alone", async () => {
    const good = fixture("valid-full.json")
    const dir = folder({ [CATALOG]: good })
    await recoverCatalog(dir.handle, "fresh")
    expect(await dir.text(CATALOG)).toBe(good)
    expect(quarantined(dir)).toHaveLength(0)
  })
})

describe("a catalog that cannot be reached", () => {
  it("has no valid backup without one, and is not mistaken for absent when reading is refused", async () => {
    const dir = folder({})
    expect(await hasValidBackup(dir.handle)).toBe(false)
    dir.getFileHandle = async () => {
      throw new DOMException("permission revoked", "NotAllowedError")
    }
    await expect(readCatalog(dir.handle)).rejects.toThrow("permission revoked")
  })
})
