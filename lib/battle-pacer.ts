// Rythme des appels au simulateur : 60 / min jusqu'à 100 combats, 12 / min au-delà (limites de l'API).
// Les longs appels ont leur propre file : en réserver plusieurs d'avance ne bloque pas les courts.

/** Écart entre deux appels courts, avec une petite marge. */
export const GAP_MS = 1020
/** Le même écart quand des appels longs sont en cours : les deux files ensemble restent sous 60 / min. */
export const SHARED_GAP_MS = 1290
export const DEEP_GAP_MS = 5100

export interface Pacer {
  next: number
  nextDeep: number
}

/** Réserve le prochain créneau et donne l'heure de départ (ms). */
export function reserve(p: Pacer, deep: boolean, now: number): number {
  const at = Math.max(now, p.next, deep ? p.nextDeep : 0)
  if (deep) {
    p.nextDeep = at + DEEP_GAP_MS
    // Un départ immédiat occupe aussi la file courte ; un départ plus tard la laisse libre.
    p.next = at - now < GAP_MS ? at + GAP_MS : Math.max(p.next, now)
  } else {
    p.next = at + (p.nextDeep > at + GAP_MS ? SHARED_GAP_MS : GAP_MS)
  }
  return at
}

/** Après un arrêt : les créneaux réservés par des appels jamais envoyés sont rendus. */
export function release(p: Pacer, now: number): void {
  p.next = Math.min(p.next, now + GAP_MS)
  p.nextDeep = Math.min(p.nextDeep, now + DEEP_GAP_MS)
}
