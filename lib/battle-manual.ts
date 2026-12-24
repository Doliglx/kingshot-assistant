// Un combat sans ID de mail : les deux armées recopiées à la main ou lues sur des captures
// (report-fight.ts), avec les stats affichées dans « Bonus Details ». Construit la même requête
// éditable que l'import d'un rapport.

import { CARD_STATS, TROOP_TYPES, otherCamp, type Camp, type StatName, type TroopType } from "./battle-logic"
import { HEROES, WIDGET_PCT, heroByName } from "./heroes"
import { MAX_STAR, MAX_WIDGET } from "./hero-roster"

type Rec = Record<string, unknown>

export const MANUAL_BATTLES = ["rally", "city", "camp"] as const
export type ManualBattle = (typeof MANUAL_BATTLES)[number]
/** Type de combat du simulateur, et qui y profite de ses widgets. */
const BATTLE: Record<ManualBattle, { key: string; rally: boolean; garrison: boolean }> = {
  rally: { key: "tower", rally: true, garrison: true },
  city: { key: "city", rally: false, garrison: true },
  camp: { key: "camp", rally: false, garrison: false },
}

export const MAX_TIER = 11
export const MAX_TG = 10
export const MANUAL_JOINERS = 4

/** Les champs restent du texte, tels que tapés ; ils sont lus au moment de simuler. */
export interface ManualTroop {
  count: string
  /** Niveau moyen de l'icône : « 10.6 » donne 40 % de tier 10 et 60 % de tier 11. */
  tier: string
  tg: string
  hero: string
  star: number
  widget: string
  stats: Record<StatName, string>
}
export interface ManualArmy {
  troops: Record<TroopType, ManualTroop>
  joiners: string[]
  /** Bonus spéciaux actifs hors widgets (ville, familier…), en %, par stat. */
  special: Bonuses
  /** Baisse infligée aux stats de l'ennemi, en %. */
  malus: Bonuses
  /** Compétences de cristal, actives pour le défenseur seulement (attaque et défense). */
  crystal: Bonuses
  /** Bonus de widgets lus sur la capture ; null : calculés d'après les héros choisis. */
  widgets: Bonuses | null
  /** Stats relevées sans widget actif (bête, camp, attaque solo) : le simulateur les ajoute. */
  bare: boolean
  /** Champs lus sur une capture et à vérifier : « infantry-count », « special-attack »… */
  unsure: string[]
}
export type Bonuses = Record<StatName, string>
/** Les bonus saisissables, hors widgets. */
export const BONUS_FIELDS = ["special", "malus", "crystal"] as const
export type BonusField = (typeof BONUS_FIELDS)[number]

export interface ManualFight {
  battle: ManualBattle
  /** Le camp du joueur 1 : celui de gauche sur le rapport. */
  first: Camp
  attacker: ManualArmy
  defender: ManualArmy
}

export const noBonus = (): Bonuses => ({ attack: "", defense: "", lethality: "", health: "" })
const emptyTroop = (): ManualTroop => ({
  count: "",
  tier: "10",
  tg: "5",
  hero: "",
  star: MAX_STAR,
  widget: String(MAX_WIDGET),
  stats: noBonus(),
})
const emptyArmy = (): ManualArmy => ({
  troops: { infantry: emptyTroop(), cavalry: emptyTroop(), archer: emptyTroop() },
  joiners: ["", "", "", ""],
  special: noBonus(),
  malus: noBonus(),
  crystal: noBonus(),
  widgets: null,
  bare: false,
  unsure: [],
})
export const emptyFight = (): ManualFight => ({ battle: "rally", first: "attacker", attacker: emptyArmy(), defender: emptyArmy() })

/** Le même combat avec les rôles échangés : l'attaquant devient le défenseur. */
export const swapRoles = (f: ManualFight): ManualFight => ({ ...f, first: otherCamp(f.first), attacker: f.defender, defender: f.attacker })

