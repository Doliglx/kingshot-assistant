import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseSimResult, type StatName } from "../lib/battle-logic"
import { buildFight, emptyFight } from "../lib/battle-manual"
import { buildFrakJson, fileBase, frakTier, notSeenAtFrak, sidesFromFight, sidesFromManual } from "../lib/frak-json"
import { fightFromCaptures, retype, typeChoices } from "../lib/report-fight"
import { assignTypes, glyphGrid, iconCosts, matchDigit, type IconReading, type Reading } from "../lib/report-icons"
import { DIGIT_TEMPLATES, ICON_TEMPLATES } from "../lib/report-icon-templates"
import { findRoles, findStatRows, type BonusReading, type CaptureReading, type SideReading } from "../lib/report-ocr"
import { parseBadge, parseBonusLabel, parseBonusValue, parseCount, parseLevel, parseMailId, parseStat } from "../lib/report-text"

const ok = <T,>(value: T): Reading<T> => ({ value, confidence: 95 })
const icon = (type: number, troops: number, level: number, badge: number | null): IconReading => ({
  troops: ok(troops),
  level: ok(level),
  badge: ok(badge),
  costs: [40, 40, 40].map((c, i) => (i === type ? 3 : c)),
  thumb: "",
})
const side = (icons: IconReading[], first = 1000): SideReading => ({ icons, stats: Array.from({ length: 12 }, (_, i) => ok(first + i + 0.5)) })
const table = (left: SideReading, right: SideReading, mailId: string | null = null): CaptureReading => ({
  kind: "stats",
  left,
  right,
  mailId: mailId ? ok(mailId) : null,
  sourceWidth: 720,
})
const three = (n: number) => [icon(0, n, 10.6, 7), icon(1, n, 11, 8), icon(2, n, 10, 6)]
const bonus = (kind: BonusReading["kind"], stat: StatName, left: number, right: number): BonusReading => ({ kind, stat, left: ok(left), right: ok(right) })
const bonuses = (...lines: BonusReading[]): CaptureReading => ({ kind: "bonuses", lines, unread: 0, sourceWidth: 720 })

describe("reading the text of a report", () => {
  it("stats, with a repair when the point is lost", () => {
    assert.deepEqual(parseStat("+1514.3%"), { value: 1514.3 })
    assert.deepEqual(parseStat("+1401,0%"), { value: 1401 })
    assert.deepEqual(parseStat("15143"), { value: 1514.3, weak: true })
    for (const bad of ["", "abc", "1.2.3", "12", "15.143"]) assert.equal(parseStat(bad), null, bad)
  })
  it("troops, level, badge, mail ID", () => {
    assert.equal(parseCount("1,125,700")!.value, 1125700)
    assert.equal(parseCount("6 000")!.value, 6000)
    assert.deepEqual(parseLevel("Lv. 10.5"), { value: 10.5 })
    assert.deepEqual(parseLevel("Niv. 11,0"), { value: 11 })
    assert.deepEqual(parseLevel("Lv. 110"), { value: 11, weak: true })
    assert.equal(parseLevel("Lv. 0.5"), null)
    assert.deepEqual([parseBadge("8")!.value, parseBadge("10")!.value, parseBadge("0"), parseBadge("88")], [8, 10, null, null])
    assert.deepEqual(parseMailId("Mail ID: 1283343309170493"), { value: "1283343309170493" })
    assert.equal(parseMailId("12833433091704932")!.weak, true)
    assert.equal(parseMailId("Expires in 2027-01-06 15:50:58 UTC"), null)
  })
  it("special bonuses, in English and with the words of the French game", () => {
    assert.deepEqual([parseBonusValue("+20.00%")!.value, parseBonusValue("-4,50%")!.value, parseBonusValue("+0.00%")!.value], [20, -4.5, 0])
    const seen: [string, string][] = [
      ["Squads’ Attack Bonus", "squad attack"],
      ["Enemy Squads’ Defense", "malus defense"],
      ["Enemy Lethality Penalty (Pet)", "malus lethality"],
      ["Defender Squads’ Defense", "garrison defense"],
      ["Defender Squads’ Attack", "garrison attack"],
      ["Rally Squads’ Lethality", "rally lethality"],
      ["Health Bonus (Pet Skill)", "pet health"],
      ["Crystal Skill: Increases Defender\nSquad Attack", "crystal attack"],
      ["Bonus d’attaque des escouades", "squad attack"],
      ["Santé des escouades du défenseur", "garrison health"],
    ]
    for (const [text, want] of seen) {
      const b = parseBonusLabel(text)
      assert.equal(b && `${b.kind} ${b.stat}`, want, text)
    }
    assert.deepEqual(parseBonusLabel("Dragon Aerie Squads’ Lethality\nBoost"), { kind: "squad", stat: "lethality", extra: true })
    assert.equal(parseBonusLabel("ses include the following Speci"), null)
  })
})

