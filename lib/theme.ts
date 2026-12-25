// Thèmes de l'application : clair, sombre ou celui du téléphone, et le fond choisi pour chacun. Logique pure, sans React.

import { KEYS } from "./storage-keys"

export const THEME_MODES = ["light", "dark", "system"] as const
export type ThemeMode = (typeof THEME_MODES)[number]
export type Theme = "light" | "dark"

/** L'application a toujours été sombre : elle le reste tant que l'utilisateur ne choisit pas autre chose. */
export const DEFAULT_THEME: ThemeMode = "dark"

export const isThemeMode = (x: unknown): x is ThemeMode => typeof x === "string" && (THEME_MODES as readonly string[]).includes(x)

export const resolveTheme = (mode: ThemeMode, systemDark: boolean): Theme => (mode === "system" ? (systemDark ? "dark" : "light") : mode)

// ---------------------------------------------------------------------
// Les fonds

/** Les premiers de chaque liste, noir et blanc, sont ceux d'origine : ils n'ont pas de bloc à eux dans globals.css. */
export const DARK_STYLES = ["noir", "ardoise", "nuit", "crepuscule", "braise", "teinte"] as const
export const LIGHT_STYLES = ["blanc", "parchemin", "brume"] as const
export type DarkStyle = (typeof DARK_STYLES)[number]
export type LightStyle = (typeof LIGHT_STYLES)[number]
export type StyleId = DarkStyle | LightStyle

interface Lightness {
  l: number
  c: number
}

interface Style {
  /** Fond de l'écran, repris derrière les barres système. Pour un dégradé, la couleur du haut. */
  background: string
  /** Couleur du bas, pour un dégradé. */
  bottom?: string
  card: string
  /** Luminosité et saturation (OKLCH) de l'accent : lisible sur ce fond, quelle que soit la teinte. */
  accent: Lightness
  /** Seconde couleur, décalée de 50° par rapport à l'accent. */
  highlight: Lightness
  /** Teinte d'accent propre à ce fond. Sans elle, c'est la teinte générale de l'application. */
  hue?: number
}

/** "teinte" se calcule : voir `styleOf`. Les couleurs sont les mêmes que dans app/globals.css. */
const STYLES: Record<Exclude<StyleId, "teinte">, Style> = {
  noir: { background: "#000000", card: "#000000", accent: { l: 0.68, c: 0.2 }, highlight: { l: 0.85, c: 0.15 } },
  ardoise: { background: "#1f2733", card: "#2a3442", accent: { l: 0.77, c: 0.16 }, highlight: { l: 0.86, c: 0.11 } },
  nuit: { background: "#101b38", card: "#1a2850", accent: { l: 0.81, c: 0.145 }, highlight: { l: 0.87, c: 0.1 }, hue: 84 },
  crepuscule: { background: "#3b1f5e", bottom: "#14224a", card: "rgb(255 255 255 / 0.075)", accent: { l: 0.815, c: 0.13 }, highlight: { l: 0.87, c: 0.11 }, hue: 15 },
  braise: { background: "#2d1a16", card: "#3e261f", accent: { l: 0.755, c: 0.16 }, highlight: { l: 0.86, c: 0.12 }, hue: 52 },
  blanc: { background: "#f6f4f3", card: "#ffffff", accent: { l: 0.49, c: 0.19 }, highlight: { l: 0.49, c: 0.15 } },
  parchemin: { background: "#e6d6b5", card: "#f4e9d1", accent: { l: 0.43, c: 0.155 }, highlight: { l: 0.43, c: 0.1 }, hue: 30 },
  brume: { background: "#c6d1de", card: "#dde5ee", accent: { l: 0.42, c: 0.15 }, highlight: { l: 0.42, c: 0.12 }, hue: 262 },
}

/** Fond « teinté » : ces luminosités, à la teinte de l'accent. */
export const TINT = { background: { l: 0.225, c: 0.042 }, card: { l: 0.285, c: 0.05 } }