const text = (x: unknown, fallback: string): string => (typeof x === "string" ? x.slice(0, 12) : fallback)
const obj = (x: unknown): Rec => (x && typeof x === "object" && !Array.isArray(x) ? (x as Rec) : {})

/** N'importe quoi (brouillon gardé) → une saisie sûre. */
export function sanitizeFight(raw: unknown): ManualFight {
  const o = obj(raw)
  // Un brouillon d'avant les bonus par stat n'avait qu'un nombre, valable pour les quatre.
  const bonuses = (x: unknown): Bonuses => {
    const b = noBonus()
    for (const s of CARD_STATS) b[s] = typeof x === "string" ? text(x, "") : text(obj(x)[s], "")
    return b
  }
  const army = (x: unknown): ManualArmy => {
    const a = obj(x)
    const t = obj(a.troops)
    const base = emptyArmy()
    for (const k of TROOP_TYPES) {
      const r = obj(t[k])
      const d = base.troops[k]
      const hero = text(r.hero, "")
      d.count = text(r.count, "")
      d.tier = text(r.tier, d.tier)
      d.tg = text(r.tg, d.tg)
      d.hero = heroByName(hero)?.troop === k ? hero : ""
      d.star = typeof r.star === "number" && Number.isFinite(r.star) ? Math.min(MAX_STAR, Math.max(0, Math.round(r.star))) : MAX_STAR
      d.widget = text(r.widget, d.widget)
      d.stats = bonuses(r.stats)
    }
    const js = Array.isArray(a.joiners) ? a.joiners : []
    base.joiners = base.joiners.map((_, i) => (typeof js[i] === "string" && heroByName(js[i] as string)?.joinerSkill ? (js[i] as string) : ""))
    for (const k of BONUS_FIELDS) base[k] = bonuses(a[k])
    base.widgets = a.widgets && typeof a.widgets === "object" ? bonuses(a.widgets) : null
    base.bare = a.bare === true
    base.unsure = Array.isArray(a.unsure) ? a.unsure.filter((x) => typeof x === "string").slice(0, 40) : []
    return base
  }
  const battle = MANUAL_BATTLES.find((b) => b === o.battle) ?? "rally"
  return { battle, first: o.first === "defender" ? "defender" : "attacker", attacker: army(o.attacker), defender: army(o.defender) }
}

const DRAFT_KEY = "ks-assist-battle-manual-v1"
export function loadDraft(): ManualFight {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    return raw ? sanitizeFight(JSON.parse(raw)) : emptyFight()
  } catch {
    return emptyFight()
  }
}
export function saveDraft(f: ManualFight): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(f))
  } catch {
    // stockage indisponible : la saisie reste pour cette session
  }
}

/** « 186 790 » ou « 1434,6 » : un nombre, avec virgule ou point décimal. Null si vide ou invalide. */
export function readNumber(raw: string): number | null {
  const s = raw.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  return Number(s)
}
/** Le niveau d'une icône : 1 à 11, une décimale au plus. */
export function readTier(raw: string): number | null {
  const n = readNumber(raw)
  return n !== null && n >= 1 && n <= MAX_TIER ? Math.round(n * 10) / 10 : null
}

const readInt = (raw: string, min: number, max: number): number | null => {
  const n = readNumber(raw)
  return n !== null && Number.isInteger(n) && n >= min && n <= max ? n : null
}

export type ManualProblem =
  | { camp: Camp; kind: "no_troops" }
  | { camp: Camp; kind: "count" | "tier" | "widget"; troop: TroopType }
  | { camp: Camp; kind: "stat"; troop: TroopType; stat: StatName }
  | { camp: Camp; kind: "bonus"; field: BonusField; stat: StatName }

/** Héros proposés pour une place : du plus récent au plus ancien. */
export const manualHeroes = (troop: TroopType) =>
  HEROES.filter((h) => h.troop === troop && h.rarity !== "rare").sort((a, b) => b.generation - a.generation || a.name.localeCompare(b.name))
