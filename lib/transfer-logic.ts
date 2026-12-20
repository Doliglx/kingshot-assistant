// Date du prochain transfert : logique pure (sans réseau ni stockage).
//
// Règles :
// - la date reçue est gardée tant qu'elle n'est pas passée : aucun appel à l'API ;
// - une fois passée, l'API est interrogée au plus une fois toutes les 8 h ;
// - si l'API ne donne aucune date à venir (ou ne répond pas), la date est « inconnue ».
// Les dates sont des jours calendaires (AAAA-MM-JJ), comparés en UTC.

import type { ParsedTransfer, TransferGroup } from "./jeablist/model"

export const TRANSFER_RETRY_MS = 8 * 60 * 60 * 1000

/** "announced": publiée par le jeu. "predicted": estimée. null: on ne sait pas. */
export type Certainty = "announced" | "predicted" | null

export interface TransferStore {
  /** Prochain jour d'événement (UTC), ou "" quand aucun jour à venir n'est connu. */
  eventDate: string
  event: number | null
  certainty: Certainty
  groups: TransferGroup[]
  /** Dernière réponse reçue de l'API (ms). */
  fetchedAt: number | null
  /** Dernière tentative, réussie ou non (ms). */
  attemptAt: number
}

export const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

/** Faut-il interroger l'API maintenant ? */
export function shouldFetchTransfer(store: TransferStore | null, nowMs: number): boolean {
  if (!store) return true
  if (store.eventDate !== "" && store.eventDate >= utcDay(nowMs)) return false
  return nowMs - store.attemptAt >= TRANSFER_RETRY_MS
}

/** Le premier jour d'événement d'aujourd'hui ou plus tard, parmi l'événement courant et la liste. */
export function nextEvent(
  p: ParsedTransfer,
  nowMs: number
): { date: string; event: number | null; certainty: Certainty } | null {
  const today = utcDay(nowMs)
  const candidates: Array<{ date: string; event: number | null; certainty: Certainty }> = []
  if (p.eventDate) {
    candidates.push({
      date: p.eventDate,
      event: p.event,
      certainty: p.announced ? "announced" : p.predicted ? "predicted" : null,
    })
  }
  for (const e of p.events) candidates.push({ date: e.date, event: e.event, certainty: null })
  const future = candidates
    .filter((c) => c.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return future[0] ?? null
}

/** Nouvel état après une réponse réussie de l'API. */
export function applyTransfer(prev: TransferStore | null, p: ParsedTransfer, nowMs: number): TransferStore {
  const next = nextEvent(p, nowMs)
  return {
    eventDate: next?.date ?? "",
    event: next?.event ?? null,
    certainty: next?.certainty ?? null,
    groups: p.groups.length > 0 ? p.groups : (prev?.groups ?? []),
    fetchedAt: nowMs,
    attemptAt: nowMs,
  }
}

/** Nouvel état après un échec (réseau, jeton, quota) : on garde la date connue, sans réessayer tout de suite. */
export function recordTransferFailure(prev: TransferStore | null, nowMs: number): TransferStore {
  if (prev) return { ...prev, attemptAt: nowMs }
  return { eventDate: "", event: null, certainty: null, groups: [], fetchedAt: null, attemptAt: nowMs }
}

export type TransferView =
  | { known: false }
  | {
      known: true
      eventDate: string
      event: number | null
      certainty: Certainty
      /** The transfer group that contains the kingdom, when known. */
      group: TransferGroup | null
    }

/** Ce qu'on affiche : la date, ou « inconnue » si elle est passée ou absente. */
export function transferView(store: TransferStore | null, nowMs: number, kingdom: number | null): TransferView {
  if (!store || store.eventDate === "" || store.eventDate < utcDay(nowMs)) return { known: false }
  const group =
    kingdom === null ? null : (store.groups.find((g) => kingdom >= g.min && kingdom <= g.max) ?? null)
  return { known: true, eventDate: store.eventDate, event: store.event, certainty: store.certainty, group }
}
