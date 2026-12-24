// Le fichier JSON que charge le simulateur de Frak (Frakinator, combats JcJ). Logique pure.
//
// Format relevé sur des fichiers exportés par Frakinator :
//   metadata { name, timestamp }, player1 / player2 { stats, heroes, joiners, troop_tiers, troop_tier },
//   simulation_params { nbattles, step, finfmin, finfmax, fcavmin, fcavmax }.

import {
  CARD_STATS,
  TROOP_TYPES,
  heroName,
  joinersOf,
  leaderHeroes,
  sideTotals,
  troopRows,
  type Camp,
  type SimResult,
  type StatName,
  type TroopType,
} from "./battle-logic"
import { buildFight, readNumber, readTier, type ManualFight, type ManualProblem } from "./battle-manual"
import { heroByName } from "./heroes"

export interface FrakSide {
  troops: Record<TroopType, { count: number; /** « t11-tg8 » */ tier: string; stats: Record<StatName, number>; hero: string }>
  /** Noms de l'application, quatre au plus. */
  joiners: string[]
}

const NONE = "None"
const SHORT: Record<TroopType, string> = { infantry: "inf", cavalry: "cav", archer: "arc" }

/** Noms écrits autrement chez Frak. */
const FRAK_NAME: Record<string, string> = { "Long Fei": "Longfei", "Wee & Woo": "Weewoo" }
export const frakName = (name: string): string => FRAK_NAME[name] ?? name

/** Héros vus dans les menus de Frakinator (captures du site ; la fin de certaines listes n'était pas visible). */
const FRAK_HEROES = new Set(
  (
    "Diego Charles Amadeus Triton Longfei Alcar Howard Eric Zoe Helga Liz Ava Petra Thrud Sophia Jabel Chenko Gordon Fahd Margot Hilde " +
    "Luna Weewoo Yang Vivian Rosa Amane Yeonwoo Quinn Saul Marlin Jaeger"
  ).split(" ")
)
const FRAK_JOINERS = new Set(
  "Petra Thrud Chenko Howard Amane Hilde Gordon Saul Fahd Eric Marlin Alcar Yang Triton Charles Ava Weewoo Diego Luna".split(" ")
)
const FRAK_TIERS = new Set("t6 t9 t10 t10-tg1 t10-tg2 t10-tg3 t10-tg4 t10-tg5 t10-tg6 t10-tg7 t10-tg8 t11-tg5 t11-tg6 t11-tg7 t11-tg8".split(" "))

/** Ce que ces menus ne montraient pas : le fichier peut être refusé ou mal compris. */
export function notSeenAtFrak(sides: readonly FrakSide[]): string[] {
  const out = new Set<string>()
  for (const s of sides) {
    for (const k of TROOP_TYPES) {
      const t = s.troops[k]
      if (t.hero && !FRAK_HEROES.has(frakName(t.hero))) out.add(t.hero)
      if (t.count > 0 && !FRAK_TIERS.has(t.tier)) out.add(t.tier)
    }
    for (const j of s.joiners) if (!FRAK_JOINERS.has(frakName(j))) out.add(`${j} (joiner)`)
  }
  return [...out]
}

/** Un niveau intermédiaire (10.5) est arrondi au tier du dessus. Le True Gold commence au tier 10. */
export function frakTier(level: number, tg: number): string {
  const tier = Math.ceil(level - 1e-9)
  return tier >= 10 && tg >= 1 ? `t${tier}-tg${tg}` : `t${tier}`
}

const DEFAULT_TIER = "t10-tg5"

/** Un joueur d'après la saisie : les stats affichées, telles quelles. À n'appeler que si la saisie est complète. */
function manualSide(f: ManualFight, camp: Camp): FrakSide {
  const a = f[camp]
  const of = (k: TroopType) => {
    const t = a.troops[k]
    const count = readNumber(t.count) ?? 0
    const level = readTier(t.tier)
    const stats = { attack: 0, defense: 0, lethality: 0, health: 0 }
    for (const s of CARD_STATS) stats[s] = readNumber(t.stats[s]) ?? 0
    return { count, tier: count > 0 && level !== null ? frakTier(level, readNumber(t.tg) ?? 0) : DEFAULT_TIER, stats, hero: t.hero }
  }
  return {
    troops: { infantry: of("infantry"), cavalry: of("cavalry"), archer: of("archer") },
    joiners: f.battle === "rally" ? a.joiners.filter((j) => j !== "") : [],
  }
}

/** Joueur 1 et joueur 2 d'une saisie, ou ce qui manque. */
export function sidesFromManual(f: ManualFight): { sides: [FrakSide, FrakSide] } | { problems: ManualProblem[] } {
  const built = buildFight(f)
  if ("problems" in built) return built
  const [a, d] = [manualSide(f, "attacker"), manualSide(f, "defender")]
  return { sides: f.first === "attacker" ? [a, d] : [d, a] }
}