describe("icons", () => {
  it("every known icon and digit is recognised", () => {
    for (const [type, t] of ICON_TEMPLATES) assert.equal(iconCosts(t).indexOf(Math.min(...iconCosts(t))), type)
    for (const [digit, g] of DIGIT_TEMPLATES) assert.equal(matchDigit(g)!.digit, digit)
    assert.equal(matchDigit("0".repeat(80))!.sure, false)
  })
  it("a digit keeps its shape at any size", () => {
    const one = (k: number) => {
      const g = new Uint8Array(20 * k * 20 * k).fill(255)
      for (let y = 4 * k; y < 16 * k; y++) for (let x = 9 * k; x < 12 * k; x++) g[y * 20 * k + x] = 0
      return glyphGrid(g, 20 * k, 20 * k)
    }
    assert.equal(one(1), one(3))
    assert.equal(glyphGrid(new Uint8Array(100).fill(255), 10, 10), null)
  })
  it("fewer than three icons: the picture decides, or the player", () => {
    assert.deepEqual(assignTypes([[40, 40, 3]]), { types: [2], sure: true })
    assert.deepEqual(assignTypes([[3, 40, 40], [40, 40, 3]]), { types: [0, 2], sure: true })
    assert.equal(assignTypes([[30, 32, 31]]).sure, false)
    assert.deepEqual(assignTypes([[30, 32, 31], [9, 9, 9], [1, 2, 3]]), { types: [0, 1, 2], sure: true })
  })
})

describe("finding the screens", () => {
  /** Image beige, avec des rectangles de couleur. */
  const image = (w: number, h: number, rects: [number, number, number, number, [number, number, number]][]) => {
    const data = new Uint8ClampedArray(w * h * 4)
    for (let i = 0; i < w * h; i++) data.set([236, 224, 208, 255], i * 4)
    for (const [x0, y0, rw, rh, c] of rects) for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) data.set([...c, 255], (y * w + x) * 4)
    return { data, w, h }
  }
  const GREEN: [number, number, number] = [40, 130, 40]
  const rows = (x: number, n: number, skip = -1) =>
    Array.from({ length: n }, (_, k) => k)
      .filter((k) => k !== skip)
      .flatMap((k) => [x, 720 - x - 70].map((at): [number, number, number, number, typeof GREEN] => [at, 300 + Math.round(k * 58.4), 70, 16, GREEN]))
  it("the 12 rows of stats, even with one missing", () => {
    for (const skip of [-1, 5]) {
      const ys = findStatRows(image(720, 1200, rows(130, 12, skip)), 1)!
      assert.equal(ys.length, 12)
      ys.forEach((y, k) => assert.ok(Math.abs(y - (308 + k * 58.4)) < 2, `row ${k}: ${y}`))
    }
    assert.equal(findStatRows(image(720, 1200, rows(130, 6)), 1), null)
    assert.equal(findStatRows(image(720, 1200, rows(75, 12)), 1), null, "the special bonuses start further left")
  })
  it("who attacks: red is the attacker, blue the defender", () => {
    const RED: [number, number, number] = [225, 90, 80]
    const BLUE: [number, number, number] = [90, 130, 220]
    const banner = (l: typeof RED, r: typeof RED) => image(720, 800, [[0, 200, 360, 200, l], [360, 200, 360, 200, r]])
    assert.deepEqual(findRoles(banner(RED, BLUE), 1), { leftAttacks: true })
    assert.deepEqual(findRoles(banner(BLUE, RED), 1), { leftAttacks: false })
    assert.equal(findRoles(banner(RED, RED), 1), null)
  })
})