export const styleOf = (id: StyleId, hue: number): Style =>
  id === "teinte"
    ? {
        background: oklchHex(TINT.background.l, TINT.background.c, hue),
        card: oklchHex(TINT.card.l, TINT.card.c, hue),
        accent: { l: 0.77, c: 0.15 },
        highlight: { l: 0.86, c: 0.1 },
      }
    : STYLES[id]

export const isLightStyle = (id: StyleId): id is LightStyle => (LIGHT_STYLES as readonly string[]).includes(id)

/** Un réglage par fond : le sombre, le clair, et les teintes changées sur les fonds qui ont la leur. */
export interface StyleChoice {
  darkStyle: DarkStyle
  lightStyle: LightStyle
  hues: Partial<Record<StyleId, number>>
}

const isHue = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 360

/** Ce qui est enregistré, sans ce que l'application ne connaît pas. */
export function sanitizeStyles(raw: { darkStyle?: unknown; lightStyle?: unknown; hues?: unknown }): StyleChoice {
  const saved = (raw.hues && typeof raw.hues === "object" ? raw.hues : {}) as Record<string, unknown>
  const hues: StyleChoice["hues"] = {}
  for (const id of [...DARK_STYLES, ...LIGHT_STYLES]) if (hasOwnHue(id) && Object.hasOwn(saved, id) && isHue(saved[id])) hues[id] = saved[id]
  return {
    darkStyle: DARK_STYLES.find((id) => id === raw.darkStyle) ?? DARK_STYLES[0],
    lightStyle: LIGHT_STYLES.find((id) => id === raw.lightStyle) ?? LIGHT_STYLES[0],
    hues,
  }
}

/** Vrai si ce fond a sa propre teinte d'accent, réglée à part des autres. */
export const hasOwnHue = (id: StyleId): boolean => id !== "teinte" && STYLES[id].hue !== undefined

/** La teinte d'accent à montrer sur un fond. `general` : celle des fonds qui n'ont pas la leur. */
export const hueFor = (id: StyleId, general: number, hues: StyleChoice["hues"]): number =>
  id !== "teinte" && STYLES[id].hue !== undefined ? (hues[id] ?? STYLES[id].hue) : general

// ---------------------------------------------------------------------
// Couleurs

/** Une couleur de l'accent, ramenée à ce qu'un écran sait afficher : au-delà, un trait droit peut sortir d'une tout autre couleur. */
export const accentCss = ({ l, c }: Lightness, hue: number) => oklchHex(l, c, hue)
/** La même, éclaircie de 15 % : le contour des tuiles et des cartes au halo animé. */
export const edgeCss = ({ l, c }: Lightness, hue: number) => oklchHex(l * 0.85 + 0.15, c * 0.85, hue)

/** Une couleur OKLCH en "#rrggbb", pour ce qui ne la comprend pas : vues Android, barres système. */
export function oklchHex(l: number, c: number, hue: number): string {
  const h = (hue * Math.PI) / 180
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)
  // OKLCH → OKLab → linear sRGB → gamma-encoded sRGB.
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const linear = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ]
  return (
    "#" +
    linear
      .map((v) => {
        const x = Math.min(1, Math.max(0, v))
        const srgb = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
        return Math.round(srgb * 255)
          .toString(16)
          .padStart(2, "0")
      })
      .join("")
  )
}

/**
 * Lancé dans la page avant le premier affichage : sans cela, un écran noir passerait
 * avant le fond choisi. Le noir est celui du HTML, il n'y a rien à faire pour lui.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(KEYS.settings)}))||{},e=document.documentElement,l=s.theme==="light"||(s.theme==="system"&&matchMedia("(prefers-color-scheme: light)").matches),y=l?s.lightStyle:s.darkStyle;if(l){e.classList.remove("dark");e.classList.add("light")}if((l?${JSON.stringify(LIGHT_STYLES.slice(1))}:${JSON.stringify(DARK_STYLES.slice(1))}).indexOf(y)>=0)e.dataset.style=y;if(typeof s.hue==="number")e.style.setProperty("--tint",s.hue)}catch(e){}})()`
