// Module « Simulateur de combat » : logique pure (sans réseau ni React).
// Lit les réponses de POST /api/v1/battle-sim/simulate et prépare les répartitions
// de troupes à tester. Une réponse inattendue donne une valeur vide, jamais une exception.

export type TroopType = "infantry" | "cavalry" | "archer"
export const TROOP_TYPES: readonly TroopType[] = ["infantry", "cavalry", "archer"]

/** Part de chaque type dans une armée (somme = 1). */
export type Mix = Record<TroopType, number>

type Rec = Record<string, unknown>
const obj = (x: unknown): Rec => (x && typeof x === "object" && !Array.isArray(x) ? (x as Rec) : {})
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null)
const isType = (x: unknown): x is TroopType => x === "infantry" || x === "cavalry" || x === "archer"

export type Side = "attacker" | "defender" | "draw"
/** Un camp du combat : celui qui attaque ou celui qui défend. */
export type Camp = "attacker" | "defender"
export const otherCamp = (c: Camp): Camp => (c === "attacker" ? "defender" : "attacker")
const side = (x: unknown): Side | null => (x === "attacker" || x === "defender" || x === "draw" ? x : null)

/** Stats qu'un héros apporte à son type de troupes, en %. */
export interface HeroCard {
  attack: number
  defense: number
  lethality: number
  health: number
}
export const CARD_STATS = ["attack", "defense", "lethality", "health"] as const
export type StatName = (typeof CARD_STATS)[number]

function parseCards(raw: unknown): Record<string, HeroCard> {
  const out: Record<string, HeroCard> = {}
  for (const h of arr(raw).map(obj)) {
    const c = obj(h.card)
    if (typeof h.hero !== "string" || CARD_STATS.some((k) => num(c[k]) === null)) continue
    out[h.hero] = { attack: c.attack as number, defense: c.defense as number, lethality: c.lethality as number, health: c.health as number }
  }
  return out
}

/** Une compétence en double qui ne se cumule pas, ou sans effet dans un vrai combat. */
export interface WastedSkill {
  camp: Camp
  kind: "duplicate" | "useless"
  skill: string
}

export interface SimResult {
  /** Vainqueur du combat « attendu ». */
  winner: Side | null
  /** Chances de victoire en %, sur les combats joués. */
  win: { attacker: number; defender: number; draw: number }
  runs: number | null
  /** Pertes moyennes sur les combats joués. */
  attackerLost: number | null
  defenderLost: number | null
  /**
   * Pertes du combat « attendu » : sans tirage au sort, donc comparables d'une requête à l'autre.
   * La moyenne de 100 combats, elle, bouge de quelques % entre deux requêtes équivalentes.
   */
  expected: { attackerLost: number; defenderLost: number } | null
  /** Fiche de stats de chaque héros de l'attaquant (étoiles, arme et équipement compris), par nom. */
  cards: Record<string, HeroCard>
  /** La même chose pour les héros du défenseur. */
  defenderCards?: Record<string, HeroCard>
  /** Compétences qui n'apportent rien, dans chaque camp, d'après les notes du simulateur. */
  wasted?: WastedSkill[]
  /** Stats finales en %, telles que le rapport les affiche, par camp et par type. */
  stats?: Record<Camp, Partial<Record<TroopType, HeroCard>>>
  attackerTroops: number | null
  defenderTroops: number | null
  /** Ce qui s'est vraiment passé (seulement quand on simule un rapport). */
  actual: { winner: Side | null; attackerLost: number | null; defenderLost: number | null } | null
}

/** Les quatre stats d'un objet, ou null s'il en manque une. */
function parseFour(x: unknown): HeroCard | null {
  const o = obj(x)
  const [attack, defense, lethality, health] = CARD_STATS.map((k) => num(o[k]))
  return attack === null || defense === null || lethality === null || health === null ? null : { attack, defense, lethality, health }
}

function parseStats(x: unknown): SimResult["stats"] {
  const of = (camp: Camp) => {
    const out: Partial<Record<TroopType, HeroCard>> = {}
    for (const k of TROOP_TYPES) {
      const four = parseFour(obj(obj(x)[camp])[k])
      if (four) out[k] = four
    }
    return out
  }
  return { attacker: of("attacker"), defender: of("defender") }
}

