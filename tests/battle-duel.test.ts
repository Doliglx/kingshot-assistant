import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { duplicatesOf, parseCatalog, parseSimResult, type SimResult } from "../lib/battle-logic"
import { scaleArmy } from "../lib/battle-lab"
import { mirrored, mirrorRequest } from "./mirror"
import { compareHeroes, duelHeroes, duelTypes, duelVerdict, estimateDuel, mixForShare, type DuelOptions } from "../lib/battle-duel"

type Rec = Record<string, unknown>
const J = (n: string) => [{ name: n, joiner: true, modelled: true }]
const catalog = parseCatalog({
  limits: { joiners_counted: 4 },
  heroes: [
    { name: "Triton", troop: "infantry", rarity: "mythic", generation: 6, widget: { n: 1 }, skills: J("Command of Power") },
    { name: "Petra", troop: "cavalry", rarity: "mythic", generation: 3, widget: { n: 1 }, skills: J("Evil Eye") },
    { name: "Thrud", troop: "cavalry", rarity: "mythic", generation: 5, widget: { n: 1 }, skills: J("Battle Hunger") },
    { name: "Yang", troop: "archer", rarity: "mythic", generation: 6, widget: { n: 1 }, skills: J("Avalanche") },
    { name: "Chenko", troop: "cavalry", rarity: "epic", generation: 1, skills: J("Stand of Arms") },
  ],
})
const CARD: Record<string, number> = { Triton: 600, Petra: 300, Thrud: 500, Yang: 600 }

const request = (joiners: string[] = ["Chenko"], raw = true): Rec => {
  const buffs: Record<string, number> = { "10305": 1500, "10307": 1500 }
  ;["Triton", "Petra", "Yang"].forEach((h, i) => [0, 1, 2, 3].forEach((j) => (buffs[String(10101 + 4 * i + j)] = (700 + CARD[h]) * 100)))
  return {
    battle: "event_tower",
    rally: true,
    attacker: {
      troops: [
        { type: "infantry", tier: 10, tg: 5, count: 500000 },
        { type: "cavalry", tier: 10, tg: 5, count: 200000 },
        { type: "archer", tier: 10, tg: 5, count: 300000 },
      ],
      bonus: raw ? { mode: "report", buffs } : { mode: "manual" },
      heroes: ["Triton", "Petra", "Yang"].map((hero) => ({ hero, star: 30, widget: 10 })),
      joiners: joiners.map((hero) => ({ hero, level: 5 })),
    },
    defender: { troops: [{ type: "infantry", tier: 10, tg: 5, count: 3000000 }] },
  }
}

/** Faux simulateur : Petra a une force fixe, celle de Thrud croît avec la part de cavalerie ; Evil Eye ne se cumule pas. */
const fakeSim = (calls: Rec[]) => async (body: Rec): Promise<SimResult> => {
  calls.push(body)
  const at = body.attacker as { troops: { type: string; count: number }[]; heroes: { hero: string; star: number }[]; joiners?: { hero: string }[] }
  const n = at.troops.reduce((s, r) => s + r.count, 0)
  const cav = at.troops.filter((r) => r.type === "cavalry").reduce((s, r) => s + r.count, 0) / n
  const enemy = (body.defender as { troops: { count: number }[] }).troops.reduce((s, r) => s + r.count, 0)
  const lead = at.heroes[1].hero
  const js = new Set((at.joiners ?? []).map((j) => j.hero))
  let power = 1 + (lead === "Thrud" ? cav * 2 : 0.3)
  if (js.has("Petra") && lead !== "Petra") power += 0.3
  if (js.has("Chenko")) power += 0.1
  const strength = (power * n) / enemy
  const win = 100 / (1 + Math.exp(-12 * (strength - 1)))
  return parseSimResult({
    winner: win > 50 ? "attacker" : "defender",
    win_chance: { attacker: win, defender: 100 - win, draw: 0 },
    runs: { count: body.runs, attacker_lost: { mean: 5000 }, defender_lost: { mean: 100000 * power } },
    expected: { attacker: { troops: n, lost: 5000 }, defender: { troops: enemy, lost: 100000 * power } },
    notes: lead === "Petra" && js.has("Petra") ? ["Attacker: duplicate Evil Eye (500164) does not stack; only one copy acts"] : [],
    applied: { attacker: { heroes: at.heroes.map((h) => { const v = ((CARD[h.hero] ?? 0) * h.star) / 30; return { hero: h.hero, card: { attack: v, defense: v, lethality: v, health: v } } }) } },
  })
}
const opts = (o: Partial<DuelOptions> = {}): DuelOptions => ({ levelsOf: () => ({}), bestJoiners: false, joinerPool: catalog.heroes, joinerLevel: 5, ...o })
const res = (win: number, dealt = 1000, taken = 1000): SimResult => ({ ...parseSimResult({}), win: { attacker: win, defender: 100 - win, draw: 0 }, runs: 1000, defenderLost: dealt, attackerLost: taken })

describe("duelVerdict", () => {
  it("win chance decides when the gap is larger than luck", () => {
    assert.equal(duelVerdict(res(45), res(53)), "b")
    assert.equal(duelVerdict(res(53), res(45)), "a")
    assert.equal(duelVerdict(res(50), res(53)), "tie", "3 points over 1 000 fights can be luck")
  })
  it("losses decide only when the fight is already lost or won for both", () => {
    assert.equal(duelVerdict(res(0, 1000), res(0, 1100)), "b")
    assert.equal(duelVerdict(res(0, 1000), res(0, 1010)), "tie")
    assert.equal(duelVerdict(res(100, 1, 900), res(100, 1, 1000)), "a")
    assert.equal(duelVerdict(res(50, 1000), res(50, 2000)), "tie")
  })
})

