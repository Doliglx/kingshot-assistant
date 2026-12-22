// Recherche de la meilleure configuration pour un rapport : héros du leader, joiners
// (ralliement seulement) et répartition des troupes. Logique pure : le simulateur est
// passé en paramètre (`sim`), avec son rythme et son cache ; testable sans réseau.

import {
  TROOP_TYPES,
  applyMix,
  better,
  betterExpected,
  canShiftStats,
  gridMixes,
  heroCandidates,
  heroName,
  isRally,
  joinerCandidates,
  joinersOf,
  leaderHeroes,
  mixOf,
  nearMixes,
  sameMix,
  shiftStats,
  swapHero,
  typeTotals,
  typesIn,
  withHeroes,
  withJoiners,
  type CatalogHero,
  type HeroCard,
  type HeroLevels,
  type HeroSwap,
  type Mix,
  type SimCatalog,
  type SimResult,
} from "./battle-logic"

type Rec = Record<string, unknown>
export type Joiner = { hero: string; level: number }

export const QUICK_RUNS = 100
export const DEEP_RUNS = 1000
/** Joiners gardés après le test un par un, pour composer l'équipe. */
export const JOINER_SHORTLIST = 6
/** Répartitions départagées sur 1 000 combats, en plus de celle du rapport. */
export const MIX_FINALISTS = 3

export type SearchPhase = "stats" | "heroes" | "joiners" | "team" | "mix" | "confirm"

export interface SearchOptions {
  /** Héros utilisables comme leader (déjà filtrés : possédés, ou génération et exclusions). */
  leaders: readonly CatalogHero[]
  /** Héros utilisables comme joiners (génération et exclusions). */
  joinerPool: readonly CatalogHero[]
  /** Niveaux d'un héros remplaçant (ceux du joueur s'il les a renseignés). */
  levelsOf: (name: string) => HeroLevels
  /** Niveau de compétence des joiners proposés (1 à 5). */
  joinerLevel: number
}

export interface BestConfig {
  rally: boolean
  /** Joiners que le jeu compte. */
  counted: number
  heroes: string[]
  joiners: Joiner[]
  mix: Mix
  /** Configuration trouvée, sur 1 000 combats. */
  best: SimResult
  /** Le rapport tel quel, sur 1 000 combats. */
  real: SimResult
  realHeroes: string[]
  realJoiners: Joiner[]
  realMix: Mix
  /** Vrai si rien n'a fait mieux que le rapport. */
  same: boolean
  /** Vrai si chaque héros a été testé avec ses propres stats ; faux si le rapport ne permet pas l'échange. */
  ownStats: boolean
  /** Nombre de simulations demandées (le cache peut en avoir évité). */
  calls: number
}

export interface SearchHooks {
  sim: (body: Rec) => Promise<SimResult>
  progress?: (phase: SearchPhase, done: number, total: number) => void
}

type Judge = (a: SimResult, b: SimResult | null) => boolean
const rankBy = (judge: Judge) => <T extends { result: SimResult }>(a: T, b: T) => (judge(a.result, b.result) ? -1 : judge(b.result, a.result) ? 1 : 0)
// Héros et joiners : classés sur le combat attendu (sans hasard, et fidèle aux combats joués).
// Répartitions : classées sur les combats joués, car le combat attendu s'en écarte jusqu'à 20 %
// selon la répartition ; les meilleures sont ensuite départagées sur 1 000 combats.
const byExpected = rankBy(betterExpected)
const byPlayed = rankBy(better)

/** Estimation du nombre de simulations, pour la barre de progression. */
export function estimateCalls(request: Rec, catalog: SimCatalog, opts: SearchOptions): number {
  const heroes = leaderHeroes(request)
  const perSlot = heroes.map((h) => heroCandidates(catalog, h, heroes.map(heroName), opts.leaders).length)
  // Fiches lues par lots (un candidat par place), puis un essai par candidat.
  const heroCalls = 1 + (canShiftStats(request) ? Math.max(0, ...perSlot) : 0) + perSlot.reduce((a, b) => a + b, 0)
  const joinerCalls = isRally(request) ? joinerCallCount(catalog, opts) : 0
  const mixCalls = gridMixes(0.2, typesIn(typeTotals(request))).length + 12
  return 1 + heroCalls + joinerCalls + mixCalls + 1 + MIX_FINALISTS
}

