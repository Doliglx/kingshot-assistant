// Cache des réponses de l'API, dans le stockage local de l'appareil.
// Chaque réponse a une durée de validité (TTL). Le cache compte dans le quota
// quotidien : on ne rappelle jamais une réponse encore valide, et les appels
// simultanés pour la même ressource sont fusionnés.

import { ApiError, type ApiErrorKind } from "./api"

const PREFIX = "ks-assist-api-cache-v1:"
const DAY_MS = 24 * 60 * 60 * 1000

interface Entry<T> {
  value?: T
  at?: number
  /** After an error: no call again until this time (ms). */
  block?: { kind: ApiErrorKind; until: number }
}

export interface Loaded<T> {
  value: T | null
  /** When the value was fetched (ms), or null. */
  at: number | null
  /** Set when the last attempt failed: the value shown is the one kept from before, if any. */
  error: ApiErrorKind | null
}

function readEntry<T>(key: string): Entry<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (!raw) return null
    const e = JSON.parse(raw) as unknown
    return e && typeof e === "object" ? (e as Entry<T>) : null
  } catch {
    return null
  }
}

function writeEntry<T>(key: string, e: Entry<T>): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(e))
  } catch {
    // storage full or unavailable: the value is simply not kept
  }
}

/** The stored value, without any network call (null when nothing is stored). */
export function peekResource<T>(key: string): { value: T; at: number } | null {
  const e = readEntry<T>(key)
  if (!e || e.value === undefined || e.at === undefined) return null
  return { value: e.value, at: e.at }
}

/** Removes every cached answer (used when the account changes). */
export function clearApiCache(): void {
  try {
    const drop: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith(PREFIX)) drop.push(k)
    }
    drop.forEach((k) => localStorage.removeItem(k))
  } catch {
    // nothing to clear
  }
}

const inflight = new Map<string, Promise<unknown>>()

/**
 * The resource `key`: the stored value while it is valid, otherwise a new call.
 * `force` (a manual refresh) ignores the TTL and the premium/invalid-token blocks,
 * but not the rate-limit block.
 */
export function loadResource<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  force = false
): Promise<Loaded<T>> {
  const now = Date.now()
  const entry = readEntry<T>(key)
  const cached = peekResource<T>(key)

  if (cached && !force && now - cached.at < ttlMs) {
    return Promise.resolve({ value: cached.value, at: cached.at, error: null })
  }
  const block = entry?.block
  if (block && now < block.until && (!force || block.kind === "rate_limited" || block.kind === "busy")) {
    return Promise.resolve({ value: cached?.value ?? null, at: cached?.at ?? null, error: block.kind })
  }

  const running = inflight.get(key)
  if (running) return running as Promise<Loaded<T>>

  const job = (async (): Promise<Loaded<T>> => {
    try {
      const value = await fetcher()
      const at = Date.now()
      writeEntry<T>(key, { value, at })
      return { value, at, error: null }
    } catch (err) {
      const kind: ApiErrorKind = err instanceof ApiError ? err.kind : "network"
      const prev = readEntry<T>(key) ?? {}
      if (kind === "premium_required" || kind === "subscription" || kind === "invalid_token" || kind === "not_found") {
        writeEntry<T>(key, { ...prev, block: { kind, until: Date.now() + DAY_MS } })
      } else if (kind === "rate_limited" || kind === "busy") {
        const sec = err instanceof ApiError && err.retryAfterSec !== null ? err.retryAfterSec : 60
        writeEntry<T>(key, { ...prev, block: { kind, until: Date.now() + sec * 1000 } })
      }
      return { value: cached?.value ?? null, at: cached?.at ?? null, error: kind }
    } finally {
      inflight.delete(key)
    }
  })()
  inflight.set(key, job)
  return job
}
