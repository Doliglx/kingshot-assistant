// Outils communs aux analyses du simulateur : changer la taille ou la répartition d'un camp et
// régler l'effectif ennemi pour que le combat soit serré (c'est là que les choix comptent).

import { TROOP_TYPES, margin, sideTotals, totalOf, troopRows, withTroops, type Camp, type Mix, type SimResult } from "./battle-logic"

export type Rec = Record<string, unknown>
export type Sim = (body: Rec) => Promise<SimResult>

const obj = (x: unknown): Rec => (x && typeof x === "object" && !Array.isArray(x) ? (x as Rec) : {})
const rowsOf = (request: Rec, camp: Camp): Rec[] => {
  const t = obj(request[camp]).troops
  return Array.isArray(t) ? t.map(obj) : []
}

/** La requête avec l'effectif d'un camp multiplié par `k`, à répartition égale. */
export function scaleArmy(request: Rec, camp: Camp, k: number, runs: number): Rec {
  const troops = rowsOf(request, camp).map((r) => (typeof r.count === "number" ? { ...r, count: Math.max(1, Math.round(r.count * k)) } : r))
  return withTroops(request, troops, runs, camp)
}

/**
 * La requête avec le total d'un camp réparti selon `mix`. Chaque type garde son mélange de tiers / TG ;
 * un type absent du camp reprend celui de son type le plus nombreux.
 */
export function mixArmy(request: Rec, camp: Camp, mix: Mix, runs: number): Rec {
  const totals = sideTotals(request, camp)
  const total = totalOf(totals)
  const main = [...TROOP_TYPES].sort((a, b) => totals[b] - totals[a])[0]
  const troops: Rec[] = []
  for (const k of TROOP_TYPES) {
    if (mix[k] <= 0) continue
    const from = totals[k] > 0 ? k : main
    for (const r of troopRows(request, camp, from)) {
      const count = Math.round((total * mix[k] * r.count) / totals[from])
      if (count > 0) troops.push({ type: k, tier: r.tier, tg: r.tg, count })
    }
  }
  return withTroops(request, troops, runs, camp)
}

const STEPS = 9
const FACTOR = 1.3
/** Avance en dessous de laquelle le combat est assez serré. */
const CLOSE = 0.07

/**
 * Avance perdue quand l'ennemi grandit, par unité de log de son effectif, dans un combat serré
 * (mesuré sur un rapport de rally : 0,022 par % d'ennemi en plus).
 */
const SLOPE = 2.2

export interface Balance {
  scale: number
  close: boolean
  /** Effectif où le combat serait exactement équilibré : `scale` corrigé de l'avance restante. */
  even: number
}

/** L'effectif ennemi (multiplicateur) qui rend serré le combat donné par `make`, pour `camp`. */
export async function balance(make: (scale: number) => Rec, camp: Camp, step: Sim, start = 1): Promise<Balance> {
  let lo: number | null = null
  let hi: number | null = null
  let scale = start
  let best = { scale, m: Infinity }
  for (let i = 0; i < STEPS; i++) {
    const m = margin(await step(make(scale)), camp)
    if (m === null) break
    if (Math.abs(m) < Math.abs(best.m)) best = { scale, m }
    if (Math.abs(m) <= CLOSE) break
    if (m > 0) lo = scale
    else hi = scale
    scale = lo !== null && hi !== null ? Math.sqrt(lo * hi) : m > 0 ? scale * FACTOR : scale / FACTOR
  }
  const close = Math.abs(best.m) <= 0.2
  return { scale: best.scale, close, even: close ? best.scale * Math.exp(best.m / SLOPE) : best.scale }
}

export const mean = (xs: readonly number[]): number => (xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
