// Comparaison de deux héros à la même place de leader, à partir d'un rapport : tout le reste
// (autres héros, équipement de la place, troupes) est identique. Logique pure : le simulateur
// est passé en paramètre, avec son rythme et son cache.

import {
  TROOP_TYPES,
  applyMix,
  canShiftStats,
  cardsOf,
  heroName,
  joinersOf,
  leaderHeroes,
  mixOf,
  otherCamp,
  outcome,
  shiftStats,
  sideTotals,
  swapHero,
  usesJoiners,
  withHeroes,
  withJoiners,
  type Camp,
  type CatalogHero,
  type HeroLevels,
  type Mix,
  type SimCatalog,
  type SimResult,
  type TroopType,
} from "./battle-logic"
import { DEEP_RUNS, QUICK_RUNS, joinerCallCount, searchJoiners, type Joiner } from "./battle-search"
import { scaleArmy } from "./battle-lab"

type Rec = Record<string, unknown>

/** Parts de l'armée testées pour le type de troupes des deux héros. */
export const DUEL_SHARES: Record<TroopType, readonly number[]> = {
  infantry: [0.3, 0.4, 0.5, 0.6],
  cavalry: [0.05, 0.1, 0.15, 0.2, 0.3],
  archer: [0.2, 0.3, 0.4, 0.5],
}
/** Un combat est jugé serré quand le premier héros gagne entre 35 et 65 % du temps. */
const CLOSE_MIN = 35
const CLOSE_MAX = 65
const BALANCE_STEPS = 9
const BALANCE_FACTOR = 1.3

export type DuelPhase = "stats" | "joiners" | "balance" | "fights"
export type DuelVerdict = "a" | "b" | "tie"

export interface DuelOptions {
  /** Niveaux de chaque héros ; vide = ceux du héros du rapport à cette place. */
  levelsOf: (name: string) => HeroLevels
  /** Vrai : les meilleurs joiners de chacun ; faux : ceux du rapport. */
  bestJoiners: boolean
  joinerPool: readonly CatalogHero[]
  joinerLevel: number
  /** Le camp du joueur testé (attaquant si absent). */
  camp?: Camp
}

export interface DuelRow {
  /** Part du type de troupes des deux héros. */
  share: number
  a: SimResult
  b: SimResult
  /** Faux si aucun effectif ennemi testé n'a donné un combat serré. */
  close: boolean
}

export interface DuelResult {
  camp: Camp
  a: string
  b: string
  troop: TroopType
  rally: boolean
  joiners: { a: Joiner[]; b: Joiner[]; best: boolean }
  /** Armées du rapport, sans rééquilibrage. */
  report: { share: number; a: SimResult; b: SimResult }
  rows: DuelRow[]
  ownStats: boolean
}

/** La place du leader occupée par un héros de ce type, ou -1. */
export function slotOf(request: Rec, catalog: SimCatalog, troop: TroopType, camp: Camp = "attacker"): number {
  return leaderHeroes(request, camp).findIndex((h) => catalog.heroes.find((c) => c.name === heroName(h))?.troop === troop)
}

/** Les types comparables : un héros du leader et des troupes de ce type dans le rapport. */
export function duelTypes(request: Rec, catalog: SimCatalog, camp: Camp = "attacker"): TroopType[] {
  const totals = sideTotals(request, camp)
  return TROOP_TYPES.filter((t) => totals[t] > 0 && slotOf(request, catalog, t, camp) >= 0)
}

/** Les héros comparables à cette place : celui du rapport et les mythiques du même type, sauf ceux des autres places. */
export function duelHeroes(request: Rec, catalog: SimCatalog, troop: TroopType, camp: Camp = "attacker"): CatalogHero[] {
  const slot = slotOf(request, catalog, troop, camp)
  const names = leaderHeroes(request, camp).map(heroName)
  const others = names.filter((_, i) => i !== slot)
  return catalog.heroes
    .filter((h) => h.troop === troop && !others.includes(h.name) && (h.name === names[slot] || (h.rarity !== "rare" && h.rarity !== "epic")))
    .sort((x, y) => x.generation - y.generation || x.name.localeCompare(y.name))
}