export const manualJoiners = () => HEROES.filter((h) => h.joinerSkill !== null).sort((a, b) => a.name.localeCompare(b.name))

/** Première clé brute (attaque, défense, létalité, santé) de chaque type. */
const RAW_KEY: Record<TroopType, number> = { infantry: 10101, cavalry: 10105, archer: 10109 }
/**
 * Clés des bonus de toute l'armée, par stat, retrouvées en comparant l'écran « Notes on Special Bonuses »
 * d'un rapport à la requête que le simulateur donne pour ce même rapport. Un malus est écrit, positif,
 * chez celui qui l'inflige.
 */
const BONUS_KEYS: Record<BonusField, readonly (number | null)[]> = {
  special: [10121, 10122, 10123, 10124],
  malus: [10217, 10218, 10223, 10224],
  crystal: [10347, 10348, null, null],
}
const WIDGET_KEY: Record<Camp, number> = { attacker: 10305, defender: 10301 }

/** Un bonus saisi, en % ; vide = 0, null si ce n'est pas un nombre. */
const readBonus = (raw: string): number | null => (raw.trim() === "" ? 0 : readNumber(raw))

/** Bonus que donnent les widgets des héros choisis dans ce combat, par stat, en %. */
export function heroWidgets(army: ManualArmy, camp: Camp, battle: ManualBattle): Record<StatName, number> {
  const out: Record<StatName, number> = { attack: 0, defense: 0, lethality: 0, health: 0 }
  const b = BATTLE[battle]
  const scope = camp === "attacker" ? (b.rally ? "rally" : null) : b.garrison ? "defender" : null
  if (!scope) return out
  for (const k of TROOP_TYPES) {
    const t = army.troops[k]
    const h = heroByName(t.hero)
    const lv = readInt(t.widget, 0, MAX_WIDGET) ?? 0
    if (!h?.widget || h.widget.scope !== scope || lv < 1) continue
    const stat = CARD_STATS.find((s) => s === h.widget!.stat)
    if (stat) out[stat] += WIDGET_PCT[lv - 1]
  }
  return out
}

/** Bonus des widgets déjà compris dans les stats affichées : ceux de la capture, sinon ceux des héros. */
function shownWidgets(army: ManualArmy, camp: Camp, battle: ManualBattle): Record<StatName, number> {
  if (army.widgets) {
    const [attack, defense, lethality, health] = CARD_STATS.map((s) => readBonus(army.widgets![s]) ?? 0)
    return { attack, defense, lethality, health }
  }
  return army.bare ? { attack: 0, defense: 0, lethality: 0, health: 0 } : heroWidgets(army, camp, battle)
}

/** Stats où les widgets des héros choisis ne donnent pas ce que montre la capture : un héros ou un niveau est faux. */
export function widgetGaps(f: ManualFight, camp: Camp): { stat: StatName; seen: number; chosen: number }[] {
  const army = f[camp]
  if (!army.widgets || TROOP_TYPES.every((k) => army.troops[k].hero === "")) return []
  const seen = shownWidgets(army, camp, f.battle)
  const chosen = heroWidgets(army, camp, f.battle)
  return CARD_STATS.filter((s) => Math.abs(seen[s] - chosen[s]) > 0.05).map((stat) => ({ stat, seen: seen[stat], chosen: chosen[stat] }))
}

/** Un niveau moyen de 10.6 : 60 % des troupes au tier 11, le reste au tier 10. */
export function tierRows(level: number, count: number): { tier: number; count: number }[] {
  const low = Math.floor(level + 1e-9)
  const high = Math.round(count * (level - low))
  return [
    { tier: low + 1, count: high },
    { tier: low, count: count - high },
  ].filter((r) => r.count > 0)
}