/** Nombre de simulations de `searchJoiners`, au plus. */
export function joinerCallCount(catalog: SimCatalog, opts: Pick<SearchOptions, "joinerPool">): number {
  const pool = joinerCandidates(catalog, opts.joinerPool)
  return 1 + pool.length + Math.min(JOINER_SHORTLIST, pool.length) * Math.max(0, catalog.joinersCounted - 1)
}

/**
 * La meilleure équipe de joiners pour cette armée : sans joiner, chacun seul, puis l'équipe tour par tour.
 * Un joiner n'est gardé que s'il améliore le résultat (un double qui ne se cumule pas est écarté).
 */
export async function searchJoiners(
  current: Rec,
  catalog: SimCatalog,
  opts: Pick<SearchOptions, "joinerPool" | "joinerLevel">,
  step: (body: Rec, phase: "joiners" | "team") => Promise<SimResult>
): Promise<{ team: Joiner[]; result: SimResult }> {
  const level = opts.joinerLevel
  const none = await step(withJoiners(current, [], QUICK_RUNS), "joiners")
  const solo: { hero: string; result: SimResult }[] = []
  for (const cand of joinerCandidates(catalog, opts.joinerPool)) {
    solo.push({ hero: cand.name, result: await step(withJoiners(current, [{ hero: cand.name, level }], QUICK_RUNS), "joiners") })
  }
  solo.sort(byExpected)
  if (solo.length === 0 || !betterExpected(solo[0].result, none)) return { team: [], result: none }
  const shortlist = solo.slice(0, JOINER_SHORTLIST).map((x) => x.hero)
  let team: Joiner[] = [{ hero: solo[0].hero, level }]
  let result = solo[0].result
  for (let k = 1; k < catalog.joinersCounted; k++) {
    let pick: { team: Joiner[]; result: SimResult } | null = null
    for (const hero of shortlist) {
      const trial = [...team, { hero, level }]
      const r = await step(withJoiners(current, trial, QUICK_RUNS), "team")
      if (!pick || betterExpected(r, pick.result)) pick = { team: trial, result: r }
    }
    if (!pick || !betterExpected(pick.result, result)) break
    team = pick.team
    result = pick.result
  }
  return { team, result }
}

