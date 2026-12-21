import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { availableHeroes, parseCatalog, typeTotals, type SimResult } from "../lib/battle-logic"
import { DEEP_RUNS, estimateCalls, findBest, mixCounts, type SearchOptions } from "../lib/battle-search"

const J = (n: string) => [{ name: n, joiner: true, modelled: true }]
const catalog = parseCatalog({
  limits: { joiners_counted: 4 },
  heroes: [
    { name: "Triton", troop: "infantry", rarity: "mythic", generation: 6, widget: { scope: "defender" }, skills: J("Command of Power") },
    { name: "Lotte", troop: "infantry", rarity: "mythic", generation: 9, widget: { scope: "defender" }, skills: J("Indefatigable") },
    { name: "Petra", troop: "cavalry", rarity: "mythic", generation: 3, widget: { scope: "rally" }, skills: J("Evil Eye") },
    { name: "Yang", troop: "archer", rarity: "mythic", generation: 6, widget: { scope: "rally" }, skills: J("Avalanche") },
    { name: "Hilde", troop: "cavalry", rarity: "mythic", generation: 2, skills: J("Noble Path") },
    { name: "Amane", troop: "archer", rarity: "epic", generation: 1, skills: J("Tri-Phalanx") },
    { name: "Chenko", troop: "cavalry", rarity: "epic", generation: 1, skills: J("Stand of Arms") },
  ],
})

const request = (rally: boolean) => ({
  battle: rally ? "event_tower" : "city",
  rally,
  attacker: {
    troops: [
      { type: "infantry", tier: 10, tg: 5, count: 400000 },
      { type: "cavalry", tier: 10, tg: 5, count: 200000 },
      { type: "archer", tier: 10, tg: 5, count: 400000 },
    ],
    heroes: [{ hero: "Triton", star: 30, widget: 10 }, { hero: "Petra", star: 30, widget: 10 }, { hero: "Yang", star: 30, widget: 10 }],
    joiners: rally ? [{ hero: "Chenko", level: 5 }, { hero: "Chenko", level: 5 }] : [],
  },
  defender: { troops: [{ type: "infantry", tier: 10, tg: 5, count: 1500000 }] },
})

/** Faux simulateur déterministe : meilleur à 40 / 15 / 45, Lotte vaut mieux que Triton, Hilde > Amane > Chenko, doublons sans effet. */
function fakeSim(calls: Record<string, unknown>[]) {
  return async (body: Record<string, unknown>): Promise<SimResult> => {
    calls.push(body)
    const a = body.attacker as { troops: { type: string; count: number }[]; heroes: { hero: string; star?: number }[]; joiners?: { hero: string }[] }
    const t: Record<string, number> = { infantry: 0, cavalry: 0, archer: 0 }
    for (const r of a.troops) t[r.type] += r.count
    const n = t.infantry + t.cavalry + t.archer
    const f = (k: string) => t[k] / n
    let score = 300000 - 400000 * ((f("infantry") - 0.4) ** 2 + (f("cavalry") - 0.15) ** 2 + (f("archer") - 0.45) ** 2)
    if (a.heroes.some((h) => h.hero === "Lotte")) score += 20000
    const js = new Set((a.joiners ?? []).map((j) => j.hero))
    score += (js.has("Hilde") ? 8000 : 0) + (js.has("Amane") ? 5000 : 0) + (js.has("Chenko") ? 1000 : 0)
    return { winner: "defender", win: { attacker: 0, defender: 100, draw: 0 }, runs: body.runs as number, attackerLost: 600000, defenderLost: score, attackerTroops: n, defenderTroops: 1500000, actual: null }
  }
}

const opts = (maxGen: number): SearchOptions => {
  const usable = availableHeroes(catalog, maxGen, [])
  return { leaders: usable, joinerPool: usable, levelsOf: () => ({}), joinerLevel: 5 }
}

describe("findBest", () => {
  it("rally: best heroes, joiners and troop ratio, checked over 1 000 fights", async () => {
    const calls: Record<string, unknown>[] = []
    const phases = new Set<string>()
    const r = await findBest(request(true), catalog, opts(9), { sim: fakeSim(calls), progress: (p) => phases.add(p) })
    assert.deepEqual(r.heroes, ["Lotte", "Petra", "Yang"])
    assert.deepEqual(r.joiners.map((j) => j.hero), ["Hilde", "Amane", "Chenko"], "duplicates that add nothing are not kept")
    assert.deepEqual(r.mix, { infantry: 0.4, cavalry: 0.15, archer: 0.45 })
    assert.deepEqual(r.realHeroes, ["Triton", "Petra", "Yang"])
    assert.equal(r.same, false)
    assert.equal(r.best.runs, DEEP_RUNS)
    assert.equal(r.real.runs, DEEP_RUNS)
    assert.deepEqual([...phases], ["heroes", "joiners", "team", "mix", "confirm"])
    // The real report over 1 000 fights is asked first; every request drops the report id.
    assert.equal(calls[0].runs, DEEP_RUNS)
    assert.ok(calls.every((b) => b.report === undefined && b.rally === true))
    assert.ok(calls.every((b) => ((b.attacker as { joiners?: unknown[] }).joiners ?? []).length <= 4))
    // Defense-only widgets are 0 on the attacking side, for every hero compared.
    for (const b of calls) for (const h of (b.attacker as { heroes: { hero: string; widget?: number }[] }).heroes) {
      if (h.hero === "Triton" || h.hero === "Lotte") assert.equal(h.widget, 0)
    }
    assert.ok(calls.length <= estimateCalls(request(true), catalog, opts(9)) + 1, `${calls.length} calls`)
  })

  it("solo battle: no joiner step, battle type kept", async () => {
    const calls: Record<string, unknown>[] = []
    const r = await findBest(request(false), catalog, opts(9), { sim: fakeSim(calls) })
    assert.equal(r.rally, false)
    assert.deepEqual(r.joiners, [])
    assert.deepEqual(r.heroes, ["Lotte", "Petra", "Yang"])
    assert.ok(calls.every((b) => b.rally === false && (b.attacker as { joiners: unknown[] }).joiners.length === 0))
  })

  it("respects the unlocked generation", async () => {
    const calls: Record<string, unknown>[] = []
    const r = await findBest(request(true), catalog, opts(6), { sim: fakeSim(calls) })
    assert.deepEqual(r.heroes, ["Triton", "Petra", "Yang"], "Lotte (gen 9) is not tried")
    assert.ok(calls.every((b) => !(b.attacker as { heroes: { hero: string }[] }).heroes.some((h) => h.hero === "Lotte")))
  })

  it("keeps the report when nothing does better", async () => {
    const flat = async (body: Record<string, unknown>): Promise<SimResult> => ({ winner: null, win: { attacker: 0, defender: 100, draw: 0 }, runs: body.runs as number, attackerLost: 1, defenderLost: 1, attackerTroops: null, defenderTroops: null, actual: null })
    const r = await findBest(request(true), catalog, opts(9), { sim: flat })
    assert.equal(r.same, true)
    assert.deepEqual(r.heroes, r.realHeroes)
    assert.deepEqual(r.joiners, r.realJoiners)
  })

  it("turns a ratio into troop counts", () => {
    assert.deepEqual(mixCounts(request(true), { infantry: 0.4, cavalry: 0.15, archer: 0.45 }), { infantry: 400000, cavalry: 150000, archer: 450000 })
    assert.deepEqual(typeTotals(request(true)), { infantry: 400000, cavalry: 200000, archer: 400000 })
  })
})
