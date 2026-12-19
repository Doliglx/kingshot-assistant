// Rappels enregistrés sur l'appareil. Clé hors sauvegarde : les notifications
// programmées sont propres à l'appareil.

import type { Reminder } from "./reminder-logic"

const KEY = "ks-assist-reminders-v1"

const isReminder = (x: unknown): x is Reminder => {
  if (!x || typeof x !== "object") return false
  const r = x as Partial<Reminder>
  return (
    typeof r.id === "string" &&
    typeof r.activityId === "number" &&
    (r.activityName === null || typeof r.activityName === "string") &&
    typeof r.startTs === "number" &&
    typeof r.offsetSec === "number" &&
    typeof r.note === "string" &&
    typeof r.notifId === "number"
  )
}

export function loadReminders(): Reminder[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(list) ? list.filter(isReminder) : []
  } catch {
    return []
  }
}

export function saveReminders(list: Reminder[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // not kept: the reminders already scheduled on the phone still fire
  }
}
