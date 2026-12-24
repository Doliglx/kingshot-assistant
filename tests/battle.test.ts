import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  applyMix,
  better,
  cleanMailId,
  extractRequest,
  gridMixes,
  mixFromPercents,
  mixOf,
  nearMixes,
  parseSimResult,
  sideTotals,
  typesIn,
  heroCandidates,
  isRally,
  joinerCandidates,
  joinersOf,
  leaderHeroes,
  parseCatalog,
  betterExpected,
  canShiftStats,
  shiftStats,
  availableHeroes,
  levelInput,
  reportGeneration,
  swapHero,
  withHeroes,
  withJoiners,
} from "../lib/battle-logic"

const request = () => ({
  battle: "event_tower",
  rally: true,
  attacker: {
    troops: [
      { type: "infantry", tier: 10, tg: 5, count: 300 },
      { type: "infantry", tier: 11, tg: 8, count: 100 },
      { type: "cavalry", tier: 10, tg: 7, count: 200 },
      { type: "archer", tier: 11, tg: 8, count: 400 },
    ],
    heroes: [{ hero: "Triton" }],
  },
  defender: { troops: [{ type: "infantry", tier: 11, tg: 8, count: 5 }] },
})

describe("simulateur : lecture des réponses", () => {
  it("reads the result and the real outcome of a report", () => {
    const r = parseSimResult({
      winner: "defender",
      win_chance: { attacker: 12.5, defender: 87.5, draw: 0 },
      runs: { count: 100, attacker_lost: { mean: 900 }, defender_lost: { mean: 300 } },
      expected: { attacker: { troops: 1000 }, defender: { troops: 2000 } },
      report: { actual: { winner: "defender", attacker: { lost: 1000 }, defender: { lost: 350 } } },
    })
    assert.equal(r.winner, "defender")
    assert.deepEqual(r.win, { attacker: 12.5, defender: 87.5, draw: 0 })
    assert.equal(r.defenderLost, 300)
    assert.equal(r.attackerTroops, 1000)
    assert.deepEqual(r.actual, { winner: "defender", attackerLost: 1000, defenderLost: 350 })
  })

  it("gives empty values for an unexpected answer", () => {
    const r = parseSimResult("nope")
    assert.equal(r.winner, null)
    assert.equal(r.defenderLost, null)
    assert.equal(r.actual, null)
    assert.equal(extractRequest({ request: { attacker: { troops: [] } } }), null)
    assert.ok(extractRequest({ request: request() }))
  })
})

describe("simulateur : répartitions", () => {
  it("counts each troop type and its share", () => {
    const t = sideTotals(request(), "attacker")
    assert.deepEqual(t, { infantry: 400, cavalry: 200, archer: 400 })
    assert.deepEqual(mixOf(t), { infantry: 0.4, cavalry: 0.2, archer: 0.4 })
  })

  it("keeps the total and the tier/TG mix inside each type", () => {
    const next = applyMix(request(), { infantry: 0.2, cavalry: 0.3, archer: 0.5 }, 100)
    const troops = (next.attacker as { troops: { type: string; tg: number; count: number }[] }).troops
    assert.deepEqual(
      troops.map((x) => [x.type, x.tg, x.count]),
      [
        ["infantry", 5, 150],
        ["infantry", 8, 50],
        ["cavalry", 7, 300],
        ["archer", 8, 500],
      ]
    )
    assert.equal(next.runs, 100)
    assert.equal("report" in next, false)
    // the defender and the heroes are not touched
    assert.deepEqual(next.defender, request().defender)
  })

  it("builds the 10 % grid and its neighbours", () => {
    const all = gridMixes(0.1, ["infantry", "cavalry", "archer"])
    assert.equal(all.length, 66)
    assert.ok(all.every((m) => Math.abs(m.infantry + m.cavalry + m.archer - 1) < 1e-9))
    const noCav = gridMixes(0.1, ["infantry", "archer"])
    assert.equal(noCav.length, 11)
    assert.ok(noCav.every((m) => m.cavalry === 0))
    const near = nearMixes({ infantry: 0.4, cavalry: 0.2, archer: 0.4 }, 0.05, 0.1, ["infantry", "cavalry", "archer"])
    assert.ok(near.length > 0 && near.every((m) => Math.abs(m.infantry - 0.4) <= 0.1 + 1e-9))
    assert.ok(!near.some((m) => m.infantry === 0.4 && m.cavalry === 0.2))
    assert.deepEqual(typesIn({ infantry: 1, cavalry: 0, archer: 2 }), ["infantry", "archer"])
  })

  it("ranks by wins, then by losses dealt", () => {
    const r = (win: number, lost: number) => parseSimResult({ win_chance: { attacker: win }, runs: { defender_lost: { mean: lost } } })
    assert.ok(better(r(10, 1), r(5, 999)))
    assert.ok(better(r(0, 300), r(0, 200)))
    assert.ok(!better(r(0, 200), r(0, 300)))
    assert.ok(better(r(0, 1), null))
  })

  it("checks typed percentages and mail IDs", () => {
    assert.deepEqual(mixFromPercents({ infantry: 40, cavalry: 15, archer: 45 }), { infantry: 0.4, cavalry: 0.15, archer: 0.45 })
    assert.equal(mixFromPercents({ infantry: 40, cavalry: 15, archer: 40 }), null)
    assert.equal(mixFromPercents({ infantry: -5, cavalry: 55, archer: 50 }), null)
    assert.equal(cleanMailId(" 1283343309176724 "), "1283343309176724")
    assert.equal(cleanMailId("12a"), null)
  })
})

