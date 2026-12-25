import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  DARK_STYLES,
  LIGHT_STYLES,
  THEME_BOOT_SCRIPT,
  TINT,
  hasOwnHue,
  hueFor,
  isLightStyle,
  isThemeMode,
  oklchHex,
  resolveTheme,
  sanitizeStyles,
  styleOf,
  type StyleId,
} from "../lib/theme"
import { DEFAULT_HUE, parseSettings } from "../lib/settings-logic"
import { MODULE_IDS } from "../lib/module-order"
import { KEYS } from "../lib/storage-keys"

const ALL: StyleId[] = [...DARK_STYLES, ...LIGHT_STYLES]
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8")
const blockOf = (selector: string) => {
  const start = css.indexOf(`\n${selector} {`)
  return start < 0 ? "" : css.slice(start, css.indexOf("\n}", start))
}
const varIn = (selector: string, name: string) => blockOf(selector).match(new RegExp(`\\s--${name}:\\s*([^;]+);`))?.[1]
/** A colour variable as a page with this background sees it: its own block first, then the theme it starts from. */
const cssVar = (id: StyleId, name: string) =>
  varIn(`[data-style="${id}"]`, name) ??
  (id !== "noir" && id !== "blanc" ? varIn(isLightStyle(id) ? ".light[data-style]" : ".dark[data-style]", name) : undefined) ??
  (isLightStyle(id) ? varIn(".light", name) : undefined) ??
  varIn(":root", name)

type Rgb = [number, number, number]
/** sRGB (0 to 1) of "#rrggbb", "rgb(r g b / a)" or "oklch(l c h)", painted over `under`. */
function paint(color: string, hue: number, under: Rgb = [0, 0, 0]): Rgb {
  const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb
  if (color.startsWith("#")) return hex(color)
  const n = color.replace("var(--tint)", String(hue)).match(/[\d.]+/g)!.map(Number)
  if (color.startsWith("oklch")) return hex(oklchHex(n[0], n[1], n[2]))
  return under.map((u, i) => (n[i] / 255) * (n[3] ?? 1) + u * (1 - (n[3] ?? 1))) as Rgb
}
const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (x: Rgb, y: Rgb) => {
  const [a, b] = [luminance(x), luminance(y)]
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
/** What a text can be written on: the page (both ends of a gradient) and a card over it. */
const surfaces = (id: StyleId, hue: number): Rgb[] => {
  const { background, bottom = background, card } = styleOf(id, hue)
  return [background, bottom].flatMap((c) => [paint(c, hue), paint(card, hue, paint(c, hue))])
}
const readable = (id: StyleId, what: string, color: string, hue: number, min = 4.5) => {
  for (const s of surfaces(id, hue)) {
    const k = contrast(paint(color, hue, s), s)
    assert.ok(k >= min, `${id}: ${what} ${k.toFixed(2)} (hue ${hue})`)
  }
}

/** Runs the script of the page head with a fake browser; returns the class and the background of <html>. */
function boot(saved: string | null, systemLight: boolean): string[] {
  const classes = new Set(["dark"])
  const dataset: { style?: string } = {}
  const env = {
    localStorage: { getItem: (k: string) => (k === KEYS.settings ? saved : null) },
    matchMedia: () => ({ matches: systemLight }),
    document: { documentElement: { classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) }, dataset, style: { setProperty() {} } } },
  }
  new Function(...Object.keys(env), THEME_BOOT_SCRIPT)(...Object.values(env))
  return [...classes, ...(dataset.style ? [dataset.style] : [])]
}