describe("from captures to a fight", () => {
  it("fills both armies and keeps the heroes to be chosen", () => {
    const r = fightFromCaptures([table(side(three(100)), side(three(200), 2000), "1283343309176724")])!
    assert.equal(r.info.mailId, "1283343309176724")
    assert.equal(r.info.roleKnown, false)
    assert.deepEqual(r.info.warnings, [])
    const { attacker, defender, first } = r.fight
    assert.equal(first, "attacker")
    assert.deepEqual([attacker.troops.infantry.count, attacker.troops.infantry.tier, attacker.troops.infantry.tg], ["100", "10.6", "7"])
    assert.equal(attacker.troops.cavalry.stats.attack, "1004.5")
    assert.equal(defender.troops.archer.stats.health, "2011.5")
    assert.equal(attacker.troops.infantry.hero, "")
    assert.deepEqual(attacker.unsure, [])
    assert.ok("request" in buildFight(r.fight))
  })
  it("the overview or the special bonuses say who attacks", () => {
    const t = table(side(three(100)), side(three(200)))
    const roles = (...more: CaptureReading[]) => {
      const r = fightFromCaptures([t, ...more])!
      return [r.info.roleKnown, r.fight.first, r.fight[r.fight.first].troops.infantry.count]
    }
    assert.deepEqual(roles({ kind: "overview", leftAttacks: false, sourceWidth: 720 }), [true, "defender", "100"])
    assert.deepEqual(roles(bonuses(bonus("rally", "attack", 0, 15), bonus("squad", "attack", 20, 20))), [true, "defender", "100"])
    assert.deepEqual(roles(bonuses(bonus("crystal", "attack", 0, 15))), [true, "attacker", "100"])
    assert.deepEqual(roles(bonuses(bonus("squad", "attack", 20, 20))), [false, "attacker", "100"])
  })
  it("two overlapping captures of the bonuses count each line once", () => {
    const a = bonuses(bonus("squad", "attack", 20, 10), bonus("pet", "attack", 7, 8), bonus("malus", "attack", 20, 5))
    const b = bonuses(bonus("pet", "attack", 7, 8), bonus("rally", "lethality", 15, 0), bonus("crystal", "defense", 0, 15))
    const { fight, info } = fightFromCaptures([a, table(side(three(1)), side(three(1))), b])!
    assert.equal(info.bonuses, true)
    assert.equal(fight.attacker.special.attack, "27")
    assert.equal(fight.defender.special.attack, "18")
    assert.deepEqual([fight.attacker.malus.attack, fight.defender.malus.attack], ["20", "5"])
    assert.deepEqual([fight.attacker.widgets!.lethality, fight.defender.widgets!.lethality], ["15", ""])
    assert.deepEqual([fight.attacker.crystal.defense, fight.defender.crystal.defense], ["", "15"])
  })
  it("a doubtful value is kept and marked", () => {
    const s = side(three(100))
    s.stats[4] = { value: 377.2, confidence: 60 }
    s.stats[5] = { value: null, confidence: 0 }
    s.icons[2].badge = { value: 6, confidence: 50 }
    const { fight } = fightFromCaptures([table(s, side(three(1)))])!
    assert.deepEqual(fight.attacker.unsure, ["cavalry-attack", "cavalry-defense", "archer-tg"])
    assert.equal(fight.attacker.troops.cavalry.stats.attack, "377.2")
    assert.equal(fight.attacker.troops.cavalry.stats.defense, "")
  })
  it("an army without cavalry, and a type corrected by the player", () => {
    const two = [icon(0, 10, 10, 5), { ...icon(2, 20, 10, 5), costs: [30, 31, 29] }]
    const { fight, info } = fightFromCaptures([table(side(two), side(three(1)))])!
    assert.equal(info.players[0].sure, false)
    assert.deepEqual(typeChoices(info.players[0]), [[0, 1], [0, 2], [1, 2]])
    const next = retype(fight, info, 0, [0, 1])
    assert.deepEqual([next.fight.attacker.troops.cavalry.count, next.fight.attacker.troops.archer.count], ["20", ""])
    assert.equal(next.info.players[0].sure, true)
    assert.equal(next.fight.attacker.troops.archer.stats.attack, "1008.5", "stats stay in their row")
  })
  it("nothing without the table of stats", () => {
    assert.equal(fightFromCaptures([{ kind: "unknown", sourceWidth: 720 }]), null)
  })
})

