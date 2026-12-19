// Calendrier : regroupement par semaine et par jour (logique pure).
// Les semaines commencent le lundi, en heure locale de l'appareil.

import type { CalActivity } from "./jeablist/model"

/** Minuit local du jour de `ms`. */
export function startOfDay(ms: number): number {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Minuit local, `n` jours après le jour de `dayStartMs` (arithmétique calendaire, sûre pour l'heure d'été). */
export function addDays(dayStartMs: number, n: number): number {
  const d = new Date(dayStartMs)
  d.setDate(d.getDate() + n)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Lundi minuit local de la semaine qui contient `ms`. */
export function startOfWeek(ms: number): number {
  const monday = (new Date(ms).getDay() + 6) % 7
  return addDays(startOfDay(ms), -monday)
}

export const isOngoing = (a: CalActivity, nowMs: number): boolean =>
  a.beginTs * 1000 <= nowMs && nowMs < a.endTs * 1000

export const hasEnded = (a: CalActivity, nowMs: number): boolean => a.endTs * 1000 <= nowMs

export interface DayBucket {
  /** Minuit local du jour. */
  start: number
  activities: CalActivity[]
}

export interface WeekBucket {
  start: number
  /** Sept jours, du lundi au dimanche. */
  days: DayBucket[]
}

/**
 * `count` semaines à partir de la semaine en cours. Une activité est rangée au jour
 * où elle commence. Une activité commencée avant aujourd'hui et encore en cours est
 * rangée à aujourd'hui.
 */
export function buildWeeks(acts: CalActivity[], nowMs: number, count: number): WeekBucket[] {
  const first = startOfWeek(nowMs)
  const byDay = new Map<number, DayBucket>()
  const weeks: WeekBucket[] = []
  for (let w = 0; w < count; w++) {
    const days: DayBucket[] = []
    for (let d = 0; d < 7; d++) {
      const bucket: DayBucket = { start: addDays(first, w * 7 + d), activities: [] }
      days.push(bucket)
      byDay.set(bucket.start, bucket)
    }
    weeks.push({ start: days[0].start, days })
  }
  const today = startOfDay(nowMs)
  for (const a of [...acts].sort((x, y) => x.beginTs - y.beginTs)) {
    const begin = a.beginTs * 1000
    const key = begin < today && isOngoing(a, nowMs) ? today : startOfDay(begin)
    byDay.get(key)?.activities.push(a)
  }
  return weeks
}

/** Les activités pas encore terminées, par heure de début. */
export function upcoming(acts: CalActivity[], nowMs: number, limit: number): CalActivity[] {
  return acts
    .filter((a) => !hasEnded(a, nowMs))
    .sort((a, b) => a.beginTs - b.beginTs)
    .slice(0, limit)
}