/** `share` pour un type ; les autres types gardent entre eux les proportions du rapport. Null s'ils sont absents. */
export function mixForShare(real: Mix, troop: TroopType, share: number): Mix | null {
  const rest = 1 - real[troop]
  if (rest <= 1e-9) return null
  const out = { ...real }
  for (const t of TROOP_TYPES) out[t] = t === troop ? share : (real[t] / rest) * (1 - share)
  return out
}

/**
 * Lequel gagne ce duel ? Les chances de victoire d'abord, si l'écart dépasse le hasard des combats joués
 * (deux écarts types). Si le combat est perdu ou gagné d'avance pour les deux, les pertes infligées
 * ou subies départagent, à partir de 3 % d'écart.
 */
export function duelVerdict(ra: SimResult, rb: SimResult, camp: Camp = "attacker"): DuelVerdict {
  const a = { ...outcome(ra, camp), runs: ra.runs }
  const b = { ...outcome(rb, camp), runs: rb.runs }
  const pa = a.win / 100
  const pb = b.win / 100
  const se = Math.sqrt((pa * (1 - pa)) / (a.runs || QUICK_RUNS) + (pb * (1 - pb)) / (b.runs || QUICK_RUNS))
  if (Math.abs(pa - pb) > Math.max(0.02, 2 * se)) return pa > pb ? "a" : "b"
  const gap = (x: number | null, y: number | null): number => (x !== null && y !== null && y > 0 ? x / y - 1 : 0)
  let g = 0
  if (pa <= 0.05 && pb <= 0.05) g = gap(a.dealt, b.dealt)
  else if (pa >= 0.95 && pb >= 0.95) g = -gap(a.taken, b.taken)
  return Math.abs(g) < 0.03 ? "tie" : g > 0 ? "a" : "b"
}

export function estimateDuel(request: Rec, catalog: SimCatalog, troop: TroopType, opts: DuelOptions): { quick: number; deep: number } {
  const camp = opts.camp ?? "attacker"
  const rows = mixForShare(mixOf(sideTotals(request, camp)), troop, 0.5) ? DUEL_SHARES[troop].length : 0
  const joiners = usesJoiners(request, camp) && opts.bestJoiners ? 2 * joinerCallCount(catalog, opts) : 0
  return { quick: 3 + joiners + (rows > 0 ? rows * 2 + 6 : 0), deep: 2 + rows * 2 }
}