/** Joueur 1 et joueur 2 d'un combat simulé : stats finales du simulateur. Null si elles sont illisibles. */
export function sidesFromFight(request: Record<string, unknown>, result: SimResult, first: Camp): [FrakSide, FrakSide] | null {
  const side = (camp: Camp): FrakSide | null => {
    const totals = sideTotals(request, camp)
    const heroes = leaderHeroes(request, camp).map(heroName)
    const of = (k: TroopType) => {
      const rows = troopRows(request, camp, k)
      const count = totals[k]
      const stats = result.stats?.[camp][k]
      if (count > 0 && !stats) return null
      // Le jeu affiche la moyenne pondérée, coupée à une décimale pour le niveau et à l'unité pour le TG.
      const mean = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r) * r.count, 0) / count
      const cut = (x: number, unit: number) => Math.floor(x / unit + 1e-9) * unit
      const tier = count > 0 ? frakTier(cut(mean((r) => r.tier), 0.1), cut(mean((r) => r.tg), 1)) : DEFAULT_TIER
      const rounded = { attack: 0, defense: 0, lethality: 0, health: 0 }
      if (stats) for (const s of CARD_STATS) rounded[s] = Math.round(stats[s] * 10) / 10
      return { count, tier, stats: rounded, hero: heroes.find((h) => heroByName(h)?.troop === k) ?? "" }
    }
    const [infantry, cavalry, archer] = TROOP_TYPES.map(of)
    if (!infantry || !cavalry || !archer) return null
    return { troops: { infantry, cavalry, archer }, joiners: joinersOf(request, camp).slice(0, 4).map((j) => j.hero) }
  }
  const [a, d] = [side("attacker"), side("defender")]
  if (!a || !d) return null
  return first === "attacker" ? [a, d] : [d, a]
}

/** YYYYMMDD_HHMMSS, à l'heure du téléphone. */
export function timestamp(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}_${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`
}

/** Ce que le joueur a tapé, rendu sûr comme nom de fichier (sans extension). Vide : un nom par défaut. */
export function fileBase(typed: string, now: Date): string {
  const cleaned = typed
    .trim()
    .replace(/\.json$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "")
    .replace(/^\.+/, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 60)
  return cleaned || `battle_${timestamp(now)}`
}

/** Un nombre écrit avec sa décimale même s'il est entier (1298.0), comme dans les fichiers de Frakinator. */
class Float {
  constructor(readonly v: number) {}
}

/** Même mise en forme que `json.dump(indent=2)` en Python, qui fabrique ces fichiers. */
function write(value: unknown, depth = 0): string {
  const pad = "  ".repeat(depth + 1)
  const end = "  ".repeat(depth)
  if (value instanceof Float) return Number.isInteger(value.v) ? value.v.toFixed(1) : String(value.v)
  if (Array.isArray(value)) return `[\n${value.map((v) => pad + write(v, depth + 1)).join(",\n")}\n${end}]`
  if (value && typeof value === "object") {
    return `{\n${Object.entries(value)
      .map(([k, v]) => `${pad}${JSON.stringify(k)}: ${write(v, depth + 1)}`)
      .join(",\n")}\n${end}}`
  }
  return JSON.stringify(value)
}

function player(side: FrakSide) {
  const stats: Record<string, number | Float> = {}
  for (const k of TROOP_TYPES) {
    stats[`${SHORT[k]}_troops`] = side.troops[k].count
    for (const s of CARD_STATS) stats[`${SHORT[k]}_${s}`] = new Float(side.troops[k].stats[s])
  }
  const hero = (k: TroopType) => (side.troops[k].hero ? frakName(side.troops[k].hero) : NONE)
  return {
    stats,
    heroes: { inf_hero: hero("infantry"), cav_hero: hero("cavalry"), arc_hero: hero("archer") },
    joiners: Array.from({ length: 4 }, (_, i) => (side.joiners[i] ? frakName(side.joiners[i]) : NONE)),
    troop_tiers: { inf: side.troops.infantry.tier, cav: side.troops.cavalry.tier, arc: side.troops.archer.tier },
    // Dans tous les fichiers vus, c'est le tier de l'infanterie.
    troop_tier: side.troops.infantry.tier,
  }
}

/** Le texte du fichier. `swap` échange les joueurs 1 et 2. */
export function buildFrakJson([one, two]: readonly [FrakSide, FrakSide], o: { name: string; now: Date; swap: boolean }): string {
  const [p1, p2] = o.swap ? [two, one] : [one, two]
  return (
    write({
      metadata: { name: o.name, timestamp: timestamp(o.now) },
      player1: player(p1),
      player2: player(p2),
      // Valeurs de tous les fichiers exportés vus.
      simulation_params: {
        nbattles: 10,
        step: new Float(0.05),
        finfmin: new Float(0.2),
        finfmax: new Float(0.8),
        fcavmin: new Float(0),
        fcavmax: new Float(0.6),
      },
    }) + "\n"
  )
}