/** Notes « duplicate … does not stack » et « … does nothing in real fights », pour les deux camps. */
function parseWasted(notes: unknown): WastedSkill[] {
  const out: WastedSkill[] = []
  for (const n of arr(notes)) {
    if (typeof n !== "string") continue
    const dup = /^(Attacker|Defender): duplicate (.+?) \(\d+\) does not stack/.exec(n)
    const none = /^(Attacker|Defender): (.+?) \(\d+\) does nothing in real fights/.exec(n)
    const m = dup ?? none
    if (m) out.push({ camp: m[1] === "Attacker" ? "attacker" : "defender", kind: dup ? "duplicate" : "useless", skill: m[2] })
  }
  return out
}

export function parseSimResult(raw: unknown): SimResult {
  const o = obj(raw)
  const w = obj(o.win_chance)
  const runs = obj(o.runs)
  const exp = obj(o.expected)
  const act = obj(obj(o.report).actual)
  const expA = num(obj(exp.attacker).lost)
  const expD = num(obj(exp.defender).lost)
  const hasActual = Object.keys(act).length > 0
  return {
    winner: side(o.winner),
    win: { attacker: num(w.attacker) ?? 0, defender: num(w.defender) ?? 0, draw: num(w.draw) ?? 0 },
    runs: num(runs.count),
    attackerLost: num(obj(runs.attacker_lost).mean),
    defenderLost: num(obj(runs.defender_lost).mean),
    expected: expA !== null && expD !== null ? { attackerLost: expA, defenderLost: expD } : null,
    cards: parseCards(obj(obj(o.applied).attacker).heroes),
    defenderCards: parseCards(obj(obj(o.applied).defender).heroes),
    wasted: parseWasted(o.notes),
    stats: parseStats(o.final_stats),
    attackerTroops: num(obj(exp.attacker).troops),
    defenderTroops: num(obj(exp.defender).troops),
    actual: hasActual
      ? { winner: side(act.winner), attackerLost: num(obj(act.attacker).lost), defenderLost: num(obj(act.defender).lost) }
      : null,
  }
}

/** La requête éditable renvoyée avec include=["request"], si elle a une armée d'attaque lisible. */
export function extractRequest(raw: unknown): Rec | null {
  const req = obj(obj(raw).request)
  return arr(obj(req.attacker).troops).length > 0 ? req : null
}

export const totalOf = (m: Mix): number => m.infantry + m.cavalry + m.archer

export interface TroopRow {
  tier: number
  tg: number
  count: number
}