describe("theme", () => {
  it("follows the phone only when asked to", () => {
    assert.equal(resolveTheme("system", true), "dark")
    assert.equal(resolveTheme("system", false), "light")
    assert.equal(resolveTheme("light", true), "light")
    assert.equal(resolveTheme("dark", false), "dark")
  })
  it("knows its three modes", () => {
    for (const m of ["light", "dark", "system"]) assert.ok(isThemeMode(m))
    for (const m of ["auto", "", null, undefined, 1]) assert.ok(!isThemeMode(m))
  })
  it("sets the right theme before the first paint", () => {
    const saved = (o: object = {}) => JSON.stringify({ lang: "fr", hue: 343, ...o })
    assert.deepEqual(boot(null, true), ["dark"])
    assert.deepEqual(boot(saved(), true), ["dark"])
    assert.deepEqual(boot("not json", true), ["dark"])
    assert.deepEqual(boot(saved({ theme: "dark" }), true), ["dark"])
    assert.deepEqual(boot(saved({ theme: "light" }), false), ["light"])
    const both = { darkStyle: "nuit", lightStyle: "brume" }
    assert.deepEqual(boot(saved({ theme: "system", ...both }), true), ["light", "brume"])
    assert.deepEqual(boot(saved({ theme: "system", ...both }), false), ["dark", "nuit"])
    assert.deepEqual(boot(saved({ theme: "dark", ...both }), true), ["dark", "nuit"])
    // The original black and white have no block of their own; an unknown or misplaced one is ignored.
    assert.deepEqual(boot(saved({ theme: "dark", darkStyle: "noir" }), true), ["dark"])
    assert.deepEqual(boot(saved({ theme: "dark", darkStyle: "brume" }), true), ["dark"])
    assert.deepEqual(boot(saved({ theme: "light", lightStyle: "x" }), true), ["light"])
  })
  it("defines in the light theme every colour that differs from the dark one", () => {
    const names = (block: string) => [...blockOf(block).matchAll(/\n\s+--([\w-]+):/g)].map((m) => m[1])
    const light = new Set(names(".light"))
    // Used on both backgrounds as they are, or taken from another one.
    const shared = ["chart-3", "chart-4", "chart-5", "radius", "bar", "tile", "page"]
    assert.deepEqual(names(":root").filter((n) => !light.has(n) && !shared.includes(n)), [])
  })
  it("defines the same colours in every added background", () => {
    const names = (id: StyleId) => [...blockOf(`[data-style="${id}"]`).matchAll(/\n\s+--([\w-]+):/g)].map((m) => m[1]).filter((n) => !["bar", "tile", "page"].includes(n))
    for (const id of ALL) if (id !== "noir" && id !== "blanc") assert.deepEqual(names(id), names("ardoise"), id)
    assert.ok(names("ardoise").length > 15)
  })
  it("uses the same colours in the app as in the stylesheet", () => {
    for (const id of ALL) {
      const { background, bottom, card } = styleOf(id, 200)
      assert.deepEqual(paint(cssVar(id, "card")!, 200), paint(card, 200), id)
      if (bottom) assert.match(cssVar(id, "page")!, new RegExp(`180deg, ${background} .*${bottom} 100%`))
      else assert.deepEqual(paint(cssVar(id, "background")!, 200), paint(background, 200), id)
    }
    assert.equal(cssVar("teinte", "background"), `oklch(${TINT.background.l} ${TINT.background.c} var(--tint))`)
  })
  it("keeps every accent hue readable on every background (contrast of 4.5 or more)", () => {
    for (const id of ALL) {
      const { accent, highlight } = styleOf(id, 0)
      const onAccent = cssVar(id, "primary-foreground")!
      for (let hue = 0; hue < 360; hue += 2) {
        readable(id, "accent", `oklch(${accent.l} ${accent.c} ${hue})`, hue)
        // The highlight sits 50° further; on "teinte" the background turns with the accent.
        readable(id, "highlight", `oklch(${highlight.l} ${highlight.c} ${(hue + 50) % 360})`, hue)
        // The original black keeps its white text on the accent, as it always was.
        if (id !== "noir") {
          const k = contrast(paint(onAccent, hue), paint(`oklch(${accent.l} ${accent.c} ${hue})`, hue))
          assert.ok(k >= 4.5, `${id}: text on the accent ${k.toFixed(2)} (hue ${hue})`)
        }
      }
    }
  })
  it("keeps the texts and the small coloured ones readable on every added background", () => {
    const shades = [...blockOf(".dark[data-style]").matchAll(/--(color-[\w-]+):/g)].map((m) => m[1])
    assert.ok(shades.length >= 10)
    for (const id of ALL) {
      if (id === "noir") continue
      for (const name of ["foreground", "muted-foreground", "destructive", ...shades]) {
        const color = cssVar(id, name)!
        for (const hue of id === "teinte" ? [0, 60, 120, 180, 240, 300] : [0]) readable(id, name, color, hue, name === "color-stone-400" ? 3 : 4.5)
      }
    }
  })
  it("gives each background its accent: its own hue, or the general one", () => {
    assert.equal(hueFor("noir", 200, {}), 200)
    assert.equal(hueFor("teinte", 200, { teinte: 5 }), 200)
    assert.equal(hueFor("nuit", 200, {}), 84)
    assert.equal(hueFor("nuit", 200, { nuit: 0 }), 0)
    assert.deepEqual(ALL.filter(hasOwnHue), ["nuit", "crepuscule", "braise", "parchemin", "brume"])
  })
  it("drops what it does not know from the saved backgrounds", () => {
    assert.deepEqual(sanitizeStyles({}), { darkStyle: "noir", lightStyle: "blanc", hues: {} })
    assert.deepEqual(sanitizeStyles({ darkStyle: "brume", lightStyle: 4, hues: { nuit: 12, braise: 900, brume: "x", noir: 5, evil: 1 } }), {
      darkStyle: "noir",
      lightStyle: "blanc",
      hues: { nuit: 12 },
    })
  })
})

describe("settings", () => {
  it("starts from the defaults, whatever was saved", () => {
    const start = { lang: "en", hue: DEFAULT_HUE, theme: "dark", darkStyle: "noir", lightStyle: "blanc", hues: {}, kingdom: null, favorites: [] }
    for (const raw of [null, undefined, "x", 5, [], {}, { hue: "a", kingdom: 0, favorites: "rss" }]) assert.deepEqual(parseSettings(raw), start)
  })
  it("keeps the single animated module of the earlier versions", () => {
    const s = parseSettings({ lang: "fr", hue: 20, theme: "light", kingdom: 1167, favorite: "textart" })
    assert.deepEqual(s.favorites, ["textart"])
    assert.equal(s.kingdom, 1167)
    assert.equal(s.theme, "light")
    assert.deepEqual(parseSettings({ favorite: null }).favorites, [])
    assert.deepEqual(parseSettings({ favorite: "nope" }).favorites, [])
  })
  it("keeps several animated modules, each once", () => {
    assert.deepEqual(parseSettings({ favorites: ["rss", "battle", "rss", "nope", 3], favorite: "buff" }).favorites, ["rss", "battle"])
    assert.deepEqual(parseSettings({ favorites: [], favorite: "buff" }).favorites, [])
    assert.equal(parseSettings({ favorites: [...MODULE_IDS] }).favorites.length, MODULE_IDS.length)
  })
})
