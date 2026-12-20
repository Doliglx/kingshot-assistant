// Module « Localiser » : logique pure (sans réseau ni React).

import type { CityPosition } from "./jeablist/model"

/** Un ID de gouverneur : 1 à 15 chiffres, espaces autour retirés. Null si l'ID n'est pas valide. */
export function cleanPlayerId(raw: string): string | null {
  const id = raw.trim()
  return /^\d{1,15}$/.test(id) ? id : null
}

/** La ville la plus récemment vue de ce joueur, ou null si aucune n'est enregistrée. */
export function findPosition(cities: readonly CityPosition[], playerId: string): CityPosition | null {
  let best: CityPosition | null = null
  for (const c of cities) {
    if (c.playerId !== playerId) continue
    if (best === null || (c.seenAt ?? Number.NEGATIVE_INFINITY) > (best.seenAt ?? Number.NEGATIVE_INFINITY)) best = c
  }
  return best
}
