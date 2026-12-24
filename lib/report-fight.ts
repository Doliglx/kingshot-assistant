// Des captures d'un rapport (report-ocr.ts) à une saisie du simulateur (battle-manual.ts). Logique pure.
// Les héros et les joiners ne sont pas lus : le joueur les choisit.

import { CARD_STATS, TROOP_TYPES, otherCamp, type Camp, type StatName } from "./battle-logic"
import { MAX_TIER, emptyFight, noBonus, type ManualArmy, type ManualFight } from "./battle-manual"
import { assignTypes, typeOptions, type IconReading, type Reading } from "./report-icons"
import { LOW, type BonusReading, type CaptureReading, type SideReading } from "./report-ocr"
import { bonusKey } from "./report-text"

export type CaptureWarning = "icons" | "small" | "several" | "unknown" | "unread"

/** Les icônes d'un joueur, dont le type est à confirmer quand il en a moins de trois. */
export interface CaptureIcons {
  icons: IconReading[]
  /** Type choisi de chaque icône, de gauche à droite (0 infanterie, 1 cavalerie, 2 archers). */
  types: number[]
  /** Faux : le joueur doit confirmer. */
  sure: boolean
}

export interface CaptureInfo {
  mailId: string | null
  /** Joueur 1 (gauche) puis joueur 2 (droite). */
  players: [CaptureIcons, CaptureIcons]
  /** Vrai si une capture dit qui attaque. */
  roleKnown: boolean
  /** Vrai si l'écran des bonus spéciaux a été lu. */
  bonuses: boolean
  warnings: CaptureWarning[]
}

/** Sous cette largeur, la capture a été réduite ou recadrée : les chiffres sont moins sûrs. */
const SMALL = 700

const shown = (r: Reading<number | null>): string => (r.value === null ? "" : String(r.value))
const doubtful = (r: Reading<unknown>): boolean => r.confidence < LOW

/** Les effectifs, tiers et TG d'une armée d'après ses icônes ; le reste de la saisie est gardé. */
export function withIcons(army: ManualArmy, { icons, types }: Pick<CaptureIcons, "icons" | "types">): ManualArmy {
  const troops = { ...army.troops }
  let unsure = army.unsure.filter((f) => !/-(count|tier|tg)$/.test(f))
  TROOP_TYPES.forEach((k, i) => {
    const icon = icons[types.indexOf(i)]
    if (!icon) {
      troops[k] = { ...troops[k], count: "" }
      return
    }
    const level = icon.level.value
    const levelOk = level !== null && level <= MAX_TIER
    troops[k] = {
      ...troops[k],
      count: String(icon.troops.value),
      tier: levelOk ? String(level) : "",
      tg: String(icon.badge.value ?? 0),
    }
    if (doubtful(icon.troops)) unsure = [...unsure, `${k}-count`]
    if (doubtful(icon.level) || !levelOk) unsure = [...unsure, `${k}-tier`]
    if (doubtful(icon.badge)) unsure = [...unsure, `${k}-tg`]
  })
  return { ...army, troops, unsure }
}

/** Change le type des icônes d'un joueur (0 = joueur 1, à gauche). */
export function retype(fight: ManualFight, info: CaptureInfo, player: 0 | 1, types: number[]): { fight: ManualFight; info: CaptureInfo } {
  const next: CaptureIcons = { ...info.players[player], types, sure: true }
  const camp = player === 0 ? fight.first : otherCamp(fight.first)
  return {
    fight: { ...fight, [camp]: withIcons(fight[camp], next) },
    info: { ...info, players: player === 0 ? [next, info.players[1]] : [info.players[0], next] },
  }
}

export const typeChoices = (p: CaptureIcons): number[][] => typeOptions(p.icons.length)

/** Les lignes de bonus de toutes les captures, sans les répétitions (deux captures du même écran se recouvrent). */
function mergeBonuses(readings: readonly CaptureReading[]): BonusReading[] {
  const out = new Map<string, BonusReading>()
  for (const r of readings) {
    if (r.kind !== "bonuses") continue
    for (const line of r.lines) {
      const key = bonusKey(line)
      const had = out.get(key)
      const conf = (x: BonusReading) => Math.min(x.left.confidence, x.right.confidence)
      if (!had || conf(line) > conf(had)) out.set(key, line)
    }
  }
  return [...out.values()]
}

