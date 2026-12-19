// Notifications locales (Android) pour les rappels d'événements. Sur le web, rien n'est
// programmé : l'écran l'indique. Le système reçoit l'heure exacte ; l'autorisation
// d'alarmes exactes peut être demandée par Android (comportement par défaut du plugin).

import { Capacitor } from "@capacitor/core"
import { LocalNotifications } from "@capacitor/local-notifications"
import { fireAtMs, type Reminder } from "./reminder-logic"

export const CHANNEL_ID = "ks-events"

export const canNotify = (): boolean => Capacitor.isNativePlatform()

/** True when the system allows this app to notify (false on the web). */
export async function notificationsGranted(): Promise<boolean> {
  if (!canNotify()) return false
  return (await LocalNotifications.checkPermissions()).display === "granted"
}

/** Asks for the permission to notify when it is not granted yet. True when granted. */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (!canNotify()) return false
  const current = await LocalNotifications.checkPermissions()
  if (current.display === "granted") return true
  const asked = await LocalNotifications.requestPermissions()
  return asked.display === "granted"
}

export interface NotifyTexts {
  channelName: string
  channelDescription: string
  title: (r: Reminder) => string
  body: (r: Reminder) => string
}

let channelReady: Promise<void> | null = null

function ensureChannel(t: NotifyTexts): Promise<void> {
  if (!channelReady) {
    channelReady = LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: t.channelName,
      description: t.channelDescription,
      importance: 4,
      visibility: 1,
      vibration: true,
    })
      .then(() => undefined)
      .catch(() => undefined)
  }
  return channelReady
}

/** Programs the reminders that are still to come. */
export async function scheduleReminders(list: Reminder[], t: NotifyTexts, nowMs = Date.now()): Promise<void> {
  if (!canNotify()) return
  const future = list.filter((r) => fireAtMs(r) > nowMs + 1000)
  if (future.length === 0) return
  await ensureChannel(t)
  await LocalNotifications.schedule({
    notifications: future.map((r) => ({
      id: r.notifId,
      title: t.title(r),
      body: t.body(r),
      channelId: CHANNEL_ID,
      schedule: { at: new Date(fireAtMs(r)), allowWhileIdle: true },
    })),
  })
}

/** Cancels scheduled notifications by their Android ids. */
export async function cancelReminders(ids: number[]): Promise<void> {
  if (!canNotify() || ids.length === 0) return
  await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) })
}
