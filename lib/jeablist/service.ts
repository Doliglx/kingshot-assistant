// Les données du royaume (accueil, calendrier) et la date du prochain transfert.
// Chaque lecture passe par le cache : voir cache.ts pour les règles d'appel.

import { apiGet, apiPost } from "./api"
import {
  parseAllianceCities,
  parseCalendar,
  parseMysticTop,
  parsePlayerProfile,
  parseSummary,
  parseTransfer,
  type CalendarData,
  type CityPosition,
  type KingdomSummary,
  type MysticRow,
  type PlayerProfile,
  type TransferGroup,
} from "./model"
import { loadResource, type Loaded } from "./cache"
import { applyTransfer, recordTransferFailure, shouldFetchTransfer, type TransferStore } from "../transfer-logic"

const HOUR = 60 * 60 * 1000

/** Durée de validité de chaque réponse (le classement Mystic Trial ne change qu'une fois par jour côté API). */
export const TTL = {
  summary: 6 * HOUR,
  mystic: 12 * HOUR,
  calendar: 6 * HOUR,
  /** Localiser : le profil et les villes de l'alliance ne bougent pas plus vite qu'une heure. */
  player: HOUR,
  cities: HOUR,
}

/** Délai minimum entre deux actualisations manuelles d'une même ressource. */
export const MANUAL_REFRESH_GAP_MS = 10 * 60 * 1000

export const summaryKey = (kid: number) => `summary:${kid}`
export const mysticKey = (kid: number) => `mystic:${kid}`
export const calendarKey = (kid: number) => `calendar:${kid}`

export const fetchSummary = (kid: number, token: string): Promise<KingdomSummary> =>
  apiGet(`/kingdoms/${kid}`, token).then(parseSummary)

/** Premium: le classement Mystic Trial (top 100) est réservé aux comptes Premium. */
export const fetchMystic = (kid: number, token: string): Promise<MysticRow[]> =>
  apiGet(`/kingdoms/${kid}/leaderboards/20`, token).then((raw) => parseMysticTop(raw, 10))

export const fetchCalendar = (kid: number, token: string): Promise<CalendarData> =>
  apiGet(`/kingdoms/${kid}/calendar`, token).then(parseCalendar)

/** Profil d'un joueur : le royaume et l'alliance servent ensuite à chercher sa ville. */
export const fetchPlayerProfile = (id: string, token: string): Promise<PlayerProfile> =>
  apiGet(`/players/${id}`, token).then(parsePlayerProfile)

/** Premium : les villes déjà vues de l'alliance (le site ne garde que ce qu'il a vu). */
export const fetchAllianceCities = (kid: number, aid: number, token: string): Promise<CityPosition[]> =>
  apiGet(`/kingdoms/${kid}/map?alliance_id=${aid}&kinds=city&limit=5000`, token).then(parseAllianceCities)

/** Premium : simule un rapport partagé dans le chat, avec sa requête éditable. */
export const simulateReport = (mailId: string, token: string): Promise<unknown> =>
  apiPost("/battle-sim/simulate", token, { report: mailId, runs: 100, include: ["request"] })

/** Premium : simule une requête complète (armées données en clair). */
export const fetchSimCatalog = (token: string): Promise<unknown> => apiGet("/battle-sim/catalog", token)
export const simulateBattle = (body: unknown, token: string): Promise<unknown> => apiPost("/battle-sim/simulate", token, body)

export const loadKingdomResource = <T>(key: string, ttl: number, fetcher: () => Promise<T>, force = false): Promise<Loaded<T>> =>
  loadResource(key, ttl, fetcher, force)

// ---- Date du prochain transfert ------------------------------------------------

const TRANSFER_KEY = "ks-assist-transfer-v1"

function isGroup(x: unknown): x is TransferGroup {
  if (!x || typeof x !== "object") return false
  const g = x as Partial<TransferGroup>
  return typeof g.min === "number" && typeof g.max === "number" && typeof g.label === "string" && typeof g.group === "number"
}

/** The transfer date as last kept on this device (no network call). */
export function readTransferStore(): TransferStore | null {
  try {
    const raw = localStorage.getItem(TRANSFER_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<TransferStore>
    if (typeof v.eventDate !== "string" || typeof v.attemptAt !== "number") return null
    return {
      eventDate: v.eventDate,
      event: typeof v.event === "number" ? v.event : null,
      certainty: v.certainty === "announced" || v.certainty === "predicted" ? v.certainty : null,
      groups: Array.isArray(v.groups) ? v.groups.filter(isGroup) : [],
      fetchedAt: typeof v.fetchedAt === "number" ? v.fetchedAt : null,
      attemptAt: v.attemptAt,
    }
  } catch {
    return null
  }
}

function writeTransferStore(s: TransferStore): void {
  try {
    localStorage.setItem(TRANSFER_KEY, JSON.stringify(s))
  } catch {
    // not kept: the next open asks again
  }
}

let transferJob: Promise<TransferStore | null> | null = null

/**
 * Makes sure the stored transfer date is current. Calls the API only when the
 * stored date has passed, and at most every 8 hours. Never throws.
 */
export function ensureTransfer(token: string): Promise<TransferStore | null> {
  const prev = readTransferStore()
  if (!shouldFetchTransfer(prev, Date.now())) return Promise.resolve(prev)
  if (transferJob) return transferJob
  transferJob = (async () => {
    try {
      const raw = await apiGet("/transfers/groups", token)
      const next = applyTransfer(prev, parseTransfer(raw), Date.now())
      writeTransferStore(next)
      return next
    } catch {
      const next = recordTransferFailure(prev, Date.now())
      writeTransferStore(next)
      return next
    } finally {
      transferJob = null
    }
  })()
  return transferJob
}
