// Rappels d'événements : logique pure (sans stockage ni notification).

import type { CalActivity } from "./jeablist/model"

export interface Reminder {
  /** Identifiant unique du rappel (dans l'application). */
  id: string
  activityId: number
  activityName: string | null
  /** Heure de début de l'événement quand le rappel a été créé ou recalé (secondes, UTC). */
  startTs: number
  /** 0 = au début ; 3600 = une heure avant. */
  offsetSec: number
  note: string
  /** Identifiant de notification Android (entier positif sur 32 bits). */
  notifId: number
}

/** Délais proposés (secondes avant le début) : au début, 5 min, 15 min, 1 h, 3 h, 1 jour, 3 jours. */
export const OFFSET_PRESETS = [0, 300, 900, 3600, 10800, 86400, 259200] as const

export type OffsetUnit = "min" | "h" | "d"
export const UNIT_SEC: Record<OffsetUnit, number> = { min: 60, h: 3600, d: 86400 }
export const MAX_OFFSET_SEC = 30 * 86400
export const NOTE_MAX = 120

/** Délai personnalisé en secondes, ou null si la valeur est invalide ou trop grande. */
export function customOffset(value: number, unit: OffsetUnit): number | null {
  if (!Number.isInteger(value) || value < 0) return null
  const sec = value * UNIT_SEC[unit]
  return sec <= MAX_OFFSET_SEC ? sec : null
}

/** Instant où la notification doit partir (ms). */
export const fireAtMs = (r: Pick<Reminder, "startTs" | "offsetSec">): number => (r.startTs - r.offsetSec) * 1000

export function newReminder(a: CalActivity, offsetSec: number, note: string, rand: () => number): Reminder {
  return {
    id: `${a.id}-${a.beginTs}-${offsetSec}-${Math.floor(rand() * 1e9)}`,
    activityId: a.id,
    activityName: a.name,
    startTs: a.beginTs,
    offsetSec,
    note: note.trim().slice(0, NOTE_MAX),
    notifId: 1 + Math.floor(rand() * 2_000_000_000),
  }
}

/**
 * Garde les rappels encore à venir. Quand le calendrier donne une autre heure de
 * début pour une activité, le rappel suit la nouvelle heure. Une activité absente
 * du calendrier garde son rappel jusqu'à l'heure prévue.
 */
export function reconcileReminders(list: Reminder[], acts: CalActivity[], nowMs: number): Reminder[] {
  const byId = new Map(acts.map((a) => [a.id, a]))
  const out: Reminder[] = []
  for (const r of list) {
    const a = byId.get(r.activityId)
    const next: Reminder =
      a && a.beginTs !== r.startTs ? { ...r, startTs: a.beginTs, activityName: a.name ?? r.activityName } : r
    if (fireAtMs(next) > nowMs) out.push(next)
  }
  return out
}

export interface SyncPlan {
  /** Notifications à annuler (identifiants Android). */
  cancel: number[]
  /** Rappels à programmer (nouveaux, ou dont l'heure a changé). */
  schedule: Reminder[]
}

/** Ce qu'il faut changer dans la programmation du système pour passer de `before` à `after`. */
export function syncPlan(before: Reminder[], after: Reminder[]): SyncPlan {
  const was = new Map(before.map((r) => [r.id, r]))
  const now = new Map(after.map((r) => [r.id, r]))
  const cancel: number[] = []
  for (const r of before) {
    const n = now.get(r.id)
    if (!n || fireAtMs(n) !== fireAtMs(r)) cancel.push(r.notifId)
  }
  const schedule = after.filter((r) => {
    const w = was.get(r.id)
    return !w || fireAtMs(w) !== fireAtMs(r)
  })
  return { cancel, schedule }
}
