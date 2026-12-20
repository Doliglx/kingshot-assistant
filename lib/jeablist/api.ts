// Client de l'API jeablist (v1). Le jeton est celui de l'utilisateur : il ne figure
// dans aucun fichier du projet et n'est jamais affiché ni journalisé.

import { Capacitor, CapacitorHttp } from "@capacitor/core"

export const API_BASE = "https://jeabslist.com/api/v1"

export type ApiErrorKind =
  | "network"
  | "invalid_token"
  | "premium_required"
  | "subscription"
  | "not_found"
  | "rate_limited"
  | "busy"
  | "http"

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number
  readonly retryAfterSec: number | null

  constructor(kind: ApiErrorKind, status: number, retryAfterSec: number | null = null) {
    super(kind)
    this.name = "ApiError"
    this.kind = kind
    this.status = status
    this.retryAfterSec = retryAfterSec
  }
}

/** Quota of the day, as the last answer reported it (headers exposed by the API). */
export interface Quota {
  remaining: number | null
  limit: number | null
  tier: string | null
  at: number
}

const QUOTA_KEY = "ks-assist-api-quota-v1"

export function readQuota(): Quota | null {
  try {
    const raw = localStorage.getItem(QUOTA_KEY)
    if (!raw) return null
    const q = JSON.parse(raw) as Partial<Quota>
    if (typeof q.at !== "number") return null
    return {
      remaining: typeof q.remaining === "number" ? q.remaining : null,
      limit: typeof q.limit === "number" ? q.limit : null,
      tier: typeof q.tier === "string" ? q.tier : null,
      at: q.at,
    }
  } catch {
    return null
  }
}

type Headers = Record<string, string>

function lowerHeaders(h: unknown): Headers {
  const out: Headers = {}
  if (typeof Headers !== "undefined" && h instanceof Headers) {
    h.forEach((value, key) => {
      out[key.toLowerCase()] = value
    })
  } else if (h && typeof h === "object") {
    for (const [key, value] of Object.entries(h as Record<string, unknown>)) {
      if (typeof value === "string") out[key.toLowerCase()] = value
    }
  }
  return out
}

function saveQuota(h: Headers): void {
  const remaining = Number.parseInt(h["x-ratelimit-remaining-day"] ?? "", 10)
  const limit = Number.parseInt(h["x-ratelimit-limit-day"] ?? "", 10)
  const tier = h["x-jeabs-plus-tier"] ?? null
  if (!Number.isFinite(remaining) && !Number.isFinite(limit) && tier === null) return
  try {
    const q: Quota = {
      remaining: Number.isFinite(remaining) ? remaining : null,
      limit: Number.isFinite(limit) ? limit : null,
      tier,
      at: Date.now(),
    }
    localStorage.setItem(QUOTA_KEY, JSON.stringify(q))
  } catch {
    // storage unavailable: the quota is simply not shown
  }
}

function errorCode(body: unknown): string {
  if (body && typeof body === "object" && "error" in body) return String((body as { error: unknown }).error)
  return ""
}

function toApiError(status: number, h: Headers, body: unknown): ApiError {
  const retry = Number.parseInt(h["retry-after"] ?? "", 10)
  const retryAfter = Number.isFinite(retry) && retry >= 0 ? retry : null
  if (status === 401) return new ApiError("invalid_token", status)
  if (status === 402) {
    return new ApiError(errorCode(body) === "premium_required" ? "premium_required" : "subscription", status)
  }
  if (status === 404) return new ApiError("not_found", status)
  if (status === 429) return new ApiError("rate_limited", status, retryAfter ?? 60)
  if (status === 503) return new ApiError("busy", status, retryAfter ?? 30)
  return new ApiError("http", status)
}

/**
 * GET on the API. On the phone the request goes through the native HTTP layer (no
 * browser CORS rules); in a browser it uses fetch. Throws ApiError.
 */
export function apiGet(path: string, token: string): Promise<unknown> {
  return apiCall("GET", path, token)
}

/** POST with a JSON body (Battle Simulator). Same rules and errors as apiGet. */
export function apiPost(path: string, token: string, body: unknown): Promise<unknown> {
  return apiCall("POST", path, token, body)
}

async function apiCall(method: "GET" | "POST", path: string, token: string, payload?: unknown): Promise<unknown> {
  const url = `${API_BASE}${path}`
  const headers: Record<string, string> = { Accept: "application/json", Authorization: `Bearer ${token}` }
  if (method === "POST") headers["Content-Type"] = "application/json"
  let status: number
  let body: unknown
  let rh: Headers
  try {
    if (Capacitor.isNativePlatform()) {
      const r =
        method === "POST"
          ? await CapacitorHttp.post({ url, headers, data: payload, responseType: "json" })
          : await CapacitorHttp.get({ url, headers, responseType: "json" })
      status = r.status
      body = r.data
      rh = lowerHeaders(r.headers)
    } else {
      const r = await fetch(url, {
        method,
        headers,
        body: method === "POST" ? JSON.stringify(payload) : undefined,
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      })
      status = r.status
      rh = lowerHeaders(r.headers)
      body = status === 204 ? null : await r.json().catch(() => null)
    }
  } catch {
    throw new ApiError("network", 0)
  }
  saveQuota(rh)
  if (status >= 200 && status < 300) return body
  throw toApiError(status, rh, body)
}
