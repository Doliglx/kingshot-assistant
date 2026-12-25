// Ce que l'application garde des Réglages : lecture de ce qui est enregistré, sans React.

import { isLang, type Lang } from "./messages"
import { MODULE_IDS } from "./module-order"
import { DEFAULT_THEME, isThemeMode, sanitizeStyles, type StyleChoice, type ThemeMode } from "./theme"

/** Default accent: pink. */
export const DEFAULT_HUE = 343

export interface Settings extends StyleChoice {
  lang: Lang
  /** Accent of the backgrounds that do not have their own (see lib/theme.ts). */
  hue: number
  /** Light, dark, or the one of the phone. */
  theme: ThemeMode
  /** The kingdom number (1 to 99999), or null when it is not set. */
  kingdom: number | null
  /** The modules whose tile gets the animated glow. */
  favorites: string[]
}

/** Turns what was saved (by any version of the app) into settings it can use. */
export function parseSettings(raw: unknown): Settings {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  // Until version 1.2.0-beta.8 (16) a single module could glow, saved as `favorite`.
  const glowing = Array.isArray(d.favorites) ? d.favorites : [d.favorite]
  return {
    // English is the default language until the user picks another one.
    lang: isLang(d.lang) ? d.lang : "en",
    hue: typeof d.hue === "number" && isFinite(d.hue) ? Math.min(360, Math.max(0, d.hue)) : DEFAULT_HUE,
    theme: isThemeMode(d.theme) ? d.theme : DEFAULT_THEME,
    ...sanitizeStyles(d),
    kingdom: Number.isInteger(d.kingdom) && (d.kingdom as number) >= 1 && (d.kingdom as number) <= 99999 ? (d.kingdom as number) : null,
    favorites: MODULE_IDS.filter((id) => glowing.includes(id)),
  }
}
