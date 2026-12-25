// Thème de l'application : clair, sombre, ou celui du téléphone. Logique pure, sans React.

import { KEYS } from "./storage-keys"

export const THEME_MODES = ["light", "dark", "system"] as const
export type ThemeMode = (typeof THEME_MODES)[number]
export type Theme = "light" | "dark"

/** L'application a toujours été sombre : elle le reste tant que l'utilisateur ne choisit pas autre chose. */
export const DEFAULT_THEME: ThemeMode = "dark"

export const isThemeMode = (x: unknown): x is ThemeMode => typeof x === "string" && (THEME_MODES as readonly string[]).includes(x)

export const resolveTheme = (mode: ThemeMode, systemDark: boolean): Theme => (mode === "system" ? (systemDark ? "dark" : "light") : mode)

/** Fond de l'écran, repris derrière les barres système. Les mêmes valeurs que `--background` dans app/globals.css. */
export const THEME_BACKGROUND: Record<Theme, string> = { dark: "#000000", light: "#f6f4f3" }

/** Luminosité et saturation (OKLCH) de la couleur d'accent : plus foncée sur fond clair, pour rester lisible. */
export const ACCENT: Record<Theme, { l: number; c: number }> = { dark: { l: 0.68, c: 0.2 }, light: { l: 0.49, c: 0.19 } }
/** Seconde couleur, décalée de 50° par rapport à l'accent. */
export const HIGHLIGHT: Record<Theme, { l: number; c: number }> = { dark: { l: 0.85, c: 0.15 }, light: { l: 0.49, c: 0.15 } }

/**
 * Lancé dans la page avant le premier affichage : sans cela, un écran noir passerait
 * avant le thème clair. Le thème sombre est celui du HTML, il n'y a rien à faire pour lui.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var m=(JSON.parse(localStorage.getItem(${JSON.stringify(KEYS.settings)}))||{}).theme;if(m==="light"||(m==="system"&&matchMedia("(prefers-color-scheme: light)").matches)){var c=document.documentElement.classList;c.remove("dark");c.add("light")}}catch(e){}})()`
