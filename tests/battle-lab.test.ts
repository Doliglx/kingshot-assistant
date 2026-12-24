import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { canShiftStats, joinersOf, margin, parseCatalog, parseSimResult, shiftStats, sideTotals, type SimResult } from "../lib/battle-logic"
import { DEEP_GAP_MS, GAP_MS, release, reserve } from "../lib/battle-pacer"
import { balance, mixArmy, scaleArmy } from "../lib/battle-lab"
import { estimateStats, parallelFit, rankStats } from "../lib/battle-stats"
import { joinerAlerts } from "../lib/battle-alerts"
import { canSearchAllRound, estimateAllRound, searchAllRound, type AllRoundOptions } from "../lib/battle-allround"
import { buildFight, emptyFight, readNumber, sanitizeFight, swapRoles, tierRows, widgetGaps, type ManualFight } from "../lib/battle-manual"
import { HEROES } from "../lib/heroes"

type Rec = Record<string, unknown>
const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b} (±${eps})`)
const TYPES = ["infantry", "cavalry", "archer"] as const
const STATS = ["attack", "defense", "lethality", "health"] as const

const J = (n: string) => [{ name: n, joiner: true, modelled: true }]
const H = (name: string, troop: string, generation: number, skill: string, rarity = "mythic") => ({ name, troop, rarity, generation, widget: { n: 1 }, skills: J(skill) })
const catalog = parseCatalog({
  limits: { joiners_counted: 4 },
  heroes: [
    H("Triton", "infantry", 6, "Command of Power"),
    H("Alcar", "infantry", 4, "Rescuing Hands"),
    H("Petra", "cavalry", 3, "Evil Eye"),
    H("Thrud", "cavalry", 5, "Battle Hunger"),
    H("Yang", "archer", 6, "Avalanche"),
    H("Rosa", "archer", 4, "Chaos Gambit"),
    H("Chenko", "cavalry", 1, "Stand of Arms", "epic"),
    H("Saul", "archer", 1, "Taskforce Training"),
  ],
})

/** Une armée de rapport : stats brutes égales pour tous les types. */
const army = (heroes: string[], joiners: string[], counts: number[], raw = 1000): Rec => {
  const buffs: Record<string, number> = {}
  TYPES.forEach((_, i) => STATS.forEach((_s, j) => (buffs[String(10101 + 4 * i + j)] = raw * 100)))
  return {
    troops: TYPES.map((type, i) => ({ type, tier: 10, tg: 5, count: counts[i] })).filter((t) => t.count > 0),
    bonus: { mode: "report", buffs },
    heroes: heroes.map((hero) => ({ hero, star: 30, widget: 10 })),
    joiners: joiners.map((hero) => ({ hero, level: 5 })),
  }
}
const request = (): Rec => ({
  battle: "tower",
  rally: true,
  attacker: army(["Alcar", "Petra", "Rosa"], ["Chenko", "Chenko", "Petra", "Saul"], [500000, 200000, 300000]),
  defender: army(["Triton", "Thrud", "Yang"], ["Chenko"], [900000, 300000, 300000]),
})

/**
 * Faux simulateur : chaque camp a une force = effectif × (dégâts × résistance)^½ × héros × joiners.
 * Les dégâts comptent selon la part d'archers, la résistance selon la part d'infanterie.
 */
const HERO: Record<string, number> = { Triton: 1.2, Thrud: 1.15, Yang: 1.25 }
const CARD: Record<string, number> = { Triton: 600, Alcar: 500, Petra: 300, Thrud: 500, Yang: 600, Rosa: 500, Chenko: 0, Saul: 0 }
type Side = { troops: { type: string; count: number }[]; heroes: { hero: string }[]; joiners?: { hero: string }[]; bonus: { buffs: Record<string, number> } }
const statsOf = (a: Side) =>
  Object.fromEntries(TYPES.map((t, i) => [t, Object.fromEntries(STATS.map((s, j) => [s, (1 + (a.bonus.buffs[String(10101 + 4 * i + j)] ?? 0) / 10000) * 1.27 * 100 - 100]))])) as Record<string, Record<string, number>>
const WEIGHT = { hit: { infantry: 0.1, cavalry: 0.3, archer: 0.6 }, hold: { infantry: 0.7, cavalry: 0.1, archer: 0.2 } }
const power = (a: Side): number => {
  const n = a.troops.reduce((s, t) => s + t.count, 0)
  const st = statsOf(a)
  const mult = (w: Record<string, number>, x: string, y: string) => TYPES.reduce((s, t) => s * ((1 + st[t][x] / 100) * (1 + st[t][y] / 100)) ** w[t], 1)
  const inf = (a.troops.find((t) => t.type === "infantry")?.count ?? 0) / n
  const js = new Set((a.joiners ?? []).slice(0, 4).map((j) => j.hero))
  return n * Math.sqrt(mult(WEIGHT.hit, "attack", "lethality") * mult(WEIGHT.hold, "defense", "health")) * a.heroes.reduce((m, h) => m * (HERO[h.hero] ?? 1), 1) * (1 + 0.1 * js.size) * (1 - 2 * (inf - 0.5) ** 2)
}
const fakeSim = (calls: Rec[] = []) => async (body: Rec): Promise<SimResult> => {
  calls.push(body)
  const at = body.attacker as Side
  const df = body.defender as Side
  const n = at.troops.reduce((s, t) => s + t.count, 0)
  const m = df.troops.reduce((s, t) => s + t.count, 0)
  const lead = Math.max(-1, Math.min(1, 2 * Math.log(power(at) / power(df))))
  const win = 50 + 50 * lead
  const applied = (a: Side) => ({ heroes: a.heroes.map((h) => ({ hero: h.hero, card: Object.fromEntries(STATS.map((s) => [s, CARD[h.hero]])) })) })
  return parseSimResult({
    winner: lead > 0 ? "attacker" : "defender",
    win_chance: { attacker: win, defender: 100 - win, draw: 0 },
    runs: { count: body.runs, attacker_lost: { mean: n * (0.6 - lead / 2) }, defender_lost: { mean: m * (0.6 + lead / 2) } },
    expected: { attacker: { troops: n, lost: n / 2 }, defender: { troops: m, lost: m / 2 } },
    final_stats: { attacker: statsOf(at), defender: statsOf(df) },
    applied: { attacker: applied(at), defender: applied(df) },
  })
}

describe("battle lab: armies", () => {
  it("scales one camp only", () => {
    const q = scaleArmy(request(), "defender", 0.5, 100)
    assert.deepEqual(sideTotals(q, "defender"), { infantry: 450000, cavalry: 150000, archer: 150000 })
    assert.deepEqual(sideTotals(q, "attacker"), sideTotals(request(), "attacker"))
    assert.equal(q.runs, 100)
  })
  it("changes the mix, and borrows tiers for a missing type", () => {
    const q = request()
    q.defender = { ...(q.defender as Rec), troops: [{ type: "infantry", tier: 11, tg: 8, count: 1000 }] }
    const out = mixArmy(q, "defender", { infantry: 0.6, cavalry: 0.4, archer: 0 }, 100)
    assert.deepEqual((out.defender as Rec).troops, [
      { type: "infantry", tier: 11, tg: 8, count: 600 },
      { type: "cavalry", tier: 11, tg: 8, count: 400 },
    ])
  })
  it("swaps the defender's hero stats without touching the attacker's", () => {
    const q = request()
    ;((q.defender as Side).bonus.buffs)["10303"] = 1500
    const card = (v: number) => ({ attack: v, defense: v, lethality: v, health: v })
    const out = shiftStats(q, [{ troop: "cavalry", from: card(500), to: card(300) }], "defender")
    const buffs = (out.defender as Side).bonus.buffs
    assert.equal(buffs["10105"], 80000)
    assert.equal(buffs["10303"], undefined, "the old hero's widget bonus is left to the simulator")
    assert.deepEqual(out.attacker, q.attacker)
    assert.ok(canShiftStats(q, "defender"))
  })
  it("finds the enemy size that makes the fight close", async () => {
    const q = request()
    for (const camp of ["attacker", "defender"] as const) {
      const enemy = camp === "attacker" ? "defender" : "attacker"
      const b = await balance((k) => scaleArmy(q, enemy, k, 100), camp, fakeSim())
      assert.ok(b.close)
      near(margin(await fakeSim()(scaleArmy(q, enemy, b.scale, 100)), camp)!, 0, 0.1)
    }
  })
})

describe("battle lab: pace", () => {
  it("one short call per second, long calls 5 s apart", () => {
    const p = { next: 0, nextDeep: 0 }
    assert.deepEqual([1, 2, 3].map(() => reserve(p, false, 1000)), [1000, 1000 + GAP_MS, 1000 + 2 * GAP_MS])
    const q = { next: 0, nextDeep: 0 }
    assert.deepEqual([1, 2, 3].map(() => reserve(q, true, 0)), [0, DEEP_GAP_MS, 2 * DEEP_GAP_MS])
  })
  it("queued long calls leave room for short ones, never above 60 a minute", () => {
    const p = { next: 0, nextDeep: 0 }
    const at = [...Array(12)].map(() => reserve(p, true, 0)).concat([...Array(60)].map(() => reserve(p, false, 0)))
    assert.ok(at[12] < 2000, "the first short call does not wait for the long ones")
    for (const t of at) assert.ok(at.filter((x) => x >= t && x < t + 60000).length <= 60)
  })
  it("a stop gives the unused slots back", () => {
    const p = { next: 0, nextDeep: 0 }
    for (let i = 0; i < 10; i++) reserve(p, true, 0)
    release(p, 1000)
    assert.ok(reserve(p, true, 1000) <= 1000 + DEEP_GAP_MS)
  })
})

describe("stat priorities", () => {
  it("fits parallel lines", () => {
    const line = (a: number) => [-0.1, 0, 0.1].map((x) => ({ x, y: a - 2 * x }))
    const fit = parallelFit([line(0), line(0.2), line(-0.1)])!
    near(fit[1], 0.1, 1e-9)
    near(fit[2], -0.05, 1e-9)
    assert.equal(parallelFit([[{ x: 0, y: -1 }, { x: 1, y: -1 }]]), null, "a lost fight has no slope")
  })
  it("ranks the stats by what they bring, in % of troops", async () => {
    const calls: Rec[] = []
    const r = await rankStats(request(), "attacker", { sim: fakeSim(calls) })
    assert.ok(r.close)
    assert.equal(r.rows.length, 12)
    // +50 points bruts sur 1 000 : +4,55 % de la stat. Force ∝ stat^(poids / 2).
    const want = { infantry: { hit: 0.1, hold: 0.7 }, cavalry: { hit: 0.3, hold: 0.1 }, archer: { hit: 0.6, hold: 0.2 } }
    for (const row of r.rows) {
      const w = want[row.troop][row.stat === "attack" || row.stat === "lethality" ? "hit" : "hold"]
      near(row.troopsPct, ((1150 / 1100) ** (w / 2) - 1) * 100, 0.05)
    }
    assert.equal(r.rows[0].troop, "infantry")
    assert.ok(["defense", "health"].includes(r.rows[0].stat))
    assert.equal(calls.filter((c) => c.runs === 1000).length, estimateStats(request(), "attacker").deep)
  })
  it("works for the defender, with the troop types present only", async () => {
    const q = request()
    q.defender = army(["Triton", "Yang"], [], [600000, 0, 400000])
    const r = await rankStats(q, "defender", { sim: fakeSim() })
    assert.equal(r.rows.length, 8)
    assert.ok(r.close && r.rows.every((x) => x.troop !== "cavalry"))
  })
})

describe("wasted joiners", () => {
  const res = (notes: string[]) => parseSimResult({ notes })
  const fight = (heroes: string[], joiners: string[]): Rec => ({ ...request(), attacker: army(heroes, joiners, [1, 1, 1]) })
  const dup = "Attacker: duplicate Evil Eye (500164) does not stack; only one copy acts"
  const useless = "Attacker: Crouching Tiger (500264) does nothing in real fights and adds nothing"
  it("counts the slots lost to duplicates", () => {
    assert.deepEqual(joinerAlerts(fight(["Alcar", "Thrud", "Rosa"], ["Petra", "Petra", "Petra", "Saul"]), res([dup])), [
      { camp: "attacker", kind: "duplicate", skill: "Evil Eye", hero: "Petra", lost: 2, leader: false },
    ])
  })
  it("a joiner identical to a leader is lost entirely", () => {
    const [a] = joinerAlerts(fight(["Alcar", "Petra", "Rosa"], ["Petra", "Saul"]), res([dup]))
    assert.equal(a.lost, 1)
    assert.equal(a.leader, true)
  })
  it("ignores joiners past the fourth and heroes who are only leaders", () => {
    assert.deepEqual(joinerAlerts(fight(["Alcar", "Petra", "Rosa"], ["Saul", "Saul", "Saul", "Saul", "Petra"]), res([dup])), [])
    assert.deepEqual(joinerAlerts(fight(["Alcar", "Petra", "Vivian"], ["Saul"]), res([useless])), [])
  })
  it("flags a joiner whose skill does nothing", () => {
    const [a] = joinerAlerts(fight(["Alcar", "Petra", "Rosa"], ["Vivian", "Saul"]), res([useless]))
    assert.deepEqual([a.kind, a.hero, a.lost], ["useless", "Vivian", 1])
  })
  it("reads the defender's side too", () => {
    const q = { ...request(), defender: army(["Triton", "Thrud", "Yang"], ["Petra", "Petra"], [1, 1, 1]) }
    assert.equal(joinerAlerts(q, res([dup.replace("Attacker", "Defender")]))[0].camp, "defender")
  })
  it("every skill named in the notes leads back to one hero", () => {
    const skills = HEROES.map((h) => h.joinerSkill).filter(Boolean)
    assert.equal(new Set(skills).size, skills.length)
  })
})

describe("all-round setup", () => {
  const opts: AllRoundOptions = { leaders: catalog.heroes, joinerPool: catalog.heroes, levelsOf: () => ({}), joinerLevel: 5, generation: 6 }
  for (const camp of ["attacker", "defender"] as const) {
    it(`finds the best heroes and mixed joiners (${camp})`, async () => {
      const q = request()
      if (camp === "defender") [q.attacker, q.defender] = [q.defender, q.attacker]
      const calls: Rec[] = []
      const phases: string[] = []
      const r = await searchAllRound(q, camp, catalog, opts, { sim: fakeSim(calls), progress: (p) => phases.at(-1) !== p && phases.push(p) })
      assert.deepEqual(r.heroes, ["Triton", "Thrud", "Yang"])
      assert.equal(new Set(r.joiners.slice(0, 4).map((j) => j.hero)).size, 4, "four different joiners are worth more here")
      near(r.mix.infantry, 0.5, 0.051)
      assert.equal(r.same, false)
      assert.equal(r.enemies.length, 5)
      assert.ok(r.best > r.now + 10)
      assert.ok(r.enemies.every((e) => e.close && e.best > 50 && e.now < 50), JSON.stringify(r.enemies))
      // Vrai rapport de force, relu dans les combats de la finale (stats des héros échangées comprises).
      const finals = calls.filter((c) => c.runs === 1000).map((c) => power(c[camp] as Side))
      near(r.troopsPct!, (Math.max(...finals) / Math.min(...finals) - 1) * 100, 8)
      assert.deepEqual(phases, ["stats", "balance", "heroes", "joiners", "mix", "confirm"])
      const est = estimateAllRound(q, camp, catalog, opts)
      assert.equal(calls.filter((c) => c.runs === 1000).length, est.deep)
      assert.ok(calls.length <= (est.quick + est.deep) * 1.15 && calls.length >= (est.quick + est.deep) * 0.6, `${calls.length} calls, ${est.quick + est.deep} announced`)
      // Le camp adverse garde ses joiners, et jamais le même appel deux fois.
      const enemy = camp === "attacker" ? "defender" : "attacker"
      assert.ok(calls.every((c) => joinersOf(c, enemy).length === joinersOf(q, enemy).length))
      assert.equal(new Set(calls.map((c) => JSON.stringify(c))).size, calls.length)
    })
  }
  it("a solo fight has no joiners", async () => {
    const q: Rec = { ...request(), battle: "city", rally: false }
    q.attacker = { ...(q.attacker as Rec), joiners: [] }
    const calls: Rec[] = []
    const r = await searchAllRound(q, "attacker", catalog, opts, { sim: fakeSim(calls) })
    assert.deepEqual(r.joiners, [])
    assert.equal(r.rally, false)
  })
  it("needs both armies' raw stats", () => {
    assert.ok(canSearchAllRound(request()))
    assert.ok(!canSearchAllRound({ ...request(), defender: { troops: [], bonus: { mode: "manual" } } }))
  })
})

describe("fight entered by hand", () => {
  const filled = (): ManualFight => {
    const f = emptyFight()
    const lead = { infantry: "Triton", cavalry: "Petra", archer: "Yang" }
    for (const camp of ["attacker", "defender"] as const)
      for (const k of TYPES) {
        const t = f[camp].troops[k]
        t.count = "100 000"
        t.hero = lead[k]
        for (const s of STATS) t.stats[s] = "1000,5"
      }
    return f
  }
  const built = (f: ManualFight) => {
    const b = buildFight(f)
    assert.ok("request" in b, JSON.stringify(b))
    return b.request
  }
  /** Stat affichée que le simulateur retrouve : (1 + brut) × (1 + spéciaux + widgets). */
  const back = (q: Rec, camp: string, key: number, special: number) => (100 + (q[camp] as Side).bonus.buffs[String(key)] / 100) * (1 + special / 100) - 100

  it("reads numbers as typed on a phone", () => {
    assert.equal(readNumber("186 790"), 186790)
    assert.equal(readNumber("1434,6"), 1434.6)
    assert.equal(readNumber("1434.6"), 1434.6)
    for (const bad of ["", "12a", "1.2.3", "-5"]) assert.equal(readNumber(bad), null)
  })
  it("takes the active widgets and special bonuses out of the stats shown", () => {
    const f = filled()
    f.attacker.special = { attack: "27", defense: "27", lethality: "27", health: "27" }
    const q = built(f)
    assert.equal(q.rally, true)
    // Attaque du rally : Petra (attaque +15) ; létalité : Yang (+15) ; défense et santé : rien.
    near(back(q, "attacker", 10101, 27 + 15), 1000.5, 0.02)
    near(back(q, "attacker", 10102, 27), 1000.5, 0.02)
    near(back(q, "attacker", 10103, 27 + 15), 1000.5, 0.02)
    assert.equal((q.attacker as Side).bonus.buffs["10121"], 2700)
    // Garnison : seul Triton (défense) agit.
    near(back(q, "defender", 10102, 15), 1000.5, 0.02)
    near(back(q, "defender", 10101, 0), 1000.5, 0.02)
  })
  it("takes out the enemy's penalties and the crystal skill, and names each bonus like a report does", () => {
    const f = filled()
    f.attacker.malus = { attack: "20", defense: "", lethality: "4,5", health: "" }
    f.attacker.widgets = { attack: "15", defense: "", lethality: "15", health: "" }
    f.attacker.crystal.attack = "15"
    f.defender.crystal.attack = "15"
    f.defender.widgets = { attack: "", defense: "15", lethality: "", health: "" }
    const q = built(f)
    const a = (q.attacker as Side).bonus.buffs
    const d = (q.defender as Side).bonus.buffs
    assert.deepEqual([a["10217"], a["10223"], a["10218"], a["10305"], a["10307"], a["10347"]], [2000, 450, undefined, 1500, 1500, undefined])
    assert.deepEqual([d["10347"], d["10302"], d["10217"]], [1500, 1500, undefined])
    // Défenseur, attaque : (1 + brute) × 1,15 de cristal / 1,20 de malus reçu.
    near(((100 + d["10101"] / 100) * 1.15) / 1.2 - 100, 1000.5, 0.02)
    near((100 + d["10103"] / 100) / 1.045 - 100, 1000.5, 0.02)
    // Attaquant : ses propres malus ne changent pas ses stats, et le cristal n'agit qu'en défense.
    near(back(q, "attacker", 10101, 15), 1000.5, 0.02)
  })
  it("the widgets read on a capture win over those of the heroes, and a gap is reported", () => {
    const f = filled()
    f.attacker.widgets = { attack: "7.5", defense: "", lethality: "15", health: "" }
    near(back(built(f), "attacker", 10101, 7.5), 1000.5, 0.02)
    assert.deepEqual(widgetGaps(f, "attacker"), [{ stat: "attack", seen: 7.5, chosen: 15 }])
    assert.deepEqual(widgetGaps(f, "defender"), [], "nothing read for this side")
  })
  it("an average level is split between two tiers", () => {
    assert.deepEqual(tierRows(10.6, 1000), [{ tier: 11, count: 600 }, { tier: 10, count: 400 }])
    assert.deepEqual(tierRows(11, 1000), [{ tier: 11, count: 1000 }])
    const f = filled()
    f.attacker.troops.infantry.tier = "9,8"
    f.attacker.troops.infantry.tg = "1"
    const rows = (built(f).attacker as { troops: Rec[] }).troops.filter((r) => r.type === "infantry")
    assert.deepEqual(rows, [{ type: "infantry", tier: 10, tg: 1, count: 80000 }, { type: "infantry", tier: 9, tg: 0, count: 20000 }])
    for (const bad of ["", "0", "11.1", "12", "x"]) {
      f.attacker.troops.infantry.tier = bad
      assert.ok("problems" in buildFight(f), bad)
    }
  })
  it("exchanges the roles without losing who is player 1", () => {
    const f = filled()
    f.attacker.troops.infantry.count = "5"
    const s = swapRoles(f)
    assert.equal(s.first, "defender")
    assert.equal(s.defender.troops.infantry.count, "5")
    assert.deepEqual(swapRoles(s), f)
  })
  it("solo and widget-free stats", () => {
    const f = filled()
    f.battle = "city"
    let q = built(f)
    assert.equal(q.rally, false)
    near(back(q, "attacker", 10101, 0), 1000.5, 0.02)
    near(back(q, "defender", 10102, 15), 1000.5, 0.02)
    f.defender.bare = true
    q = built(f)
    near(back(q, "defender", 10102, 0), 1000.5, 0.02)
    f.battle = "camp"
    f.defender.bare = false
    near(back(built(f), "defender", 10102, 0), 1000.5, 0.02)
  })
  it("joiners only count in a rally", () => {
    const f = filled()
    f.attacker.joiners = ["Chenko", "", "Saul", ""]
    assert.deepEqual(joinersOf(built(f)).map((j) => j.hero), ["Chenko", "Saul"])
    f.battle = "city"
    assert.deepEqual(joinersOf(built(f)), [])
  })
  it("lists what is missing", () => {
    const b = buildFight(emptyFight())
    assert.ok("problems" in b)
    assert.deepEqual(b.problems.map((p) => `${p.camp} ${p.kind}`), ["attacker no_troops", "defender no_troops"])
    const f = filled()
    f.defender.troops.archer.stats.health = ""
    f.attacker.troops.cavalry.tier = "12"
    const c = buildFight(f)
    assert.ok("problems" in c)
    assert.deepEqual(c.problems, [
      { camp: "attacker", kind: "tier", troop: "cavalry" },
      { camp: "defender", kind: "stat", troop: "archer", stat: "health" },
    ])
  })
  it("a type with no troops needs no stats", () => {
    const f = filled()
    f.attacker.troops.cavalry = { ...f.attacker.troops.cavalry, count: "", hero: "", stats: { attack: "", defense: "", lethality: "", health: "" } }
    assert.deepEqual(sideTotals(built(f), "attacker"), { infantry: 100000, cavalry: 0, archer: 100000 })
  })
  it("a damaged draft gives a safe form", () => {
    assert.deepEqual(sanitizeFight(null), emptyFight())
    const f = sanitizeFight({ battle: "x", attacker: { troops: { infantry: { hero: "Yang", count: 5, star: 99 } }, joiners: ["Nobody", "Saul"] } })
    assert.equal(f.battle, "rally")
    assert.equal(f.attacker.troops.infantry.hero, "", "an archer cannot lead the infantry")
    assert.equal(f.attacker.troops.infantry.star, 30)
    assert.deepEqual(f.attacker.joiners, ["", "Saul", "", ""])
    assert.deepEqual(sanitizeFight(JSON.parse(JSON.stringify(filled()))), filled())
    // Avant les bonus par stat, un brouillon n'avait qu'un nombre.
    assert.deepEqual(sanitizeFight({ attacker: { special: "27" } }).attacker.special, { attack: "27", defense: "27", lethality: "27", health: "27" })
  })
})
