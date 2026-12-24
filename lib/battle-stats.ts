// « Stats à monter en priorité » : combien rapportent +50 points sur chaque stat d'un camp, dans un
// combat réglé pour être serré. Le gain est donné en équivalent de troupes en plus.
//
// Dans le simulateur, attaque × létalité fait les dégâts et défense × santé la résistance (mesuré :
// même gain à 0,1 % près pour l'un ou l'autre). Il suffit donc de mesurer, par type de troupe, ce que
// rapportent 20 % de dégâts ou de résistance en plus, puis d'en déduire chaque stat. Doubler les deux
// armées ne change rien au combat (mesuré) : « x % de troupes en plus » vaut donc exactement « un
// ennemi x % plus petit ». Logique pure : le simulateur est passé en paramètre.

import {
  CARD_STATS,
  TROOP_TYPES,
  addStat,
  canShiftStats,
  margin,
  otherCamp,
  sideTotals,
  withTroops,
  type Camp,
  type SimResult,
  type StatName,
  type TroopType,
} from "./battle-logic"
import { DEEP_RUNS, QUICK_RUNS } from "./battle-search"
import { balance, mean, scaleArmy, type Rec, type Sim } from "./battle-lab"

/** Points bruts ajoutés à une stat pour dire ce qu'elle rapporte. */
export const STAT_POINTS = 50
/** Dégâts ou résistance en plus pendant la mesure : assez pour sortir du hasard des combats. */
const BOOST = 1.2
/** Effectifs ennemis essayés, autour du combat serré. Une armée renforcée l'est face à un ennemi un peu plus grand. */
const BASE_SIZES = [0.93, 0.96, 0.99, 1.02, 1.05, 1.08]
const BOOST_SIZES = [0.99, 1.04, 1.09]
/** Une stat de chaque produit, celle qui est montée pour la mesure. */
const EFFECTS = [
  { lead: "attack", stats: ["attack", "lethality"] },
  { lead: "health", stats: ["defense", "health"] },
] as const

export interface StatGain {
  troop: TroopType
  stat: StatName
  /** Équivalent en % de troupes en plus ; 0 si le gain est nul. */
  troopsPct: number
}

export interface StatPriorities {
  camp: Camp
  rows: StatGain[]
  /** Faux si aucun effectif ennemi testé ne donne un combat serré : classement non fiable. */
  close: boolean
}

const present = (request: Rec, camp: Camp) => {
  const t = sideTotals(request, camp)
  return TROOP_TYPES.filter((k) => t[k] > 0)
}

export const canRankStats = (request: Rec, camp: Camp): boolean => canShiftStats(request, camp) && present(request, camp).length > 0

export const estimateStats = (request: Rec, camp: Camp): { quick: number; deep: number } => ({
  quick: 7,
  deep: BASE_SIZES.length + present(request, camp).length * EFFECTS.length * BOOST_SIZES.length,
})

/**
 * Droites parallèles ajustées aux points de chaque série (abscisse : log de l'effectif ennemi).
 * Rend, pour chaque série, l'avance sur la première, exprimée en log de troupes. Null si la pente
 * n'est pas celle d'un combat serré.
 */
export function parallelFit(series: readonly { x: number; y: number }[][]): number[] | null {
  let num = 0
  let den = 0
  const centers = series.map((pts) => ({ x: mean(pts.map((p) => p.x)), y: mean(pts.map((p) => p.y)) }))
  series.forEach((pts, i) =>
    pts.forEach((p) => {
      num += (p.x - centers[i].x) * (p.y - centers[i].y)
      den += (p.x - centers[i].x) ** 2
    })
  )
  const slope = den > 0 ? num / den : 0
  // Un ennemi 1 % plus grand coûte environ 0,02 d'avance quand le combat est serré.
  if (slope > -0.5) return null
  const at0 = centers.map((c) => c.y - slope * c.x)
  return at0.map((y) => (y - at0[0]) / -slope)
}

export async function rankStats(
  request: Rec,
  camp: Camp,
  hooks: { sim: Sim; progress?: (done: number, total: number) => void }
): Promise<StatPriorities> {
  const est = estimateStats(request, camp)
  const total = est.quick + est.deep
  let done = 0
  const step: Sim = async (body) => {
    const r = await hooks.sim(body)
    done += 1
    hooks.progress?.(done, Math.max(total, done))
    return r
  }
  hooks.progress?.(0, total)
  const enemy = otherCamp(camp)
  const types = present(request, camp)
  const me = withTroops(request, (request[camp] as { troops: Rec[] }).troops, QUICK_RUNS, camp)

  // 1. Ce que +50 points bruts changent vraiment sur chaque stat, bonus spéciaux compris.
  const cells = types.flatMap((troop) => CARD_STATS.map((stat) => ({ troop, stat })))
  const [plain, raised] = await Promise.all([step(me), step(cells.reduce((b, c) => addStat(b, camp, c.troop, c.stat, STAT_POINTS), me))])
  const shown = (r: SimResult, troop: TroopType, stat: StatName) => r.stats?.[camp][troop]?.[stat] ?? null
  const gainOf = (troop: TroopType, stat: StatName): number | null => {
    const [a, b] = [shown(plain, troop, stat), shown(raised, troop, stat)]
    return a === null || b === null || a <= -100 ? null : (100 + b) / (100 + a) - 1
  }

  // 2. Un combat serré, puis chaque effet mesuré autour de lui.
  const { scale, close } = await balance((k) => scaleArmy(me, enemy, k, QUICK_RUNS), camp, step)
  const curve = (army: Rec, sizes: readonly number[]) =>
    Promise.all(sizes.map(async (z) => ({ x: Math.log(z), y: margin(await step(scaleArmy(army, enemy, scale * z, DEEP_RUNS)), camp) ?? 0 })))
  const effects = types.flatMap((troop) =>
    EFFECTS.flatMap((e) => {
      const g = gainOf(troop, e.lead)
      return g !== null && g > 0 ? [{ troop, ...e, army: addStat(me, camp, troop, e.lead, ((BOOST - 1) / g) * STAT_POINTS) }] : []
    })
  )
  const fit = parallelFit(await Promise.all([curve(me, BASE_SIZES), ...effects.map((e) => curve(e.army, BOOST_SIZES))]))
  const rows: StatGain[] = effects.flatMap((e, i) =>
    e.stats.map((stat) => {
      const power = fit ? fit[i + 1] / Math.log(BOOST) : 0
      const troopsPct = (Math.pow(1 + (gainOf(e.troop, stat) ?? 0), power) - 1) * 100
      return { troop: e.troop, stat, troopsPct: Math.max(0, troopsPct) }
    })
  )
  rows.sort((a, b) => b.troopsPct - a.troopsPct)
  hooks.progress?.(done, done)
  return { camp, rows, close: close && fit !== null && rows.length > 0 }
}