/** Les lignes de troupes d'un camp pour un type, du plus haut tier / TG au plus bas. */
export function troopRows(request: Rec, sideName: Camp, type: TroopType): TroopRow[] {
  return arr(obj(request[sideName]).troops)
    .map(obj)
    .filter((r) => r.type === type)
    .map((r) => ({ tier: num(r.tier) ?? 0, tg: num(r.tg) ?? 0, count: num(r.count) ?? 0 }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.tier - a.tier || b.tg - a.tg)
}

/** Effectif de chaque type d'un camp. */
export function sideTotals(request: Rec, sideName: Camp): Mix {
  const t: Mix = { infantry: 0, cavalry: 0, archer: 0 }
  for (const k of TROOP_TYPES) t[k] = troopRows(request, sideName, k).reduce((s, r) => s + r.count, 0)
  return t
}

/** Les types présents dans l'armée (on ne peut pas créer un type absent du rapport). */
export const typesIn = (t: Mix): TroopType[] => TROOP_TYPES.filter((k) => t[k] > 0)

export function mixOf(t: Mix): Mix {
  const total = totalOf(t)
  if (total <= 0) return { infantry: 0, cavalry: 0, archer: 0 }
  return { infantry: t.infantry / total, cavalry: t.cavalry / total, archer: t.archer / total }
}

/**
 * Une nouvelle requête où ce camp garde son total de troupes, réparti selon `mix`.
 * Dans chaque type, le mélange de tiers et de TG du rapport est conservé.
 */
export function applyMix(request: Rec, mix: Mix, runs: number, camp: Camp = "attacker"): Rec {
  const rows = arr(obj(request[camp]).troops).map(obj)
  const totals = sideTotals(request, camp)
  const total = totalOf(totals)
  const troops: Rec[] = []
  for (const k of TROOP_TYPES) {
    if (totals[k] <= 0 || mix[k] <= 0) continue
    const target = total * mix[k]
    for (const r of rows) {
      const n = num(r.count)
      if (r.type !== k || n === null || n <= 0) continue
      const count = Math.round((target * n) / totals[k])
      if (count > 0) troops.push({ ...r, count })
    }
  }
  return withTroops(request, troops, runs, camp)
}

const round = (x: number) => Math.round(x * 1000) / 1000

/** Toutes les répartitions par pas de `step` (0.1 = 10 %), limitées aux types présents. */
export function gridMixes(step: number, types: readonly TroopType[]): Mix[] {
  const n = Math.round(1 / step)
  const out: Mix[] = []
  for (let i = 0; i <= n; i++) {
    for (let c = 0; i + c <= n; c++) {
      const m: Mix = { infantry: round(i * step), cavalry: round(c * step), archer: round((n - i - c) * step) }
      if (TROOP_TYPES.every((k) => m[k] === 0 || types.includes(k))) out.push(m)
    }
  }
  return out
}

/** Les répartitions de la grille `step` à moins de `span` de `center` sur chaque type, centre exclu. */
export function nearMixes(center: Mix, step: number, span: number, types: readonly TroopType[]): Mix[] {
  return gridMixes(step, types).filter(
    (m) => TROOP_TYPES.every((k) => Math.abs(m[k] - center[k]) <= span + 1e-9) && !sameMix(m, center)
  )
}

export const sameMix = (a: Mix, b: Mix): boolean => TROOP_TYPES.every((k) => Math.abs(a[k] - b[k]) < 1e-6)

/** Un résultat vu par un camp : ses chances de victoire (%), ce qu'il inflige et ce qu'il subit. */
export function outcome(r: SimResult, camp: Camp): { win: number; dealt: number | null; taken: number | null } {
  return camp === "attacker"
    ? { win: r.win.attacker, dealt: r.defenderLost, taken: r.attackerLost }
    : { win: r.win.defender, dealt: r.attackerLost, taken: r.defenderLost }
}

/** Vrai si `a` est meilleur que `b` pour ce camp : plus de victoires, puis plus de pertes infligées. */
export function better(a: SimResult, b: SimResult | null, camp: Camp = "attacker"): boolean {
  if (!b) return true
  const x = outcome(a, camp)
  const y = outcome(b, camp)
  if (x.win !== y.win) return x.win > y.win
  const da = x.dealt ?? -1
  const db = y.dealt ?? -1
  if (Math.abs(da - db) >= 1) return da > db
  // Mêmes pertes infligées (par exemple un ennemi toujours anéanti) : moins de pertes subies.
  return (x.taken ?? Infinity) < (y.taken ?? Infinity)
}

/**
 * Comme `better`, mais sur le combat « attendu », sans hasard : pour classer des essais proches.
 * Sans combat attendu lisible, retombe sur les combats joués.
 */
export function betterExpected(a: SimResult, b: SimResult | null, camp: Camp = "attacker"): boolean {
  if (!b) return true
  if (!a.expected || !b.expected) return better(a, b, camp)
  const wa = a.winner === camp
  const wb = b.winner === camp
  if (wa !== wb) return wa
  const [dealt, taken] = camp === "attacker" ? (["defenderLost", "attackerLost"] as const) : (["attackerLost", "defenderLost"] as const)
  if (Math.abs(a.expected[dealt] - b.expected[dealt]) >= 1) return a.expected[dealt] > b.expected[dealt]
  return a.expected[taken] < b.expected[taken]
}

/** Pourcentages saisis (entiers) → répartition, ou null si la somme ne fait pas 100. */
export function mixFromPercents(p: Record<TroopType, number>): Mix | null {
  if (TROOP_TYPES.some((k) => !Number.isFinite(p[k]) || p[k] < 0)) return null
  if (Math.round(p.infantry + p.cavalry + p.archer) !== 100) return null
  return { infantry: p.infantry / 100, cavalry: p.cavalry / 100, archer: p.archer / 100 }
}

/** Un ID de mail de rapport : chiffres seulement (1 à 25), espaces autour retirés. */
export function cleanMailId(raw: string): string | null {
  const id = raw.trim()
  return /^\d{1,25}$/.test(id) ? id : null
}

// ---------- Ralliement : héros du leader et joiners ----------

/** Un héros du catalogue du simulateur (GET /battle-sim/catalog). */
export interface CatalogHero {
  name: string
  troop: TroopType
  rarity: string
  /** Génération du héros (1 = dès le début ; les suivantes se débloquent avec le temps). */
  generation: number
  hasWidget: boolean
  /** Quand l'arme exclusive agit : "rally", "defender"… (null si inconnu ou pas d'arme). */
  widgetScope: string | null
  /** La compétence active quand le héros est joiner d'un rallye, si le simulateur la modélise. */
  joinerSkill: string | null
}

export interface SimCatalog {
  heroes: CatalogHero[]
  maxStar: number
  maxWidget: number
  /** Combien de joiners le jeu compte (4 d'après le catalogue). */
  joinersCounted: number
  heroesPerSide: number
}

export function parseCatalog(raw: unknown): SimCatalog {
  const o = obj(raw)
  const limits = obj(o.limits)
  const heroes: CatalogHero[] = []
  for (const h of arr(o.heroes).map(obj)) {
    if (typeof h.name !== "string" || h.name === "" || !isType(h.troop)) continue
    const joiner = arr(h.skills)
      .map(obj)
      .find((s) => s.joiner === true && s.modelled === true && typeof s.name === "string")
    heroes.push({
      name: h.name,
      troop: h.troop,
      rarity: typeof h.rarity === "string" ? h.rarity : "",
      generation: num(h.generation) ?? 1,
      hasWidget: Object.keys(obj(h.widget)).length > 0,
      widgetScope: typeof obj(h.widget).scope === "string" ? (obj(h.widget).scope as string) : null,
      joinerSkill: joiner ? (joiner.name as string) : null,
    })
  }
  const counted = num(limits.joiners_counted)
  const perSide = num(limits.heroes_per_side)
  const hl = obj(o.hero_limits)
  return {
    heroes,
    maxStar: num(hl.max_star) ?? 30,
    maxWidget: num(hl.max_widget) ?? 10,
    joinersCounted: counted !== null && counted > 0 ? Math.floor(counted) : 4,
    heroesPerSide: perSide !== null && perSide > 0 ? Math.floor(perSide) : 3,
  }
}

/** Vrai si l'attaquant de la requête est un ralliement (pas une attaque solo). */
export function isRally(request: Rec): boolean {
  return request.rally === true || arr(obj(request.attacker).joiners).length > 0
}

/**
 * Vrai si les joiners de ce camp comptent : l'attaquant en a dans un ralliement ; le défenseur, face à un
 * ralliement ou quand le combat lui en donne déjà.
 */
export const usesJoiners = (request: Rec, camp: Camp): boolean =>
  isRally(request) || (camp === "defender" && joinersOf(request, "defender").length > 0)

/** Fiches de stats des héros de ce camp, par nom. */
export const cardsOf = (r: SimResult, camp: Camp): Record<string, HeroCard> => (camp === "attacker" ? r.cards : (r.defenderCards ?? {}))

/** Compétences de ce camp en double qui ne se cumulent pas, d'après les notes du simulateur. */
export const duplicatesOf = (r: SimResult, camp: Camp): string[] =>
  [...new Set((r.wasted ?? []).filter((w) => w.camp === camp && w.kind === "duplicate").map((w) => w.skill))]

/** Les héros du leader : noms et objets complets (étoiles, arme, équipement) tels que le rapport les donne. */
export function leaderHeroes(request: Rec, camp: Camp = "attacker"): Rec[] {
  return arr(obj(request[camp]).heroes)
    .map((h) => (typeof h === "string" ? { hero: h } : obj(h)))
    .filter((h) => typeof h.hero === "string" && h.hero !== "")
}

export const heroName = (h: Rec): string => (typeof h.hero === "string" ? h.hero : "")

/** Joiners du rapport : nom du héros et niveau de compétence. */
export function joinersOf(request: Rec, camp: Camp = "attacker"): { hero: string; level: number }[] {
  return arr(obj(request[camp]).joiners)
    .map(obj)
    .filter((j) => typeof j.hero === "string")
    .map((j) => ({ hero: j.hero as string, level: num(j.level) ?? 5 }))
}

/**
 * Remplace un héros du leader par un autre en gardant le même investissement
 * (étoiles, équipement, niveau d'arme si le nouveau héros en a une).
 * Les compétences sont omises : le simulateur les met alors à leur niveau maximum.
 */
export function swapHero(current: Rec, next: CatalogHero, levels: HeroLevels = {}): Rec {
  const out: Rec = { hero: next.name }
  const star = levels.star ?? current.star
  if (star !== undefined) out.star = star
  if (current.gear !== undefined) out.gear = current.gear
  const widget = levels.widget ?? current.widget
  if (next.hasWidget && widget !== undefined) out.widget = widget
  return out
}

/** Niveaux choisis pour les héros remplaçants ; absent = comme le héros remplacé. */
export interface HeroLevels {
  star?: number
  widget?: number
}

/** La plus haute génération de héros vue dans ce camp (leader et joiners) : le joueur l'a débloquée. */
export function reportGeneration(request: Rec, catalog: SimCatalog, camp: Camp = "attacker"): number {
  const names = [...leaderHeroes(request, camp).map(heroName), ...joinersOf(request, camp).map((j) => j.hero)]
  let g = 1
  for (const n of names) {
    const h = catalog.heroes.find((x) => x.name === n)
    if (h && h.generation > g) g = h.generation
  }
  return g
}

/** Les héros utilisables : génération débloquée et non exclus par le joueur. */
export const availableHeroes = (catalog: SimCatalog, maxGen: number, excluded: readonly string[]): CatalogHero[] =>
  catalog.heroes.filter((h) => h.generation <= maxGen && !excluded.includes(h.name))

/** Un entier saisi dans [min, max], ou undefined si le champ est vide ou invalide. */
export function levelInput(raw: string, min: number, max: number): number | undefined {
  if (raw.trim() === "") return undefined
  const n = Number(raw)
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined
}

function sideRequest(request: Rec, runs: number, patch: Rec, camp: Camp = "attacker"): Rec {
  // Le type de combat (solo ou ralliement) reste celui du rapport.
  const next: Rec = { ...request, runs, [camp]: { ...obj(request[camp]), ...patch } }
  delete next.report
  delete next.include
  return next
}

/** La requête avec d'autres héros pour le leader (le reste inchangé). */
export const withHeroes = (request: Rec, heroes: Rec[], runs: number, camp: Camp = "attacker"): Rec =>
  sideRequest(request, runs, { heroes }, camp)

/** La requête avec d'autres joiners (le reste inchangé). */
export const withJoiners = (request: Rec, joiners: { hero: string; level: number }[], runs: number, camp: Camp = "attacker"): Rec =>
  sideRequest(request, runs, { joiners }, camp)

/** La requête avec d'autres troupes dans un camp (le reste inchangé). */
export const withTroops = (request: Rec, troops: Rec[], runs: number, camp: Camp): Rec => sideRequest(request, runs, { troops }, camp)

/** Les héros candidats pour la place d'un héros du leader : même type de troupe, autre nom, mythiques seulement. */
export function heroCandidates(
  catalog: SimCatalog,
  slot: Rec,
  taken: readonly string[],
  pool: readonly CatalogHero[] = catalog.heroes
): CatalogHero[] {
  const current = catalog.heroes.find((h) => h.name === heroName(slot))
  if (!current) return []
  return pool.filter(
    (h) =>
      h.troop === current.troop &&
      h.name !== current.name &&
      !taken.includes(h.name) &&
      h.rarity !== "rare" &&
      h.rarity !== "epic"
  )
}

/** Les héros dont la compétence de joiner est modélisée par le simulateur. */
export const joinerCandidates = (catalog: SimCatalog, pool: readonly CatalogHero[] = catalog.heroes): CatalogHero[] =>
  pool.filter((h) => h.joinerSkill !== null)

// ---------- Stats des héros dans un rapport ----------
//
// Les stats brutes d'un rapport (bonus.mode = "report") incluent déjà la fiche des héros du leader,
// et le simulateur les garde telles quelles quand on change un héros. Pour comparer deux héros, il
// faut donc retirer la fiche de l'ancien et ajouter celle du nouveau. Vérifié sur deux rapports du
// même joueur avec des héros différents : ses 12 stats sans héros sont égales à 0,05 point près.

/** Première des 4 clés (attaque, défense, létalité, santé) de chaque type de troupes, en centièmes de %. */
const BUFF_BASE: Record<TroopType, number> = { infantry: 10101, cavalry: 10105, archer: 10109 }
/**
 * Bonus des armes de ralliement (attaque, létalité). Retirés, le simulateur les recalcule d'après
 * les armes des héros envoyés ; il n'active pas une arme défensive côté attaquant.
 */
const RALLY_WIDGET_BUFFS = ["10305", "10307"] as const
/** Bonus des armes défensives (attaque, défense, létalité, santé), recalculés de la même façon. Vérifié sur un rapport. */
const DEFENDER_WIDGET_BUFFS = ["10301", "10302", "10303", "10304"] as const

export interface HeroSwap {
  troop: TroopType
  from: HeroCard
  to: HeroCard
}

/** Vrai si les stats brutes de ce camp sont lisibles : les fiches des héros peuvent être échangées. */
export function canShiftStats(request: Rec, camp: Camp = "attacker"): boolean {
  const bonus = obj(obj(request[camp]).bonus)
  const buffs = obj(bonus.buffs)
  return bonus.mode === "report" && TROOP_TYPES.every((t) => CARD_STATS.every((_, j) => num(buffs[String(BUFF_BASE[t] + j)]) !== null))
}

/** La requête avec, dans les stats de ce camp, la fiche de chaque ancien héros remplacée par celle du nouveau. */
export function shiftStats(request: Rec, swaps: readonly HeroSwap[], camp: Camp = "attacker"): Rec {
  if (swaps.length === 0 || !canShiftStats(request, camp)) return request
  const army = obj(request[camp])
  const bonus = obj(army.bonus)
  const buffs: Rec = { ...obj(bonus.buffs) }
  for (const { troop, from, to } of swaps) {
    CARD_STATS.forEach((k, j) => {
      const key = String(BUFF_BASE[troop] + j)
      buffs[key] = Math.max(0, (num(buffs[key]) ?? 0) + Math.round((to[k] - from[k]) * 100))
    })
  }
  if (camp === "defender") for (const key of DEFENDER_WIDGET_BUFFS) delete buffs[key]
  else if (isRally(request)) for (const key of RALLY_WIDGET_BUFFS) delete buffs[key]
  return { ...request, [camp]: { ...army, bonus: { ...bonus, buffs } } }
}

/** La requête où une stat brute d'un camp gagne `points` (en % : +50 = « +50 % » d'équipement ou de gemmes). */
export function addStat(request: Rec, camp: Camp, troop: TroopType, stat: StatName, points: number): Rec {
  const army = obj(request[camp])
  const bonus = obj(army.bonus)
  const buffs = obj(bonus.buffs)
  const key = String(BUFF_BASE[troop] + CARD_STATS.indexOf(stat))
  return { ...request, [camp]: { ...army, bonus: { ...bonus, buffs: { ...buffs, [key]: (num(buffs[key]) ?? 0) + Math.round(points * 100) } } } }
}

/**
 * Avance d'un camp, de -1 à 1 : part de l'ennemi détruite moins part de son armée perdue, en moyenne
 * sur les combats joués. Dans un combat serré, le combat « attendu » du simulateur avance par
 * paliers (un tour de plus ou de moins) et sous-estime la santé : l'écart mesuré était deux fois
 * plus grand que celui de 100 combats joués. Null si illisible.
 */
export function margin(r: SimResult, camp: Camp): number | null {
  const al = r.attackerLost
  const dl = r.defenderLost
  if (al === null || dl === null || !r.attackerTroops || !r.defenderTroops) return null
  const m = dl / r.defenderTroops - al / r.attackerTroops
  return camp === "attacker" ? m : -m
}

/** Empreinte courte d'un texte (clé de cache des options). */
export function hashText(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(36)
}