describe("duel setup", () => {
  it("offers mythic heroes of the slot's type", () => {
    assert.deepEqual(duelTypes(request(), catalog), ["infantry", "cavalry", "archer"])
    assert.deepEqual(duelHeroes(request(), catalog, "cavalry").map((h) => h.name), ["Petra", "Thrud"])
  })
  it("changes one share and keeps the others in proportion", () => {
    const m = mixForShare({ infantry: 0.5, cavalry: 0.2, archer: 0.3 }, "cavalry", 0.6)!
    assert.ok(Math.abs(m.infantry - 0.25) < 1e-9 && Math.abs(m.archer - 0.15) < 1e-9 && m.cavalry === 0.6)
    assert.equal(mixForShare({ infantry: 0, cavalry: 1, archer: 0 }, "cavalry", 0.5), null)
  })
  it("scales only the defender", () => {
    const r = scaleArmy(request(), "defender", 0.5, 100) as { defender: { troops: { count: number }[] }; attacker: unknown }
    assert.equal(r.defender.troops[0].count, 1500000)
    assert.deepEqual(r.attacker, request().attacker)
  })
})

describe("compareHeroes", () => {
  it("finds the share where the best hero changes, in close fights against the same enemy", async () => {
    const calls: Rec[] = []
    const d = await compareHeroes(request(), catalog, "cavalry", "Petra", "Thrud", opts(), { sim: fakeSim(calls) })
    assert.equal(d.ownStats, true)
    assert.deepEqual(d.rows.map((r) => duelVerdict(r.a, r.b)), ["a", "a", "tie", "b", "b"])
    assert.ok(d.rows.every((r) => r.close && r.a.win.attacker >= 35 && r.a.win.attacker <= 65))
    const deep = calls.filter((c) => c.runs === 1000)
    assert.equal(deep.length, 12)
    for (let i = 0; i < deep.length; i += 2) assert.deepEqual(deep[i].defender, deep[i + 1].defender, "same enemy for both")
    const est = estimateDuel(request(), catalog, "cavalry", opts())
    assert.ok(calls.length <= est.quick + est.deep + 8, `${calls.length} calls`)
  })

  it("gives each hero its own stats, and recomputes rally widgets for both", async () => {
    const calls: Rec[] = []
    await compareHeroes(request(), catalog, "cavalry", "Petra", "Thrud", opts({ levelsOf: (n) => (n === "Thrud" ? { star: 15, widget: 5 } : {}) }), { sim: fakeSim(calls) })
    const [p, t] = calls.filter((c) => c.runs === 1000).map((c) => c.attacker as { heroes: Rec[]; bonus: { buffs: Record<string, number> } })
    assert.equal(p.bonus.buffs["10105"], 100000)
    assert.equal(t.bonus.buffs["10105"], 95000)
    assert.equal(t.heroes[1].star, 15)
    assert.ok([p, t].every((x) => x.bonus.buffs["10305"] === undefined && x.bonus.buffs["10101"] === 130000))
  })

  it("reports a joiner skill that does not stack with the leader's", async () => {
    const d = await compareHeroes(request(["Petra", "Chenko"]), catalog, "cavalry", "Petra", "Thrud", opts(), { sim: fakeSim([]) })
    assert.deepEqual(duplicatesOf(d.report.a, "attacker"), ["Evil Eye"])
    assert.deepEqual(duplicatesOf(d.report.b, "attacker"), [])
  })

  it("finds joiners for each hero, without a useless duplicate", async () => {
    const d = await compareHeroes(request(), catalog, "cavalry", "Petra", "Thrud", opts({ bestJoiners: true }), { sim: fakeSim([]) })
    assert.deepEqual(d.joiners.a.map((j) => j.hero), ["Chenko"])
    assert.deepEqual(d.joiners.b.map((j) => j.hero), ["Petra", "Chenko"])
  })

  it("still compares skills when the report's stats cannot be swapped", async () => {
    const d = await compareHeroes(request(["Chenko"], false), catalog, "cavalry", "Petra", "Thrud", opts(), { sim: fakeSim([]) })
    assert.equal(d.ownStats, false)
  })

  it("gives the same answer for player 2 when the armies are exchanged", async () => {
    const o = opts({ bestJoiners: true })
    const a = await compareHeroes(request(), catalog, "cavalry", "Petra", "Thrud", o, { sim: fakeSim([]) })
    const mirror = mirrorRequest(request())
    assert.deepEqual(duelTypes(mirror, catalog, "defender"), ["infantry", "cavalry", "archer"])
    assert.deepEqual(duelTypes(mirror, catalog), [], "player 1 has no hero there")
    const d = await compareHeroes(mirror, catalog, "cavalry", "Petra", "Thrud", { ...o, camp: "defender" }, { sim: mirrored(fakeSim([])) })
    assert.equal(d.camp, "defender")
    assert.equal(d.ownStats, true)
    assert.deepEqual(d.joiners, a.joiners)
    assert.deepEqual(d.rows.map((r) => r.a.win.defender), a.rows.map((r) => r.a.win.attacker))
    assert.deepEqual(d.rows.map((r) => duelVerdict(r.a, r.b, "defender")), a.rows.map((r) => duelVerdict(r.a, r.b)))
  })
})
