// Recherche de la meilleure configuration pour un rapport : héros du leader, joiners
// (ralliement seulement) et répartition des troupes. Logique pure : le simulateur est
// passé en paramètre (`sim`), avec son rythme et son cache ; testable sans réseau.

import {
  TROOP_TYPES,
  applyMix,
  attackWidgets,
  better,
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
  swapHero,
  typeTotals,
  typesIn,
  withHeroes,
  withJoiners,
  type CatalogHero,
  type HeroLevels,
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

export type SearchPhase = "heroes" | "joiners" | "team" | "mix" | "confirm"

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
  /** Le rapport tel quel (armes défensives à 0 en attaque), sur 1 000 combats. */
  real: SimResult
  realHeroes: string[]
  realJoiners: Joiner[]
  realMix: Mix
  /** Vrai si rien n'a fait mieux que le rapport. */
  same: boolean
  /** Nombre de simulations demandées (le cache peut en avoir évité). */
  calls: number
}

export interface SearchHooks {
  sim: (body: Rec) => Promise<SimResult>
  progress?: (phase: SearchPhase, done: number, total: number) => void
}

const rank = <T extends { result: SimResult }>(a: T, b: T) => (better(a.result, b.result) ? -1 : better(b.result, a.result) ? 1 : 0)

/** Estimation du nombre de simulations, pour la barre de progression. */
export function estimateCalls(request: Rec, catalog: SimCatalog, opts: SearchOptions): number {
  const heroes = attackWidgets(leaderHeroes(request), catalog)
  const heroCalls = heroes.reduce((n, h) => n + heroCandidates(catalog, h, [], opts.leaders).length, 1)
  const pool = joinerCandidates(catalog, opts.joinerPool)
  const joinerCalls = isRally(request)
    ? 1 + pool.length + Math.min(JOINER_SHORTLIST, pool.length) * Math.max(0, catalog.joinersCounted - 1)
    : 0
  const mixCalls = gridMixes(0.2, typesIn(typeTotals(request))).length + 12
  return 1 + heroCalls + joinerCalls + mixCalls + 1
}

export async function findBest(request: Rec, catalog: SimCatalog, opts: SearchOptions, hooks: SearchHooks): Promise<BestConfig> {
  let done = 0
  const total = estimateCalls(request, catalog, opts)
  let phase: SearchPhase = "heroes"
  const step = async (body: Rec): Promise<SimResult> => {
    const r = await hooks.sim(body)
    done += 1
    hooks.progress?.(phase, done, Math.max(total, done))
    return r
  }
  const fix = (hs: Rec[]) => attackWidgets(hs, catalog)
  const rally = isRally(request)
  const realHeroes = fix(leaderHeroes(request))
  const realJoiners = joinersOf(request)
  const realMix = mixOf(typeTotals(request))

  // Le rapport sur 1 000 combats ne dépend pas de la recherche : il part tout de suite.
  const realBody = rally
    ? withJoiners(withHeroes(request, realHeroes, DEEP_RUNS), realJoiners, DEEP_RUNS)
    : withHeroes(request, realHeroes, DEEP_RUNS)
  const realP = hooks.sim(realBody)
  realP.catch(() => undefined)

  // 1. Héros du leader : chaque place à son tour, les autres fixées.
  hooks.progress?.(phase, 0, total)
  let heroes = realHeroes
  let heroRes = await step(withHeroes(request, heroes, QUICK_RUNS))
  for (let i = 0; i < heroes.length; i++) {
    const taken = heroes.map(heroName)
    for (const cand of heroCandidates(catalog, heroes[i], taken, opts.leaders)) {
      const trial = fix(heroes.map((h, j) => (j === i ? swapHero(h, cand, opts.levelsOf(cand.name)) : h)))
      const r = await step(withHeroes(request, trial, QUICK_RUNS))
      if (better(r, heroRes)) {
        heroRes = r
        heroes = trial
      }
    }
  }
  let current = withHeroes(request, heroes, QUICK_RUNS)
  let currentRes = heroRes

  // 2. Joiners (ralliement) : sans joiner, chacun seul, puis l'équipe tour par tour.
  //    Un joiner n'est gardé que s'il améliore le résultat (un double qui ne se cumule pas est écarté).
  let joiners = realJoiners
  if (rally) {
    phase = "joiners"
    const none = await step(withJoiners(current, [], QUICK_RUNS))
    const pool = joinerCandidates(catalog, opts.joinerPool)
    const solo: { hero: string; result: SimResult }[] = []
    for (const cand of pool) {
      solo.push({ hero: cand.name, result: await step(withJoiners(current, [{ hero: cand.name, level: opts.joinerLevel }], QUICK_RUNS)) })
    }
    solo.sort(rank)
    const shortlist = solo.slice(0, JOINER_SHORTLIST).map((x) => x.hero)
    phase = "team"
    let team: Joiner[] = []
    let teamRes = none
    if (solo.length > 0 && better(solo[0].result, none)) {
      team = [{ hero: solo[0].hero, level: opts.joinerLevel }]
      teamRes = solo[0].result
      for (let k = 1; k < catalog.joinersCounted; k++) {
        let pick: { team: Joiner[]; result: SimResult } | null = null
        for (const hero of shortlist) {
          const trial = [...team, { hero, level: opts.joinerLevel }]
          const r = await step(withJoiners(current, trial, QUICK_RUNS))
          if (!pick || better(r, pick.result)) pick = { team: trial, result: r }
        }
        if (!pick || !better(pick.result, teamRes)) break
        team = pick.team
        teamRes = pick.result
      }
    }
    // Les joiners du rapport restent s'ils font mieux que l'équipe trouvée.
    if (better(teamRes, currentRes)) {
      joiners = team
      currentRes = teamRes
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
  const top = () => [...tried].sort(rank)[0]
  await pass(gridMixes(0.2, types))
  await pass(nearMixes(top().mix, 0.1, 0.1, types))
  await pass(nearMixes(top().mix, 0.05, 0.05, types))
  const mix = top().mix

  // 4. Meilleure configuration contre le rapport, sur 1 000 combats.
  phase = "confirm"
  const best = await step(applyMix(current, mix, DEEP_RUNS))
  const real = await realP
  done += 1
  hooks.progress?.(phase, done, done)

  const win = better(best, real)
  return {
    rally,
    counted: catalog.joinersCounted,
    heroes: (win ? heroes : realHeroes).map(heroName),
    joiners: win ? joiners : realJoiners,
    mix: win ? mix : realMix,
    best: win ? best : real,
    real,
    realHeroes: realHeroes.map(heroName),
    realJoiners,
    realMix,
    same: !win,
    calls: done,
  }
}

/** Effectif de chaque type pour une répartition, sur le total du rapport. */
export function mixCounts(request: Rec, mix: Mix): Record<(typeof TROOP_TYPES)[number], number> {
  const t = typeTotals(request)
  const total = t.infantry + t.cavalry + t.archer
  return { infantry: Math.round(total * mix.infantry), cavalry: Math.round(total * mix.cavalry), archer: Math.round(total * mix.archer) }
}