describe("rally: leader heroes and joiners", () => {
  const catalog = parseCatalog({
    limits: { joiners_counted: 4, heroes_per_side: 3 },
    heroes: [
      { name: "Forrest", troop: "infantry", rarity: "rare", skills: [] },
      { name: "Triton", troop: "infantry", rarity: "mythic", widget: { name: "x" }, skills: [{ name: "Command of Power", joiner: true, modelled: true }] },
      { name: "Howard", troop: "infantry", rarity: "epic", skills: [{ name: "Defenders' Edge", joiner: true, modelled: true }] },
      { name: "Lotte", troop: "infantry", rarity: "mythic", widget: { name: "y" }, skills: [{ name: "Indefatigable", joiner: true, modelled: false }] },
      { name: "Petra", troop: "cavalry", rarity: "mythic", widget: { name: "z" }, skills: [{ name: "Evil Eye", joiner: true, modelled: true }] },
      { name: "Bad", troop: "dragon", skills: [] },
      { troop: "infantry" },
    ],
  })

  it("reads the catalog and skips unusable heroes", () => {
    assert.equal(catalog.heroes.length, 5)
    assert.equal(catalog.joinersCounted, 4)
    assert.equal(catalog.heroes.find((h) => h.name === "Howard")?.hasWidget, false)
    assert.deepEqual(joinerCandidates(catalog).map((h) => h.name), ["Triton", "Howard", "Petra"])
    assert.equal(parseCatalog(null).joinersCounted, 4)
  })

  it("detects a rally", () => {
    assert.equal(isRally({ rally: true, attacker: {} }), true)
    assert.equal(isRally({ attacker: { joiners: [{ hero: "Chenko", level: 5 }] } }), true)
    assert.equal(isRally({ rally: false, attacker: { joiners: [] } }), false)
  })

  const req = {
    report: "123",
    include: ["request"],
    rally: true,
    attacker: {
      troops: [{ type: "infantry", tier: 10, tg: 5, count: 10 }],
      heroes: [{ hero: "Triton", star: 30, widget: 10, skills: { a: 5 }, gear: [{ slot: 1 }] }, "Petra"],
      joiners: [{ hero: "Chenko", level: 5 }, { hero: "Petra", level: 4 }, { level: 3 }],
    },
  }

  it("reads leader heroes and joiners", () => {
    assert.deepEqual(leaderHeroes(req).map((h) => h.hero), ["Triton", "Petra"])
    assert.deepEqual(joinersOf(req), [{ hero: "Chenko", level: 5 }, { hero: "Petra", level: 4 }])
  })

  it("swaps a hero with the same investment, skills at max, widget only if it has one", () => {
    const howard = catalog.heroes.find((h) => h.name === "Howard")!
    const lotte = catalog.heroes.find((h) => h.name === "Lotte")!
    const triton = leaderHeroes(req)[0]
    assert.deepEqual(swapHero(triton, howard), { hero: "Howard", star: 30, gear: [{ slot: 1 }] })
    assert.deepEqual(swapHero(triton, lotte), { hero: "Lotte", star: 30, gear: [{ slot: 1 }], widget: 10 })
  })

  it("offers same-type mythic candidates not already taken", () => {
    const slot = leaderHeroes(req)[0]
    assert.deepEqual(heroCandidates(catalog, slot, ["Triton", "Petra"]).map((h) => h.name), ["Lotte"], "epic Howard is not a leader candidate")
    assert.deepEqual(heroCandidates(catalog, slot, ["Triton", "Lotte"]).map((h) => h.name), [])
    assert.deepEqual(heroCandidates(catalog, { hero: "Unknown" }, []), [])
  })

  it("builds requests without report and keeps the rest", () => {
    const a = withJoiners(withHeroes(req, [{ hero: "Lotte" }], 1000), [{ hero: "Petra", level: 5 }], 1000)
    assert.equal(a.report, undefined)
    assert.equal(a.include, undefined)
    assert.equal(a.runs, 1000)
    assert.equal(a.rally, true)
    const att = a.attacker as Record<string, unknown>
    assert.deepEqual(att.heroes, [{ hero: "Lotte" }])
    assert.deepEqual(att.joiners, [{ hero: "Petra", level: 5 }])
    assert.deepEqual(att.troops, req.attacker.troops)
    assert.equal((req.attacker.heroes as unknown[]).length, 2, "the original request is not changed")
  })

  it("ties on enemy losses: fewer own losses wins", async () => {
    const { better } = await import("../lib/battle-logic")
    const r = (dl: number, al: number) => ({ winner: null, win: { attacker: 100, defender: 0, draw: 0 }, runs: 100, attackerLost: al, defenderLost: dl, attackerTroops: null, defenderTroops: null, actual: null, expected: null, cards: {} })
    assert.equal(better(r(1000, 200), r(1000, 300)), true)
    assert.equal(better(r(1000, 300), r(1000, 200)), false)
    assert.equal(better(r(1001.5, 900), r(1000, 100)), true)
  })

  it("uses chosen levels for a replacement hero", () => {
    const lotte = catalog.heroes.find((h) => h.name === "Lotte")!
    const howard = catalog.heroes.find((h) => h.name === "Howard")!
    const triton = leaderHeroes(req)[0]
    assert.deepEqual(swapHero(triton, lotte, { star: 20, widget: 3 }), { hero: "Lotte", star: 20, gear: [{ slot: 1 }], widget: 3 })
    assert.deepEqual(swapHero(triton, howard, { star: 20, widget: 3 }), { hero: "Howard", star: 20, gear: [{ slot: 1 }] })
  })

  it("filters heroes by unlocked generation and by the player's list", () => {
    const cat = parseCatalog({
      heroes: [
        { name: "Amane", troop: "archer", generation: 1, skills: [] },
        { name: "Triton", troop: "infantry", generation: 6, skills: [] },
        { name: "Lotte", troop: "infantry", generation: 9, skills: [] },
        { name: "Old", troop: "infantry", skills: [] },
      ],
    })
    assert.equal(cat.heroes.find((h) => h.name === "Old")?.generation, 1)
    assert.deepEqual(availableHeroes(cat, 6, []).map((h) => h.name), ["Amane", "Triton", "Old"])
    assert.deepEqual(availableHeroes(cat, 9, ["Amane"]).map((h) => h.name), ["Triton", "Lotte", "Old"])
    assert.equal(reportGeneration({ attacker: { heroes: [{ hero: "Triton" }], joiners: [{ hero: "Amane", level: 5 }] } }, cat), 6)
    assert.equal(reportGeneration({ attacker: { joiners: [{ hero: "Lotte", level: 5 }] } }, cat), 9)
    assert.equal(reportGeneration({}, cat), 1)
  })

  it("reads level inputs within bounds", () => {
    assert.equal(levelInput("", 1, 30), undefined)
    assert.equal(levelInput("25", 1, 30), 25)
    assert.equal(levelInput("31", 1, 30), undefined)
    assert.equal(levelInput("0", 0, 10), 0)
    assert.equal(levelInput("2.5", 0, 10), undefined)
  })

  it("reads the expected fight and the hero cards", () => {
    const r = parseSimResult({
      winner: "attacker",
      expected: { attacker: { lost: 10, troops: 50 }, defender: { lost: 20, troops: 60 } },
      applied: { attacker: { heroes: [{ hero: "Petra", card: { attack: 330.23, defense: 330.23, lethality: 403.6, health: 375.8, basis: "gear" } }, { hero: "Bad", card: { attack: 1 } }] } },
    })
    assert.deepEqual(r.expected, { attackerLost: 10, defenderLost: 20 })
    assert.deepEqual(r.cards, { Petra: { attack: 330.23, defense: 330.23, lethality: 403.6, health: 375.8 } })
    assert.equal(parseSimResult({}).expected, null)
  })

  it("ranks close trials on the expected fight, not on the random average", () => {
    const r = (winner: "attacker" | "defender", exp: [number, number] | null, mean: number) => ({
      ...parseSimResult({ winner, runs: { defender_lost: { mean } } }),
      expected: exp && { attackerLost: exp[0], defenderLost: exp[1] },
    })
    assert.equal(betterExpected(r("defender", [9, 321], 302), r("defender", [9, 309], 315)), true)
    assert.equal(betterExpected(r("attacker", [9, 100], 0), r("defender", [9, 300], 0)), true, "a win comes first")
    assert.equal(betterExpected(r("attacker", [5, 100], 0), r("attacker", [9, 100], 0)), true, "then fewer own losses")
    assert.equal(betterExpected(r("defender", null, 2), r("defender", [9, 300], 1)), true, "falls back to the fights played")
  })
})

