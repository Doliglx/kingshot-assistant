// « Passe-partout » : la composition (leaders, joiners, répartition) qui tient le mieux contre
// plusieurs ennemis différents, au lieu du seul ennemi du rapport. Marche pour les deux camps :
// l'attaquant (attaque) ou le défenseur (garnison). Logique pure : le simulateur est en paramètre.

import {
  TROOP_TYPES,
  availableHeroes,
  canShiftStats,
  heroCandidates,
  heroName,
  joinerCandidates,
  joinersOf,
  leaderHeroes,
  margin,
  mixOf,
  otherCamp,
  shiftStats,
  sideTotals,
  swapHero,
  typesIn,
  withHeroes,
  withJoiners,
  usesJoiners,
  type Camp,
  type CatalogHero,
  type HeroCard,
  type HeroSwap,
  type Mix,
  type SimCatalog,
  type SimResult,
} from "./battle-logic"
import { DEEP_RUNS, QUICK_RUNS, type Joiner, type SearchOptions } from "./battle-search"
import { balance, mean, mixArmy, scaleArmy, type Rec, type Sim } from "./battle-lab"

const M = (i: number, c: number, a: number): Mix => ({ infantry: i / 100, cavalry: c / 100, archer: a / 100 })

/** Héros des ennemis : ceux du rapport, ou les plus récents débloqués (1re et 2e génération par type). */
type EnemyHeroes = "report" | "recent" | "second"
interface EnemyPlan {
  mix: Mix
  heroes: EnemyHeroes
}
/**
 * Les ennemis affrontés, selon notre camp : répartitions toutes différentes, pour que cinq ennemis
 * restent cinq même si le rapport a déjà les héros les plus récents. Les deux premiers servent aux tris.
 */
const ENEMIES: Record<Camp, readonly EnemyPlan[]> = {
  // On attaque : garnisons.
  attacker: [
    { mix: M(60, 20, 20), heroes: "report" },
    { mix: M(50, 20, 30), heroes: "recent" },
    { mix: M(60, 40, 0), heroes: "second" },
    { mix: M(40, 30, 30), heroes: "report" },
    { mix: M(55, 15, 30), heroes: "second" },
  ],
  // On défend : attaquants.
  defender: [
    { mix: M(50, 10, 40), heroes: "report" },
    { mix: M(50, 20, 30), heroes: "recent" },
    { mix: M(50, 0, 50), heroes: "second" },
    { mix: M(60, 20, 20), heroes: "report" },
    { mix: M(40, 20, 40), heroes: "recent" },
  ],
}
/** Répartition utilisée pour choisir les héros, avant de chercher la meilleure. */
const START_MIX: Record<Camp, Mix> = { attacker: M(50, 15, 35), defender: M(55, 15, 30) }
const MIXES: readonly Mix[] = [
  M(50, 20, 30),
  M(50, 15, 35),
  M(50, 10, 40),
  M(50, 5, 45),
  M(50, 0, 50),
  M(45, 15, 40),
  M(40, 20, 40),
  M(55, 15, 30),
  M(55, 20, 25),
  M(60, 10, 30),
  M(60, 20, 20),
]
/** Héros gardés par place après le premier tri, puis trios comparés contre tous les ennemis. */
const HEROES_KEPT = 2
const TRIOS_KEPT = 4
const JOINERS_KEPT = 6
const MIXES_KEPT = 2
/** Ennemis utilisés pendant les tris. */
const FAST = [0, 1]
/** Appels prévus par ennemi pour régler son effectif : au départ, puis à chaque nouveau réglage. */
const BALANCE_CALLS = 3
const REBALANCE_CALLS = 2

export type AllRoundPhase = "stats" | "balance" | "heroes" | "joiners" | "mix" | "confirm"

export interface AllRoundEnemy {
  mix: Mix
  heroes: string[]
  /** Chances de victoire de notre camp en %, sur 1 000 combats. */
  best: number
  now: number
  close: boolean
}

export interface AllRound {
  camp: Camp
  rally: boolean
  heroes: string[]
  joiners: Joiner[]
  mix: Mix
  nowHeroes: string[]
  nowJoiners: Joiner[]
  nowMix: Mix
  enemies: AllRoundEnemy[]
  best: number
  now: number
  /** Ce que vaut le changement, en % de troupes en plus face à ces ennemis. Null si un combat n'a pas pu être serré. */
  troopsPct: number | null
  /** Vrai si rien n'a fait mieux que la composition du rapport. */
  same: boolean
}

