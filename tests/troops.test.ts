import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { existsSync } from "node:fs"
import { TROOP_TYPES, sideTotals, troopRows } from "../lib/battle-logic"
import { MAX_TIER, troopImage } from "../lib/troops"

describe("troop icons", () => {
  it("has an icon for every type and tier", () => {
    for (const k of TROOP_TYPES) for (let t = 1; t <= MAX_TIER; t++) assert.ok(existsSync(`public${troopImage(k, t)}`), `${k} ${t}`)
  })
  it("keeps the tier within 1–11", () => {
    assert.equal(troopImage("archer", 0), "/troops/archer-1.webp")
    assert.equal(troopImage("cavalry", 14), "/troops/cavalry-11.webp")
    assert.equal(troopImage("infantry", Number.NaN), "/troops/infantry-11.webp")
  })
})

describe("troop rows", () => {
  const req = {
    attacker: {
      troops: [
        { type: "infantry", tier: 10, tg: 5, count: 100 },
        { type: "infantry", tier: 11, tg: 8, count: 50 },
        { type: "infantry", tier: 10, tg: 7, count: 20 },
        { type: "archer", tier: 9, tg: 0, count: 0 },
        { type: "dragon", tier: 9, tg: 0, count: 5 },
        "bad",
      ],
    },
    defender: { troops: [{ type: "cavalry", tier: 10, tg: 5, count: 300 }] },
  }
  it("sorts rows by tier then TG, drops empty rows", () => {
    assert.deepEqual(troopRows(req, "attacker", "infantry"), [
      { tier: 11, tg: 8, count: 50 },
      { tier: 10, tg: 7, count: 20 },
      { tier: 10, tg: 5, count: 100 },
    ])
    assert.deepEqual(troopRows(req, "attacker", "archer"), [])
  })
  it("totals each side", () => {
    assert.deepEqual(sideTotals(req, "attacker"), { infantry: 170, cavalry: 0, archer: 0 })
    assert.deepEqual(sideTotals(req, "defender"), { infantry: 0, cavalry: 300, archer: 0 })
    assert.deepEqual(sideTotals({}, "defender"), { infantry: 0, cavalry: 0, archer: 0 })
  })
})