describe("stats des héros dans un rapport", () => {
  // Valeurs réelles d'un rapport : cavalerie brute avec Petra, fiches de Petra et de Thrud.
  const petra = { attack: 330.23, defense: 330.23, lethality: 403.6, health: 375.8 }
  const thrud = { attack: 484.35, defense: 484.35, lethality: 444.6, health: 416.8 }
  const buffs: Record<string, number> = {
    "10101": 103668, "10102": 103668, "10103": 107664, "10104": 122383, "10105": 68598, "10106": 67948, "10107": 90872, "10108": 87696,
    "10109": 103168, "10110": 98068, "10111": 124318, "10112": 102598, "10113": 38688, "10305": 1500, "10307": 1500,
  }
  const req = (rally: boolean, mode = "report") => ({ battle: "x", rally, attacker: { heroes: [{ hero: "Petra" }], bonus: { mode, buffs } }, defender: { bonus: { mode, buffs } } })
  const out = (r: Record<string, unknown>) => (r.attacker as { bonus: { buffs: Record<string, number> } }).bonus.buffs

  it("replaces the old hero's card by the new one's, for its troop type only", () => {
    const r = shiftStats(req(true), [{ troop: "cavalry", from: petra, to: thrud }])
    const b = out(r)
    assert.deepEqual([b["10105"], b["10106"], b["10107"], b["10108"]], [68598 + 15412, 67948 + 15412, 90872 + 4100, 87696 + 4100])
    assert.equal(b["10101"], buffs["10101"])
    assert.equal(b["10109"], buffs["10109"])
    assert.equal(b["10113"], buffs["10113"])
    assert.equal(b["10305"], undefined, "rally widget bonuses are left to the simulator")
    assert.equal(b["10307"], undefined)
    assert.deepEqual(r.defender, req(true).defender, "the defender is not touched")
    assert.equal(buffs["10105"], 68598, "input not changed")
  })

  it("swapping there and back gives the same stats", () => {
    const back = shiftStats(shiftStats(req(false), [{ troop: "cavalry", from: petra, to: thrud }]), [{ troop: "cavalry", from: thrud, to: petra }])
    assert.deepEqual(out(back), buffs)
  })

  it("leaves requests it cannot read alone", () => {
    assert.equal(canShiftStats(req(true)), true)
    assert.equal(canShiftStats(req(true, "overview")), false)
    assert.equal(canShiftStats({ attacker: {} }), false)
    const r = req(true, "overview")
    assert.equal(shiftStats(r, [{ troop: "cavalry", from: petra, to: thrud }]), r)
    const same = req(true)
    assert.equal(shiftStats(same, []), same)
  })
})
