// Saisie d'un combat sans ID de mail : les deux armées recopiées à la main, avec les stats affichées
// dans « Bonus Details ». Construit la même requête éditable que l'import d'un rapport.

import { CARD_STATS, TROOP_TYPES, type Camp, type StatName, type TroopType } from "./battle-logic"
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
  /** Somme des bonus spéciaux actifs hors widgets (ville, familier…), en %. */
  special: string
  /** Stats relevées sans widget actif (bête, camp, attaque solo) : le simulateur les ajoute. */
  bare: boolean
}
export interface ManualFight {
  battle: ManualBattle
  attacker: ManualArmy
  defender: ManualArmy
}

const emptyTroop = (): ManualTroop => ({
  count: "",
  tier: "10",
  tg: "5",
  hero: "",
  star: MAX_STAR,
  widget: String(MAX_WIDGET),
  stats: { attack: "", defense: "", lethality: "", health: "" },
})
const emptyArmy = (): ManualArmy => ({
  troops: { infantry: emptyTroop(), cavalry: emptyTroop(), archer: emptyTroop() },
  joiners: ["", "", "", ""],
  special: "",
  bare: false,
})
export const emptyFight = (): ManualFight => ({ battle: "rally", attacker: emptyArmy(), defender: emptyArmy() })

const text = (x: unknown, fallback: string): string => (typeof x === "string" ? x.slice(0, 12) : fallback)
const obj = (x: unknown): Rec => (x && typeof x === "object" && !Array.isArray(x) ? (x as Rec) : {})

/** N'importe quoi (brouillon gardé) → une saisie sûre. */
export function sanitizeFight(raw: unknown): ManualFight {
  const o = obj(raw)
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
      const st = obj(r.stats)
      for (const s of CARD_STATS) d.stats[s] = text(st[s], "")
    }
    const js = Array.isArray(a.joiners) ? a.joiners : []
    base.joiners = base.joiners.map((_, i) => (typeof js[i] === "string" && heroByName(js[i] as string)?.joinerSkill ? (js[i] as string) : ""))
    base.special = text(a.special, "")
    base.bare = a.bare === true
    return base
  }
  const battle = MANUAL_BATTLES.find((b) => b === o.battle) ?? "rally"
  return { battle, attacker: army(o.attacker), defender: army(o.defender) }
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
const readInt = (raw: string, min: number, max: number): number | null => {
  const n = readNumber(raw)
  return n !== null && Number.isInteger(n) && n >= min && n <= max ? n : null
}

export type ManualProblem =
  | { camp: Camp; kind: "no_troops" }
  | { camp: Camp; kind: "count" | "tier" | "widget"; troop: TroopType }
  | { camp: Camp; kind: "stat"; troop: TroopType; stat: StatName }
  | { camp: Camp; kind: "special" }

/** Héros proposés pour une place : du plus récent au plus ancien. */
export const manualHeroes = (troop: TroopType) =>
  HEROES.filter((h) => h.troop === troop && h.rarity !== "rare").sort((a, b) => b.generation - a.generation || a.name.localeCompare(b.name))
export const manualJoiners = () => HEROES.filter((h) => h.joinerSkill !== null).sort((a, b) => a.name.localeCompare(b.name))

/** Première clé brute (attaque, défense, létalité, santé) de chaque type, et des bonus de toute l'armée. */
const RAW_KEY: Record<TroopType, number> = { infantry: 10101, cavalry: 10105, archer: 10109 }
const SPECIAL_KEY = 10121

/** Bonus des widgets déjà compris dans les stats affichées de ce camp, par stat, en %. */
function widgetBonus(army: ManualArmy, camp: Camp, battle: ManualBattle): Record<StatName, number> {
  const out: Record<StatName, number> = { attack: 0, defense: 0, lethality: 0, health: 0 }
  if (army.bare) return out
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

/** La requête du simulateur pour cette saisie, ou ce qui manque. */
export function buildFight(f: ManualFight): { request: Rec } | { problems: ManualProblem[] } {
  const problems: ManualProblem[] = []
  const b = BATTLE[f.battle]
  const army = (camp: Camp): Rec => {
    const a = f[camp]
    const special = a.special.trim() === "" ? 0 : readNumber(a.special)
    if (special === null) problems.push({ camp, kind: "special" })
    const widgets = widgetBonus(a, camp, f.battle)
    const buffs: Record<string, number> = {}
    const troops: Rec[] = []
    const heroes: Rec[] = []
    CARD_STATS.forEach((_, j) => (buffs[String(SPECIAL_KEY + j)] = Math.round((special ?? 0) * 100)))
    for (const k of TROOP_TYPES) {
      const t = a.troops[k]
      const count = t.count.trim() === "" ? 0 : readInt(t.count, 0, 50_000_000)
      if (count === null) problems.push({ camp, kind: "count", troop: k })
      const used = (count ?? 0) > 0
      if (used) {
        const tier = readInt(t.tier, 1, MAX_TIER)
        const tg = readInt(t.tg, 0, MAX_TG)
        if (tier === null || tg === null) problems.push({ camp, kind: "tier", troop: k })
        troops.push({ type: k, tier, tg, count })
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
        // La stat affichée contient déjà les bonus spéciaux : on les retire, le simulateur les remet.
        const factor = 1 + ((special ?? 0) + widgets[s]) / 100
        buffs[String(RAW_KEY[k] + j)] = Math.max(0, Math.round(((100 + (shown ?? 0)) / factor - 100) * 100))
      })
    }
    if (troops.length === 0 && !problems.some((p) => p.camp === camp && p.kind === "count")) problems.push({ camp, kind: "no_troops" })
    const joiners = b.rally ? a.joiners.filter((n) => heroByName(n)?.joinerSkill).map((hero) => ({ hero, level: 5 })) : []
    return { troops, heroes, joiners, bonus: { mode: "report", buffs } }
  }
  const request: Rec = { battle: b.key, rally: b.rally, attacker: army("attacker"), defender: army("defender") }
  return problems.length > 0 ? { problems } : { request }
}