export async function compareHeroes(
  request: Rec,
  catalog: SimCatalog,
  troop: TroopType,
  a: string,
  b: string,
  opts: DuelOptions,
  hooks: { sim: (body: Rec) => Promise<SimResult>; progress?: (phase: DuelPhase, done: number, total: number) => void }
): Promise<DuelResult> {
  const est = estimateDuel(request, catalog, troop, opts)
  const total = est.quick + est.deep
  let done = 0
  let phase: DuelPhase = "stats"
  const step = async (body: Rec): Promise<SimResult> => {
    const r = await hooks.sim(body)
    done += 1
    hooks.progress?.(phase, done, Math.max(total, done))
    return r
  }
  hooks.progress?.(phase, 0, total)

  const camp = opts.camp ?? "attacker"
  const enemy = otherCamp(camp)
  const real = leaderHeroes(request, camp)
  const slot = slotOf(request, catalog, troop, camp)
  const find = (name: string) => catalog.heroes.find((h) => h.name === name && h.troop === troop)
  const heroes = { a: find(a), b: find(b) }
  if (slot < 0 || !heroes.a || !heroes.b) throw new Error("bad duel")
  const team = (h: CatalogHero) => real.map((x, i) => (i === slot ? swapHero(x, h, opts.levelsOf(h.name)) : x))

  // 1. Fiches : les stats du rapport incluent celles du héros d'origine, remplacées par celles de chacun.
  const cardOf = async (hs: Rec[], name: string) => cardsOf(await step(withHeroes(request, hs, QUICK_RUNS, camp)), camp)[name]
  const from = await cardOf(real, heroName(real[slot]))
  const cardA = await cardOf(team(heroes.a), a)
  const cardB = await cardOf(team(heroes.b), b)
  const ownStats = canShiftStats(request, camp) && !!from && !!cardA && !!cardB
  const army = (h: CatalogHero, to: typeof cardA) =>
    shiftStats(withHeroes(request, team(h), QUICK_RUNS, camp), ownStats ? [{ troop, from, to }] : [], camp)
  let bodyA = army(heroes.a, cardA)
  let bodyB = army(heroes.b, cardB)

  // 2. Joiners : ceux du rapport, ou les meilleurs trouvés pour chacun.
  const rally = usesJoiners(request, camp)
  const joiners = { a: joinersOf(request, camp), b: joinersOf(request, camp), best: rally && opts.bestJoiners }
  if (joiners.best) {
    phase = "joiners"
    joiners.a = (await searchJoiners(bodyA, catalog, opts, step)).team
    joiners.b = (await searchJoiners(bodyB, catalog, opts, step)).team
    bodyA = withJoiners(bodyA, joiners.a, QUICK_RUNS, camp)
    bodyB = withJoiners(bodyB, joiners.b, QUICK_RUNS, camp)
  }

  // 3. Pour chaque part, l'effectif ennemi qui rend le combat serré avec le premier héros : c'est là que
  //    le choix du héros change l'issue. Le même ennemi sert ensuite aux deux.
  phase = "balance"
  const realMix = mixOf(sideTotals(request, camp))
  const setups: { share: number; mix: Mix; scale: number; close: boolean }[] = []
  let scale = 1
  for (const share of DUEL_SHARES[troop]) {
    const mix = mixForShare(realMix, troop, share)
    if (!mix) break
    let lo: number | null = null
    let hi: number | null = null
    let pick = { scale, off: Infinity }
    for (let i = 0; i < BALANCE_STEPS; i++) {
      const w = outcome(await step(scaleArmy(applyMix(bodyA, mix, QUICK_RUNS, camp), enemy, scale, QUICK_RUNS)), camp).win
      if (Math.abs(w - 50) < pick.off) pick = { scale, off: Math.abs(w - 50) }
      if (w >= CLOSE_MIN && w <= CLOSE_MAX) break
      if (w > 50) lo = scale
      else hi = scale
      scale = lo !== null && hi !== null ? Math.sqrt(lo * hi) : w > 50 ? scale * BALANCE_FACTOR : scale / BALANCE_FACTOR
    }
    scale = pick.scale
    setups.push({ share, mix, scale, close: pick.off <= 50 - CLOSE_MIN })
  }

  // 4. Les duels sur 1 000 combats, tous lancés d'un coup (`sim` les espace).
  phase = "fights"
  const pair = (mix: Mix, k: number) =>
    Promise.all([bodyA, bodyB].map((body) => step(scaleArmy(applyMix(body, mix, DEEP_RUNS, camp), enemy, k, DEEP_RUNS))))
  const [reportPair, ...pairs] = await Promise.all([pair(realMix, 1), ...setups.map((s) => pair(s.mix, s.scale))])
  hooks.progress?.(phase, done, done)

  return {
    camp,
    a,
    b,
    troop,
    rally,
    joiners,
    report: { share: realMix[troop], a: reportPair[0], b: reportPair[1] },
    rows: setups.map((s, i) => ({ share: s.share, close: s.close, a: pairs[i][0], b: pairs[i][1] })),
    ownStats,
  }
}