export async function findBest(request: Rec, catalog: SimCatalog, opts: SearchOptions, hooks: SearchHooks): Promise<BestConfig> {
  let done = 0
  const total = estimateCalls(request, catalog, opts)
  let phase: SearchPhase = "stats"
  const step = async (body: Rec): Promise<SimResult> => {
    const r = await hooks.sim(body)
    done += 1
    hooks.progress?.(phase, done, Math.max(total, done))
    return r
  }
  const rally = isRally(request)
  const realHeroes = leaderHeroes(request)
  const realJoiners = joinersOf(request)
  const realMix = mixOf(typeTotals(request))

  // Le rapport sur 1 000 combats ne dépend pas de la recherche : il part tout de suite.
  const realBody = rally
    ? withJoiners(withHeroes(request, realHeroes, DEEP_RUNS), realJoiners, DEEP_RUNS)
    : withHeroes(request, realHeroes, DEEP_RUNS)
  const realP = hooks.sim(realBody)
  realP.catch(() => undefined)

  // 1. Héros du leader. Les stats du rapport incluent celles des héros d'origine : on lit la fiche de
  //    chaque candidat (à ses niveaux, avec l'équipement de la place), puis on échange les fiches.
  hooks.progress?.(phase, 0, total)
  let heroes = realHeroes
  let heroRes = await step(withHeroes(request, heroes, QUICK_RUNS))
  const realNames = realHeroes.map(heroName)
  const candidates = realHeroes.map((h) => heroCandidates(catalog, h, realNames, opts.leaders))
  const ownStats = canShiftStats(request) && realNames.every((n) => heroRes.cards[n] !== undefined)
  const realCards = heroRes.cards
  const cards = realHeroes.map(() => new Map<string, HeroCard>())
  if (ownStats) {
    const queues = candidates.map((c) => [...c])
    while (queues.some((q) => q.length > 0)) {
      const used = new Set<string>()
      const batch = realHeroes.map((h, i) => {
        const k = queues[i].findIndex((c) => !used.has(c.name))
        if (k < 0) return h
        const [cand] = queues[i].splice(k, 1)
        used.add(cand.name)
        return swapHero(h, cand, opts.levelsOf(cand.name))
      })
      const r = await step(withHeroes(request, batch, QUICK_RUNS))
      batch.forEach((h, i) => {
        const card = r.cards[heroName(h)]
        if (card) cards[i].set(heroName(h), card)
      })
    }
  }
  /** La requête avec ces héros, chacun avec ses propres stats. */
  const withLeaders = (hs: Rec[]): Rec => {
    const swaps: HeroSwap[] = []
    hs.forEach((h, i) => {
      const cand = candidates[i].find((c) => c.name === heroName(h))
      const to = cards[i].get(heroName(h))
      if (ownStats && cand && to) swaps.push({ troop: cand.troop, from: realCards[realNames[i]], to })
    })
    return shiftStats(withHeroes(request, hs, QUICK_RUNS), swaps)
  }
  phase = "heroes"
  for (let i = 0; i < heroes.length; i++) {
    for (const cand of candidates[i]) {
      if (heroes.some((h) => heroName(h) === cand.name)) continue
      // Sans fiche lisible, ce héros serait jugé avec les stats d'un autre : on ne le propose pas.
      if (ownStats && !cards[i].has(cand.name)) continue
      const trial = heroes.map((h, j) => (j === i ? swapHero(realHeroes[i], cand, opts.levelsOf(cand.name)) : h))
      const r = await step(withLeaders(trial))
      if (betterExpected(r, heroRes)) {
        heroRes = r
        heroes = trial
      }
    }
  }
  let current = withLeaders(heroes)
  let currentRes = heroRes

  // 2. Joiners (ralliement).
  let joiners = realJoiners
  if (rally) {
    const found = await searchJoiners(current, catalog, opts, (body, p) => {
      phase = p
      return step(body)
    })
    // Les joiners du rapport restent s'ils font mieux que l'équipe trouvée.
    if (betterExpected(found.result, currentRes)) {
      joiners = found.team
      currentRes = found.result
    }
    current = withJoiners(current, joiners, QUICK_RUNS)
  }

  // 3. Répartition des troupes avec ces héros et joiners : grille à 20 %, puis 10 % et 5 % autour du meilleur.
  phase = "mix"
  const types = typesIn(typeTotals(request))
  const tried: { mix: Mix; result: SimResult }[] = [{ mix: realMix, result: currentRes }]
  const pass = async (mixes: Mix[]) => {
    for (const mix of mixes) {
      if (tried.some((t) => sameMix(t.mix, mix))) continue
      tried.push({ mix, result: await step(applyMix(current, mix, QUICK_RUNS)) })
    }
  }
  const top = () => [...tried].sort(byPlayed)[0]
  await pass(gridMixes(0.2, types))
  await pass(nearMixes(top().mix, 0.1, 0.1, types))
  await pass(nearMixes(top().mix, 0.05, 0.05, types))

  // 4. Finale sur 1 000 combats : la répartition du rapport et les meilleures trouvées.
  phase = "confirm"
  const finalists = [realMix, ...[...tried].sort(byPlayed).map((t) => t.mix).filter((m) => !sameMix(m, realMix)).slice(0, MIX_FINALISTS)]
  let mix = realMix
  let best: SimResult | null = null
  for (const m of finalists) {
    const r = await step(applyMix(current, m, DEEP_RUNS))
    if (better(r, best)) {
      best = r
      mix = m
    }
  }
  const real = await realP
  done += 1
  hooks.progress?.(phase, done, done)

  const win = best !== null && better(best, real)
  return {
    rally,
    counted: catalog.joinersCounted,
    heroes: (win ? heroes : realHeroes).map(heroName),
    joiners: win ? joiners : realJoiners,
    mix: win ? mix : realMix,
    best: win && best ? best : real,
    real,
    realHeroes: realHeroes.map(heroName),
    realJoiners,
    realMix,
    same: !win,
    ownStats,
    calls: done,
  }
}

/** Effectif de chaque type pour une répartition, sur le total du rapport. */
export function mixCounts(request: Rec, mix: Mix): Record<(typeof TROOP_TYPES)[number], number> {
  const t = typeTotals(request)
  const total = t.infantry + t.cavalry + t.archer
  return { infantry: Math.round(total * mix.infantry), cavalry: Math.round(total * mix.cavalry), archer: Math.round(total * mix.archer) }
}