describe("Frakinator file", () => {
  const now = new Date(2026, 11, 7, 18, 13, 24)
  const fight = () => {
    const { fight } = fightFromCaptures([table(side(three(100)), side(three(200), 2000))])!
    fight.attacker.troops.infantry.hero = "Long Fei"
    fight.attacker.joiners = ["Chenko", "", "Wee & Woo", ""]
    return fight
  }
  it("a level in between goes up to the next tier", () => {
    assert.deepEqual([frakTier(10.1, 8), frakTier(11, 8), frakTier(10, 5), frakTier(10, 0), frakTier(8.4, 3)], ["t11-tg8", "t11-tg8", "t10-tg5", "t10", "t9"])
  })
  it("has the shape of the site's own files", () => {
    const s = sidesFromManual(fight())
    assert.ok("sides" in s)
    const text = buildFrakJson(s.sides, { name: "test", now, swap: false })
    const o = JSON.parse(text)
    assert.deepEqual(Object.keys(o), ["metadata", "player1", "player2", "simulation_params"])
    assert.deepEqual(o.metadata, { name: "test", timestamp: "20261207_181324" })
    assert.deepEqual(Object.keys(o.player1.stats).slice(0, 6), ["inf_troops", "inf_attack", "inf_defense", "inf_lethality", "inf_health", "cav_troops"])
    assert.deepEqual(o.player1.heroes, { inf_hero: "Longfei", cav_hero: "None", arc_hero: "None" })
    assert.deepEqual(o.player1.joiners, ["Chenko", "Weewoo", "None", "None"])
    assert.deepEqual(o.player1.troop_tiers, { inf: "t11-tg7", cav: "t11-tg8", arc: "t10-tg6" })
    assert.equal(o.player1.troop_tier, "t11-tg7")
    assert.ok(text.includes('"fcavmin": 0.0') && text.includes('"nbattles": 10,') && text.endsWith("}\n"))
  })
  it("player 1 is the left side, whatever the role, unless exchanged", () => {
    const { fight: f } = fightFromCaptures([table(side(three(100)), side(three(200))), { kind: "overview", leftAttacks: false, sourceWidth: 720 }])!
    const s = sidesFromManual(f)
    assert.ok("sides" in s)
    const troops = (swap: boolean) => {
      const o = JSON.parse(buildFrakJson(s.sides, { name: "x", now, swap }))
      return [o.player1.stats.inf_troops, o.player2.stats.inf_troops]
    }
    assert.deepEqual(troops(false), [100, 200])
    assert.deepEqual(troops(true), [200, 100])
  })
  it("a simulated fight gives the same average level and TG as the game shows", () => {
    const army = (count: number) => ({ troops: [{ type: "infantry", tier: 10, tg: 5, count: 612000 }, { type: "infantry", tier: 11, tg: 8, count }], heroes: [{ hero: "Triton" }], joiners: [{ hero: "Saul" }] })
    const four = { attack: 1702.94, defense: 1, lethality: 2, health: 3 }
    const result = parseSimResult({ final_stats: { attacker: { infantry: four }, defender: { infantry: four } } })
    const sides = sidesFromFight({ attacker: army(95000), defender: army(0) }, result, "attacker")!
    assert.equal(sides[0].troops.infantry.tier, "t11-tg5")
    assert.equal(sides[1].troops.infantry.tier, "t10-tg5")
    assert.equal(sides[0].troops.infantry.stats.attack, 1702.9)
    assert.deepEqual([sides[0].troops.infantry.hero, sides[0].joiners], ["Triton", ["Saul"]])
    assert.equal(sidesFromFight({ attacker: army(1), defender: army(1) }, parseSimResult({}), "attacker"), null)
  })
  it("file name: typed, cleaned, or by default", () => {
    assert.equal(fileBase("  Mon rapport 12.json ", now), "Mon_rapport_12")
    assert.equal(fileBase("../../a:b", now), "ab")
    assert.equal(fileBase(" ", now), "battle_20261207_181324")
  })
  it("says what is missing, and which names the site's menus did not show", () => {
    assert.ok("problems" in sidesFromManual(emptyFight()))
    const f = fight()
    f.attacker.troops.archer.hero = "Theia"
    f.attacker.joiners = ["Vivian", "Saul", "", ""]
    const s = sidesFromManual(f)
    assert.ok("sides" in s)
    assert.deepEqual(notSeenAtFrak(s.sides), ["Theia", "Vivian (joiner)"])
  })
})