/** La requête du simulateur pour cette saisie, ou ce qui manque. */
export function buildFight(f: ManualFight): { request: Rec } | { problems: ManualProblem[] } {
  const problems: ManualProblem[] = []
  const b = BATTLE[f.battle]
  const army = (camp: Camp): Rec => {
    const a = f[camp]
    const buffs: Record<string, number> = {}
    const bonus = (from: Camp, field: BonusField, j: number): number => {
      if (BONUS_KEYS[field][j] === null || (field === "crystal" && from === "attacker")) return 0
      return (readBonus(f[from][field][CARD_STATS[j]]) ?? 0) / 100
    }
    for (const field of BONUS_FIELDS) {
      CARD_STATS.forEach((stat, j) => {
        const key = BONUS_KEYS[field][j]
        if (key === null || (field === "crystal" && camp === "attacker")) return
        if (readBonus(a[field][stat]) === null) problems.push({ camp, kind: "bonus", field, stat })
        const value = Math.round(bonus(camp, field, j) * 10_000)
        if (value > 0 || field === "special") buffs[String(key)] = value
      })
    }
    const widgets = shownWidgets(a, camp, f.battle)
    // Lus sur la capture, ils sont donnés tels quels, comme dans un rapport ; sinon le simulateur les déduit des héros.
    if (a.widgets) CARD_STATS.forEach((s, j) => widgets[s] > 0 && (buffs[String(WIDGET_KEY[camp] + j)] = Math.round(widgets[s] * 100)))
    const troops: Rec[] = []
    const heroes: Rec[] = []
    for (const k of TROOP_TYPES) {
      const t = a.troops[k]
      const count = t.count.trim() === "" ? 0 : readInt(t.count, 0, 50_000_000)
      if (count === null) problems.push({ camp, kind: "count", troop: k })
      const used = (count ?? 0) > 0
      if (used) {
        const level = readTier(t.tier)
        const tg = t.tg.trim() === "" ? 0 : readInt(t.tg, 0, MAX_TG)
        if (level === null || tg === null) problems.push({ camp, kind: "tier", troop: k })
        // Le True Gold n'existe qu'à partir du tier 10.
        else for (const r of tierRows(level, count!)) troops.push({ type: k, tier: r.tier, tg: r.tier >= 10 ? tg : 0, count: r.count })
      }
      const h = heroByName(t.hero)
      if (h) {
        const widget = h.widget ? readInt(t.widget, 0, MAX_WIDGET) : undefined
        if (widget === null) problems.push({ camp, kind: "widget", troop: k })
        heroes.push({ hero: h.name, star: t.star, ...(typeof widget === "number" ? { widget } : {}) })
      }
      CARD_STATS.forEach((s, j) => {
        const shown = t.stats[s].trim() === "" ? null : readNumber(t.stats[s])
        // Une stat ne manque que si ce type a des troupes.
        if (shown === null && (used || t.stats[s].trim() !== "")) problems.push({ camp, kind: "stat", troop: k, stat: s })
        // La stat affichée contient déjà les bonus et les malus : on les retire, le simulateur les remet.
        // Affichée = (1 + brute) × (1 + ville + familier + widgets) × (1 + cristal) / (1 + malus reçu).
        const factor = ((1 + bonus(camp, "special", j) + widgets[s] / 100) * (1 + bonus(camp, "crystal", j))) / (1 + bonus(otherCamp(camp), "malus", j))
        buffs[String(RAW_KEY[k] + j)] = Math.max(0, Math.round(((100 + (shown ?? 0)) / factor - 100) * 100))
      })
    }
    if (TROOP_TYPES.every((k) => (readNumber(a.troops[k].count) ?? 0) === 0) && !problems.some((p) => p.camp === camp && p.kind === "count")) problems.push({ camp, kind: "no_troops" })
    const joiners = b.rally ? a.joiners.filter((n) => heroByName(n)?.joinerSkill).map((hero) => ({ hero, level: 5 })) : []
    return { troops, heroes, joiners, bonus: { mode: "report", buffs } }
  }
  const request: Rec = { battle: b.key, rally: b.rally, attacker: army("attacker"), defender: army("defender") }
  return problems.length > 0 ? { problems } : { request }
}
