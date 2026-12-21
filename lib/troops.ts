// Icônes des troupes (pack d'images « troops » de jeablist, 2026-12-02) : public/troops/{type}-{tier}.webp.
// Dans le pack, 1xx00 = infanterie, 2xx00 = cavalerie, 3xx00 = archers, xx = tier (01 à 11).

import type { TroopType } from "./battle-logic"

export const MIN_TIER = 1
export const MAX_TIER = 11

/** Chemin de l'icône d'un type de troupe à un tier (borné à 1–11). */
export function troopImage(type: TroopType, tier: number): string {
  const t = Math.min(MAX_TIER, Math.max(MIN_TIER, Math.round(Number.isFinite(tier) ? tier : MAX_TIER)))
  return `/troops/${type}-${t}.webp`
}
