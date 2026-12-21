// « Mes héros » : les héros que le joueur possède, avec leurs étoiles et le niveau de leur arme.
// Saisis dans Réglages, utilisés par le simulateur de combat pour proposer des héros de leader.
// Logique pure + lecture / écriture locale (sans React).

import { KEYS } from "./storage-keys"
import { HEROES, heroByName } from "./heroes"

/** Bornes du simulateur jeablist (catalogue : hero_limits). */
export const MAX_STAR = 30
export const MAX_WIDGET = 10

/** Une étoile du jeu a 6 branches : 5 étoiles = 30 niveaux. */
export const PETALS = 6
export const STARS = MAX_STAR / PETALS

export interface HeroLevel {
  star: number
  widget: number
}

/** Héros possédés, par nom. Un héros absent n'est pas possédé. */
export type Roster = Record<string, HeroLevel>

const int = (v: unknown, max: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0

/** N'importe quoi → une liste sûre : héros connus seulement, niveaux bornés. */
export function sanitizeRoster(raw: unknown): Roster {
  const out: Roster = {}
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out
  for (const [name, v] of Object.entries(raw as Record<string, unknown>)) {
    const h = heroByName(name)
    if (!h || !v || typeof v !== "object" || Array.isArray(v)) continue
    const o = v as Record<string, unknown>
    out[h.name] = { star: int(o.star, MAX_STAR), widget: h.widget ? int(o.widget, MAX_WIDGET) : 0 }
  }
  return out
}

/**
 * Branche touchée dans une étoile (1 à 6), d'après la distance au centre. Les branches se
 * remplissent dans le sens des aiguilles d'une montre à partir du bas : à 4 sur 6, le côté
 * gauche est plein et le côté droit vide, comme dans le jeu. Toucher le centre (moins d'un
 * quart du rayon) vise l'étoile entière.
 */
export function petalAt(dx: number, dy: number, radius: number): number {
  if (Math.hypot(dx, dy) < radius / 4) return PETALS
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI
  const k = Math.round((deg - 90) / 60)
  return (((k % PETALS) + PETALS) % PETALS) + 1
}

/** Nouveau niveau après avoir touché une branche ; toucher la dernière branche remplie l'enlève. */
export function tapStar(current: number, starIndex: number, petal: number): number {
  const target = Math.min(MAX_STAR, Math.max(0, starIndex * PETALS + petal))
  return target === current ? current - 1 : target
}

export const ownedCount = (r: Roster): number => Object.keys(r).length

/** La plus haute génération parmi les héros possédés (0 si aucun). */
export function rosterGeneration(r: Roster): number {
  let g = 0
  for (const name of Object.keys(r)) g = Math.max(g, heroByName(name)?.generation ?? 0)
  return g
}

/** Ordre d'affichage : génération, puis infanterie / cavalerie / archers, puis nom. */
const TROOP_ORDER = { infantry: 0, cavalry: 1, archer: 2 } as const
export const SORTED_HEROES = [...HEROES]
  .filter((h) => h.rarity !== "rare")
  .sort((a, b) => a.generation - b.generation || TROOP_ORDER[a.troop] - TROOP_ORDER[b.troop] || a.name.localeCompare(b.name))

export const ROSTER_EVENT = "ks-assist-heroes-changed"

export function loadRoster(): Roster {
  try {
    const raw = localStorage.getItem(KEYS.heroes)
    return raw ? sanitizeRoster(JSON.parse(raw)) : {}
  } catch {
    return {}
  }
}

export function saveRoster(r: Roster): void {
  try {
    if (ownedCount(r) === 0) localStorage.removeItem(KEYS.heroes)
    else localStorage.setItem(KEYS.heroes, JSON.stringify(sanitizeRoster(r)))
    window.dispatchEvent(new Event(ROSTER_EVENT))
  } catch {
    // stockage indisponible : la saisie reste pour cette session
  }
}
