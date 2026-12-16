import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  exportConfig,
  healingTemplate,
  importConfigs,
  replaceLegacyTerror,
  sanitizeConfig,
  terrorTemplate,
} from "../lib/auto-clicker"
import { macroFileName } from "../lib/macro-io"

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

  it("the ready-made healing macro records the 1080 x 2340 screen", () => {
    const c = healingTemplate("Heal", "Heal")
    assert.equal(c.refWidth, 1080)
    assert.equal(c.refHeight, 2340)
  })

  it("names macro files from the macro name", () => {
    assert.equal(macroFileName("Multiple targets"), "kingshot-assistant-macro-Multiple-targets.json")
    assert.equal(macroFileName("Terror"), "kingshot-assistant-macro-Terror.json")
    assert.equal(macroFileName("Mélée !"), "kingshot-assistant-macro-Melee.json")
    assert.equal(macroFileName("???"), "kingshot-assistant-macro-macro.json")
  })

  it("replaces the Terror of earlier versions, keeping its id and place", () => {
    const old = { ...terrorTemplate("Terror"), id: "keep-me", refWidth: null, refHeight: null }
    const list = [healingTemplate("Heal", "Heal"), old]
    const out = replaceLegacyTerror(list, "Terror", [])
    assert.ok(out)
    assert.equal(out[0], list[0])
    assert.equal(out[1].id, "keep-me")
    assert.equal(out[1].refWidth, 1080)
    assert.equal(out[1].targets.length, 8)
  })

  it("leaves alone a Terror that already records its screen, and other macros", () => {
    const current = terrorTemplate("Terror")
    assert.equal(replaceLegacyTerror([current], "Terror", []), null)
    const other = { ...terrorTemplate("Terror"), refWidth: null, refHeight: null, targets: [] as never[] }
    assert.equal(replaceLegacyTerror([other], "Terror", []), null)
    const named = { ...terrorTemplate("Mine"), refWidth: null, refHeight: null }
    assert.equal(replaceLegacyTerror([named], "Terror", []), null)
  })

  it("export and import keep the screen size", () => {
    const [back] = importConfigs(exportConfig(terrorTemplate("Terror"))) ?? []
    assert.equal(back?.refWidth, 1080)
    assert.equal(back?.refHeight, 2340)
  })
})
