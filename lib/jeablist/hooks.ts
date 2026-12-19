"use client"

// Hooks React pour les données jeablist. Rien n'est lu ni appelé pendant le rendu
// côté serveur : les lectures du stockage se font dans des effets.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { loadResource, peekResource, type Loaded } from "./cache"
import { readToken, subscribeToken } from "./token"
import { ensureTransfer, readTransferStore } from "./service"
import type { TransferStore } from "../transfer-logic"

/** The API token: undefined until the browser storage has been read. */
export function useToken(): string | null | undefined {
  return useSyncExternalStore(subscribeToken, readToken, () => undefined)
}

export interface ResourceState<T> extends Loaded<T> {
  loading: boolean
  /** Manual refresh: ignores the TTL (the caller enforces MANUAL_REFRESH_GAP_MS). */
  refresh: () => void
}

/**
 * A cached API resource. Shows the stored value at once, then loads it when it is
 * out of date. `version` (the token) restarts the load when it changes.
 */
export function useCachedResource<T>(
  key: string | null,
  ttlMs: number,
  load: (() => Promise<T>) | null,
  version: string | null | undefined
): ResourceState<T> {
  const [state, setState] = useState<Loaded<T> & { loading: boolean }>({
    value: null,
    at: null,
    error: null,
    loading: false,
  })
  const loadRef = useRef(load)
  loadRef.current = load
  const seq = useRef(0)

  const run = useCallback(
    (force: boolean) => {
      const fetcher = loadRef.current
      if (!key || !fetcher) return
      const mine = ++seq.current
      setState((s) => ({ ...s, loading: true }))
      void loadResource(key, ttlMs, fetcher, force).then((r) => {
        if (mine === seq.current) setState({ ...r, loading: false })
      })
    },
    [key, ttlMs]
  )

  useEffect(() => {
    if (!key || !load || version === undefined) {
      setState({ value: null, at: null, error: null, loading: false })
      return
    }
    if (version === null) {
      setState({ value: null, at: null, error: null, loading: false })
      return
    }
    const kept = peekResource<T>(key)
    setState({ value: kept?.value ?? null, at: kept?.at ?? null, error: null, loading: false })
    run(false)
    // `load` is read through loadRef; the effect restarts for a new key or token only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, run])

  return { ...state, refresh: () => run(true) }
}

/** The transfer date kept on this device, refreshed from the API only when needed. */
export function useTransferStore(token: string | null | undefined): TransferStore | null | undefined {
  const [store, setStore] = useState<TransferStore | null | undefined>(undefined)
  useEffect(() => {
    if (token === undefined) return
    if (token === null) {
      setStore(null)
      return
    }
    // A date kept on the device is shown at once; without one, the screen waits for the answer.
    const kept = readTransferStore()
    if (kept) setStore(kept)
    let live = true
    void ensureTransfer(token).then((s) => {
      if (live) setStore(s)
    })
    return () => {
      live = false
    }
  }, [token])
  return store
}

/** The current time (ms), refreshed every `stepMs`. 0 until the first render in the browser. */
export function useNow(stepMs = 30_000): number {
  const [now, setNow] = useState(0)
  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), stepMs)
    return () => clearInterval(id)
  }, [stepMs])
  return now
}
