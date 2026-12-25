"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import type { Lang } from "@/lib/messages"
import { APP_TEXT, LOCALE_TAG, type AppText } from "@/lib/locales"
import { UI, type UiText } from "@/lib/i18n"
import { KEYS } from "@/lib/storage-keys"
import { DEFAULT_HUE, parseSettings, type Settings } from "@/lib/settings-logic"
import { accentCss, edgeCss, hasOwnHue, hueFor, isLightStyle, oklchHex, resolveTheme, styleOf, type StyleId, type ThemeMode } from "@/lib/theme"
import { applyThemeAround, systemDarkNow, watchSystemTheme } from "@/lib/app-theme"

const STORAGE_KEY = KEYS.settings

export const ACCENT_PRESETS = [
  { id: "orange", hue: 35 },
  { id: "red", hue: 20 },
  { id: "gold", hue: 80 },
  { id: "green", hue: 150 },
  { id: "teal", hue: 190 },
  { id: "blue", hue: 250 },
  { id: "violet", hue: 295 },
  { id: "pink", hue: 343 },
] as const

/** The accent as "#rrggbb", for the native floating panels: they stay dark whatever the theme. */
export const accentHex = (hue: number): string => oklchHex(0.68, 0.2, hue)

interface SettingsContextValue extends Settings {
  /** Hue of the accent on screen: the one of the background shown, or the general one. */
  hue: number
  /** The hue to go back to on the background shown. */
  defaultHue: number
  /** App-wide texts in the current language. */
  t: AppText
  /** Rally Timer texts in the current language. */
  rallyText: UiText
  /** Locale tag for number and date formatting. */
  locale: string
  /** The background on screen: "system" already resolved. */
  shownStyle: StyleId
  /** The hue of the accent on any background. */
  hueOf: (style: StyleId) => number
  /** False until the saved settings have been read (avoids a flash of defaults). */
  ready: boolean
  setLang: (lang: Lang) => void
  /** Changes the accent of the background shown. */
  setHue: (hue: number) => void
  setTheme: (theme: ThemeMode) => void
  /** Picks a dark or a light background, and shows it unless the app follows the phone. */
  setStyle: (style: StyleId) => void
  setKingdom: (kingdom: number | null) => void
  /** Turns the glow of a module on or off. */
  toggleFavorite: (id: string) => void
  setFavorites: (ids: readonly string[]) => void
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

function applyStyle(id: StyleId, hue: number) {
  const el = document.documentElement
  const light = isLightStyle(id)
  el.classList.toggle("dark", !light)
  el.classList.toggle("light", light)
  // The original black and white have no block of their own in the stylesheet.
  if (id === "noir" || id === "blanc") delete el.dataset.style
  else el.dataset.style = id
  const root = el.style
  const style = styleOf(id, hue)
  const primary = accentCss(style.accent, hue)
  for (const name of ["--primary", "--ring", "--chart-1", "--sidebar-primary", "--sidebar-ring"]) {
    root.setProperty(name, primary)
  }
  // The secondary highlight keeps its original offset from the accent hue.
  const highlight = accentCss(style.highlight, (hue + 50) % 360)
  root.setProperty("--accent", highlight)
  root.setProperty("--chart-2", highlight)
  root.setProperty("--edge", edgeCss(style.accent, hue))
  root.setProperty("--tint", String(hue))
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => parseSettings(null))
  const [ready, setReady] = useState(false)
  const [systemDark, setSystemDark] = useState(true)
  const shownStyle: StyleId = resolveTheme(settings.theme, systemDark) === "dark" ? settings.darkStyle : settings.lightStyle
  const hue = hueFor(shownStyle, settings.hue, settings.hues)

  useEffect(() => {
    setSystemDark(systemDarkNow())
    try {
      setSettings(parseSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")))
    } catch {
      // Storage unavailable or corrupted: keep the defaults.
    }
    setReady(true)
  }, [])

  // The phone's own theme only matters while the app follows it.
  useEffect(() => (settings.theme === "system" ? watchSystemTheme(setSystemDark) : undefined), [settings.theme])

  useEffect(() => {
    if (!ready) return
    applyStyle(shownStyle, hue)
    applyThemeAround(shownStyle, hue)
  }, [hue, shownStyle, ready])

  useEffect(() => {
    if (!ready) return
    document.documentElement.lang = settings.lang
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // ignore
    }
  }, [settings, ready])

  const setLang = useCallback((lang: Lang) => setSettings((s) => ({ ...s, lang })), [])
  const setHue = useCallback(
    (hue: number) => setSettings((s) => (hasOwnHue(shownStyle) ? { ...s, hues: { ...s.hues, [shownStyle]: hue } } : { ...s, hue })),
    [shownStyle]
  )
  const setTheme = useCallback((theme: ThemeMode) => setSettings((s) => ({ ...s, theme })), [])
  const setStyle = useCallback(
    (style: StyleId) =>
      setSettings((s) => {
        const light = isLightStyle(style)
        return { ...s, ...(light ? { lightStyle: style } : { darkStyle: style }), theme: s.theme === "system" ? s.theme : light ? "light" : "dark" }
      }),
    []
  )
  const setKingdom = useCallback((kingdom: number | null) => setSettings((s) => ({ ...s, kingdom })), [])
  const setFavorites = useCallback((ids: readonly string[]) => setSettings((s) => ({ ...s, favorites: [...ids] })), [])
  const toggleFavorite = useCallback(
    (id: string) => setSettings((s) => ({ ...s, favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id] })),
    []
  )

  const value = useMemo<SettingsContextValue>(
    () => ({
      ...settings,
      hue,
      defaultHue: hueFor(shownStyle, DEFAULT_HUE, {}),
      hueOf: (style) => hueFor(style, settings.hue, settings.hues),
      t: APP_TEXT[settings.lang],
      rallyText: UI[settings.lang],
      locale: LOCALE_TAG[settings.lang],
      shownStyle,
      ready,
      setLang,
      setHue,
      setTheme,
      setStyle,
      setKingdom,
      setFavorites,
      toggleFavorite,
    }),
    [settings, hue, shownStyle, ready, setLang, setHue, setTheme, setStyle, setKingdom, setFavorites, toggleFavorite]
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error("useSettings must be used inside <SettingsProvider>")
  return ctx
}