/** Vrai si le joueur 1 attaque, faux s'il défend, null si rien ne le dit. */
function firstAttacks(readings: readonly CaptureReading[], bonuses: readonly BonusReading[]): boolean | null {
  const overview = readings.find((r) => r.kind === "overview")
  if (overview) return overview.leftAttacks
  // Les widgets de ralliement n'agissent que chez l'attaquant ; ceux de garnison et le cristal, chez le défenseur.
  let left = 0
  for (const b of bonuses) {
    const sign = b.kind === "rally" ? 1 : b.kind === "garrison" || b.kind === "crystal" ? -1 : 0
    left += sign * (Math.sign(b.left.value ?? 0) - Math.sign(b.right.value ?? 0))
  }
  return left === 0 ? null : left > 0
}

function armyOf(side: SideReading, icons: CaptureIcons, bonuses: readonly BonusReading[], key: "left" | "right", camp: Camp): ManualArmy {
  const base = emptyFight()[camp]
  const unsure: string[] = []
  TROOP_TYPES.forEach((k, i) =>
    CARD_STATS.forEach((s, j) => {
      const r = side.stats[i * 4 + j]
      base.troops[k].stats[s] = shown(r)
      // Les stats d'un type absent ne servent pas : inutile de les faire vérifier.
      const absent = icons.icons.length > 0 && icons.sure && !icons.types.includes(i)
      if (!absent && (doubtful(r) || r.value === null)) unsure.push(`${k}-${s}`)
    })
  )
  if (bonuses.length > 0) {
    const sum = (kinds: readonly string[]) => {
      const out = noBonus()
      const add = (stat: StatName, v: number) => (out[stat] = String(Math.round((Number(out[stat] || 0) + v) * 100) / 100))
      for (const b of bonuses) if (kinds.includes(b.kind) && b[key].value) add(b.stat, b[key].value!)
      return out
    }
    base.special = sum(["squad", "pet"])
    base.malus = sum(["malus"])
    base.crystal = camp === "defender" ? sum(["crystal"]) : noBonus()
    base.widgets = sum([camp === "attacker" ? "rally" : "garrison"])
    const field = { squad: "special", pet: "special", malus: "malus", crystal: "crystal", rally: null, garrison: null } as const
    for (const b of bonuses) if (doubtful(b[key]) && field[b.kind]) unsure.push(`${field[b.kind]}-${b.stat}`)
  }
  base.unsure = [...new Set(unsure)]
  return withIcons(base, icons)
}

/** Le combat lu sur ces captures, ou null si aucune ne montre le tableau des stats. */
export function fightFromCaptures(readings: readonly CaptureReading[]): { fight: ManualFight; info: CaptureInfo } | null {
  const tables = readings.filter((r) => r.kind === "stats")
  // Avec plusieurs tableaux, celui qui montre les troupes.
  const stats = tables.find((r) => r.left.icons.length > 0 && r.right.icons.length > 0) ?? tables[0]
  if (!stats) return null
  const bonuses = mergeBonuses(readings)
  const attacks = firstAttacks(readings, bonuses)
  const iconsOf = (side: SideReading): CaptureIcons => ({ icons: side.icons, ...assignTypes(side.icons.map((i) => i.costs)) })
  const players: [CaptureIcons, CaptureIcons] = [iconsOf(stats.left), iconsOf(stats.right)]

  const first: Camp = attacks === false ? "defender" : "attacker"
  const second = otherCamp(first)
  const fight = emptyFight()
  fight.first = first
  fight[first] = armyOf(stats.left, players[0], bonuses, "left", first)
  fight[second] = armyOf(stats.right, players[1], bonuses, "right", second)

  const warnings: CaptureWarning[] = []
  if (players.some((p) => p.icons.length === 0)) warnings.push("icons")
  if (readings.some((r) => r.kind !== "unknown" && r.sourceWidth < SMALL)) warnings.push("small")
  if (tables.length > 1) warnings.push("several")
  if (readings.some((r) => r.kind === "unknown")) warnings.push("unknown")
  if (readings.some((r) => r.kind === "bonuses" && r.unread > 0)) warnings.push("unread")
  return {
    fight,
    info: {
      mailId: stats.mailId && !doubtful(stats.mailId) ? stats.mailId.value : null,
      players,
      roleKnown: attacks !== null,
      bonuses: bonuses.length > 0,
      warnings,
    },
  }
}