export interface AllRoundOptions extends SearchOptions {
  /** Génération la plus haute des héros ennemis. */
  generation: number
}

export const canSearchAllRound = (request: Rec): boolean => canShiftStats(request, "attacker") && canShiftStats(request, "defender")

/** Les répartitions testées avec les types présents dans l'armée (un type absent ne peut pas être créé). */
function usableMixes(types: readonly string[], real: Mix): Mix[] {
  const ok = MIXES.filter((m) => TROOP_TYPES.every((k) => m[k] === 0 || types.includes(k)))
  const all = [real, ...ok]
  return all.filter((m, i) => all.findIndex((o) => TROOP_TYPES.every((k) => Math.abs(o[k] - m[k]) < 0.005)) === i)
}

const slotCandidates = (request: Rec, camp: Camp, catalog: SimCatalog, opts: AllRoundOptions): CatalogHero[][] => {
  const real = leaderHeroes(request, camp)
  return real.map((h) => heroCandidates(catalog, h, real.map(heroName), opts.leaders))
}

export function estimateAllRound(request: Rec, camp: Camp, catalog: SimCatalog, opts: AllRoundOptions): { quick: number; deep: number } {
  const n = ENEMIES[camp].length
  const slots = slotCandidates(request, camp, catalog, opts).map((c) => c.length + 1)
  const trios = slots.reduce((a, s) => a * Math.min(HEROES_KEPT, s), 1)
  const heroes = slots.reduce((a, s) => a + s, 0) * FAST.length + trios * FAST.length + TRIOS_KEPT * (n - FAST.length)
  const pool = joinerCandidates(catalog, opts.joinerPool).length
  const kept = Math.min(JOINERS_KEPT, pool)
  const joiners = usesJoiners(request, camp) && pool > 0 ? pool + catalog.joinersCounted * kept * FAST.length : 0
  const mixes = usableMixes(typesIn(sideTotals(request, camp)), mixOf(sideTotals(request, camp))).length
  return { quick: Math.max(3, ...slots) + n * (BALANCE_CALLS + 2 * REBALANCE_CALLS) + heroes + joiners + mixes * 3, deep: n * (1 + MIXES_KEPT) }
}

