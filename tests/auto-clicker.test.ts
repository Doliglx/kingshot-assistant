import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { exportConfig, importConfigs, sanitizeConfig, terrorTemplate } from "../lib/auto-clicker"

describe("macro screen size", () => {
  it("keeps the screen the positions were placed on", () => {
    const c = sanitizeConfig({ name: "a", refWidth: 1080, refHeight: 2340, targets: [{ x: 10, y: 20 }] })
    assert.equal(c?.refWidth, 1080)
    assert.equal(c?.refHeight, 2340)
  })

  it("drops a screen size that is incomplete or implausible", () => {
    const lone = sanitizeConfig({ name: "a", refWidth: 1080, targets: [] })
    assert.equal(lone?.refWidth, null)
    assert.equal(lone?.refHeight, null)
    const tiny = sanitizeConfig({ name: "a", refWidth: 5, refHeight: 2340, targets: [] })
    assert.equal(tiny?.refWidth, null)
    assert.equal(tiny?.refHeight, null)
  })

  it("older macros have no recorded screen", () => {
    const c = sanitizeConfig({ name: "old", targets: [{ x: 1, y: 2 }] })
    assert.equal(c?.refWidth, null)
    assert.equal(c?.refHeight, null)
  })

  it("the Terror template records the 1080 x 2340 screen", () => {
    const c = terrorTemplate("Terror")
    assert.equal(c.refWidth, 1080)
    assert.equal(c.refHeight, 2340)
  })

  it("export and import keep the screen size", () => {
    const [back] = importConfigs(exportConfig(terrorTemplate("Terror"))) ?? []
    assert.equal(back?.refWidth, 1080)
    assert.equal(back?.refHeight, 2340)
  })
})
