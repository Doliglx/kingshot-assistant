// Jeton personnel jeablist, saisi dans les réglages. Il reste sur cet appareil.
// La clé n'est PAS listée dans lib/storage-keys.ts : elle n'entre donc jamais dans une sauvegarde.

import { clearApiCache } from "./cache"

const TOKEN_KEY = "ks-assist-jeablist-token-v1"
const EVENT = "ks-jeablist-token-changed"

export function readToken(): string | null {
  try {
    const v = localStorage.getItem(TOKEN_KEY)
    return v && v.trim() !== "" ? v.trim() : null
  } catch {
    return null
  }
}

/** Enregistre (ou efface, avec null) le jeton. Les données en cache du compte précédent sont supprimées. */
export function saveToken(token: string | null): boolean {
  try {
    if (token && token.trim() !== "") localStorage.setItem(TOKEN_KEY, token.trim())
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    return false
  }
  clearApiCache()
  window.dispatchEvent(new Event(EVENT))
  return true
}

export function subscribeToken(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange)
  return () => window.removeEventListener(EVENT, onChange)
}