export async function searchAllRound(
  request: Rec,
  camp: Camp,
  catalog: SimCatalog,
  opts: AllRoundOptions,
  hooks: { sim: Sim; progress?: (phase: AllRoundPhase, done: number, total: number) => void }
): Promise<AllRound> {
  const enemy = otherCamp(camp)
  const est = estimateAllRound(request, camp, catalog, opts)
  const total = est.quick + est.deep
  let done = 0
  let phase: AllRoundPhase = "stats"
  const seen = new Map<string, Promise<SimResult>>()
  const step: Sim = (body) => {
    // Le même combat demandé deux fois n'est joué et compté qu'une fois.
    const key = JSON.stringify(body)
    const hit = seen.get(key)
    if (hit) return hit
    const p = hooks.sim(body).then((r) => {
      done += 1
      hooks.progress?.(phase, done, Math.max(total, done))
      return r
    })
    seen.set(key, p)
    return p
  }
  hooks.progress?.(phase, 0, total)

  const rally = usesJoiners(request, camp)
  const nowHeroes = leaderHeroes(request, camp)
  const enemyHeroes = leaderHeroes(request, enemy)
  const nowJoiners = joinersOf(request, camp)
  const nowMix = mixOf(sideTotals(request, camp))
  const types = typesIn(sideTotals(request, camp))

  // 1. Fiches des héros, par lots : les nôtres d'un côté, celles des ennemis de l'autre.
  const candidates = slotCandidates(request, camp, catalog, opts)
  const infoOf = (name: string) => catalog.heroes.find((h) => h.name === name)
  const trioOf = (rank: 0 | 1): Rec[] =>
    enemyHeroes.map((h) => {
      const troop = infoOf(heroName(h))?.troop
      const list = availableHeroes(catalog, opts.generation, [])
        .filter((c) => c.troop === troop && c.rarity === "mythic")
        .sort((a, b) => b.generation - a.generation || a.name.localeCompare(b.name))
      const pick = list[rank] ?? list[0]
      return pick && pick.name !== heroName(h) ? swapHero(h, pick) : h
    })
  const enemyTrio: Record<EnemyHeroes, Rec[]> = { report: enemyHeroes, recent: trioOf(0), second: trioOf(1) }
  const mineByLot: Rec[][] = [nowHeroes]
  for (let k = 0; k < Math.max(0, ...candidates.map((c) => c.length)); k++) {
    mineByLot.push(nowHeroes.map((h, i) => (candidates[i][k] ? swapHero(h, candidates[i][k], opts.levelsOf(candidates[i][k].name)) : h)))
  }
  const theirsByLot = [enemyTrio.report, enemyTrio.recent, enemyTrio.second]
  const myCards: Record<string, HeroCard> = {}
  const theirCards: Record<string, HeroCard> = {}
  const lots = Math.max(mineByLot.length, theirsByLot.length)
  await Promise.all(
    Array.from({ length: lots }, async (_, i) => {
      const body = withHeroes(withHeroes(request, mineByLot[i] ?? nowHeroes, QUICK_RUNS, camp), theirsByLot[i] ?? enemyHeroes, QUICK_RUNS, enemy)
      const r = await step(body)
      const [mine, theirs] = camp === "attacker" ? [r.cards, r.defenderCards ?? {}] : [r.defenderCards ?? {}, r.cards]
      Object.assign(myCards, mine)
      Object.assign(theirCards, theirs)
    })
  )
  const put = (body: Rec, side: Camp, from: Rec[], to: Rec[], cards: Record<string, HeroCard>): Rec => {
    const swaps: HeroSwap[] = []
    to.forEach((h, i) => {
      const [a, b] = [cards[heroName(from[i])], cards[heroName(h)]]
      const troop = infoOf(heroName(h))?.troop
      if (heroName(h) !== heroName(from[i]) && a && b && troop) swaps.push({ troop, from: a, to: b })
    })
    return shiftStats(withHeroes(body, to, QUICK_RUNS, side), swaps, side)
  }

  // 2. Les ennemis, chacun avec l'effectif qui rend le combat serré contre la composition du rapport.
  phase = "balance"
  const winOf = (r: SimResult) => (camp === "attacker" ? r.win.attacker : r.win.defender)
  const foes = ENEMIES[camp].map((p) => ({
    ...p,
    names: enemyTrio[p.heroes].map(heroName),
    body: mixArmy(put(request, enemy, enemyHeroes, enemyTrio[p.heroes], theirCards), enemy, p.mix, QUICK_RUNS),
  }))

  interface Comp {
    heroes: Rec[]
    joiners: Joiner[]
    mix: Mix
  }
  const now: Comp = { heroes: nowHeroes, joiners: nowJoiners, mix: nowMix }
  /** Le combat de cette composition contre l'ennemi `i`, à cet effectif. */
  const fight = (c: Comp, i: number, scale: number, runs: number): Rec => {
    const body = put(scaleArmy(foes[i].body, enemy, scale, runs), camp, nowHeroes, c.heroes, myCards)
    return mixArmy(rally ? withJoiners(body, c.joiners, runs, camp) : body, camp, c.mix, runs)
  }
  const level = (c: Comp, from: readonly number[]) =>
    Promise.all(foes.map((_, i) => balance((k) => fight(c, i, k, QUICK_RUNS), camp, step, from[i])))
  const nowLevel = await level(now, foes.map(() => 1))
  /** Effectif de chaque ennemi pendant les tris : il suit la composition, sinon tout finit en victoire écrasante. */
  let sizes = nowLevel.map((l) => l.scale)
  const score = async (c: Comp, ids: readonly number[]): Promise<number> =>
    mean(await Promise.all(ids.map(async (i) => margin(await step(fight(c, i, sizes[i], QUICK_RUNS)), camp) ?? -1)))
  async function rank<T>(list: readonly T[], f: (x: T) => Promise<number>): Promise<{ x: T; v: number }[]> {
    const out = await Promise.all(list.map(async (x) => ({ x, v: await f(x) })))
    // Tri stable : à égalité, le premier proposé (celui du rapport) reste devant.
    return out.sort((a, b) => b.v - a.v)
  }
  const all = foes.map((_, i) => i)
  const rest = all.filter((i) => !FAST.includes(i))
  const startMix = TROOP_TYPES.every((k) => START_MIX[camp][k] === 0 || types.includes(k)) ? START_MIX[camp] : nowMix

  // 3. Leaders : chaque héros à sa place, puis tous les trios des meilleurs (un bon trio n'est pas
  //    toujours la somme des meilleurs héros pris un par un).
  phase = "heroes"
  const start: Comp = { heroes: nowHeroes, joiners: nowJoiners, mix: startMix }
  const perSlot = await Promise.all(
    nowHeroes.map(async (h, i) => {
      const options = [h, ...candidates[i].filter((c) => myCards[c.name]).map((c) => swapHero(h, c, opts.levelsOf(c.name)))]
      const ranked = await rank(options, (x) => score({ ...start, heroes: nowHeroes.map((y, j) => (j === i ? x : y)) }, FAST))
      return ranked.slice(0, HEROES_KEPT).map((r) => r.x)
    })
  )
  // Les meilleurs héros réunis changent le rapport de force : les ennemis sont réglés de nouveau.
  sizes = (await level({ ...start, heroes: perSlot.map((s) => s[0]) }, sizes)).map((l) => l.scale)
  const trios = perSlot.reduce<Rec[][]>((acc, opts_) => acc.flatMap((t) => opts_.map((h) => [...t, h])), [[]])
  const firstPass = (await rank(trios, (t) => score({ ...start, heroes: t }, FAST))).slice(0, TRIOS_KEPT)
  const heroes = (
    await rank(firstPass, async (t) => (t.v * FAST.length + (await score({ ...start, heroes: t.x }, rest)) * rest.length) / all.length)
  )[0].x.x
  let comp: Comp = { ...start, heroes }

  // 4. Joiners : chacun à la place du dernier de l'équipe, puis place par place avec les meilleurs.
  if (rally) {
    phase = "joiners"
    const level = opts.joinerLevel
    const counted = catalog.joinersCounted
    const pool = joinerCandidates(catalog, opts.joinerPool).map((h) => ({ hero: h.name, level }))
    if (pool.length > 0) {
      const team = nowJoiners.slice(0, counted)
      const base = team.slice(0, counted - 1)
      const ranked = await rank(pool, (j) => score({ ...comp, joiners: [...base, j] }, [FAST[0]]))
      const kept = ranked.slice(0, JOINERS_KEPT).map((r) => r.x)
      for (let i = 0; team.length < counted && i < counted; i++) team.push(kept[i % kept.length])
      for (let i = 0; i < counted; i++) {
        const options = [team[i], ...kept.filter((k) => k.hero !== team[i].hero || k.level !== team[i].level)]
        team[i] = (await rank(options, (j) => score({ ...comp, joiners: team.map((t, x) => (x === i ? j : t)) }, FAST)))[0].x
      }
      comp = { ...comp, joiners: team }
    }
  }

  // 5. Répartition.
  phase = "mix"
  const mixes = (await rank(usableMixes(types, nowMix), (mix) => score({ ...comp, mix }, [...FAST, rest[0]]))).slice(0, MIXES_KEPT)

  // 6. Finale sur 1 000 combats contre tous les ennemis, à mi-chemin entre l'effectif que tient la
  //    composition du rapport et celui que tient la nouvelle : l'écart se voit des deux côtés.
  phase = "confirm"
  const bestLevel = await level({ ...comp, mix: mixes[0].x }, sizes)
  const middle = foes.map((_, i) => Math.sqrt(nowLevel[i].even * bestLevel[i].even))
  const wins = async (c: Comp) => (await Promise.all(foes.map((_, i) => step(fight(c, i, middle[i], DEEP_RUNS))))).map(winOf)
  const [nowWins, ...finals] = await Promise.all([wins(now), ...mixes.map(({ x: mix }) => wins({ ...comp, mix }))])
  const top = finals.map((w, i) => ({ w, mix: mixes[i].x })).sort((a, b) => mean(b.w) - mean(a.w))[0]
  const same = mean(top.w) <= mean(nowWins)
  hooks.progress?.(phase, done, done)
  const bestWins = same ? nowWins : top.w
  const close = foes.map((_, i) => nowLevel[i].close && bestLevel[i].close)
  return {
    camp,
    rally,
    heroes: (same ? nowHeroes : comp.heroes).map(heroName),
    joiners: rally ? (same ? nowJoiners : comp.joiners) : [],
    mix: same ? nowMix : top.mix,
    nowHeroes: nowHeroes.map(heroName),
    nowJoiners,
    nowMix,
    enemies: foes.map((f, i) => ({ mix: f.mix, heroes: f.names, close: close[i], best: bestWins[i], now: nowWins[i] })),
    best: mean(bestWins),
    now: mean(nowWins),
    troopsPct: same || close.includes(false) ? null : (Math.exp(mean(foes.map((_, i) => Math.log(bestLevel[i].even / nowLevel[i].even)))) - 1) * 100,
    same,
  }
}
