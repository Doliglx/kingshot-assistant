import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { ACCENT, HIGHLIGHT, THEME_BACKGROUND, THEME_BOOT_SCRIPT, isThemeMode, resolveTheme } from "../lib/theme"
import { KEYS } from "../lib/storage-keys"

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8")
/** The `name: value` of a block of the stylesheet. */
const cssVar = (block: string, name: string) => {
  const start = css.indexOf(`\n${block} {`)
  const m = css.slice(start, css.indexOf("\n}", start)).match(new RegExp(`\\s--${name}:\\s*([^;]+);`))
  return m?.[1]
}

/** Relative luminance of an OKLCH colour, clipped to sRGB as a browser does. */
function luminance(l: number, c: number, hue: number): number {
  const h = (hue * Math.PI) / 180
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const clip = (v: number) => Math.min(1, Math.max(0, v))
  return (
    0.2126 * clip(4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z) +
    0.7152 * clip(-1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z) +
    0.0722 * clip(-0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z)
  )
}
const hexLuminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/** Runs the script of the page head with a fake browser; returns the classes of <html>. */
function boot(saved: string | null, systemLight: boolean): string[] {
  const classes = new Set(["dark"])
  const env = {
    localStorage: { getItem: (k: string) => (k === KEYS.settings ? saved : null) },
    matchMedia: () => ({ matches: systemLight }),
    document: { documentElement: { classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) } } },
  }
  new Function(...Object.keys(env), THEME_BOOT_SCRIPT)(...Object.values(env))
  return [...classes]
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
  it("sets the right class before the first paint", () => {
    const saved = (theme?: string) => JSON.stringify({ lang: "fr", hue: 343, theme })
    assert.deepEqual(boot(null, true), ["dark"])
    assert.deepEqual(boot(saved(), true), ["dark"])
    assert.deepEqual(boot("not json", true), ["dark"])
    assert.deepEqual(boot(saved("dark"), true), ["dark"])
    assert.deepEqual(boot(saved("light"), false), ["light"])
    assert.deepEqual(boot(saved("system"), true), ["light"])
    assert.deepEqual(boot(saved("system"), false), ["dark"])
  })
  it("uses the same background around the page as in the stylesheet", () => {
    assert.equal(cssVar(":root", "background"), THEME_BACKGROUND.dark)
    assert.equal(cssVar(".light", "background"), THEME_BACKGROUND.light)
  })
  it("defines in the light theme every colour that differs from the dark one", () => {
    const names = (block: string) => {
      const start = css.indexOf(`\n${block} {`)
      return [...css.slice(start, css.indexOf("\n}", start)).matchAll(/\n\s+--([\w-]+):/g)].map((m) => m[1])
    }
    const light = new Set(names(".light"))
    // Used on both backgrounds as they are.
    const shared = ["chart-3", "chart-4", "chart-5", "radius"]
    assert.deepEqual(
      names(":root").filter((n) => !light.has(n) && !shared.includes(n)),
      []
    )
  })
  it("keeps every accent hue readable on the light theme (contrast of 4.5 or more)", () => {
    for (const { l, c } of [ACCENT.light, HIGHLIGHT.light]) {
      for (let hue = 0; hue < 360; hue++) {
        const lum = luminance(l, c, hue)
        for (const bg of ["#ffffff", THEME_BACKGROUND.light]) {
          assert.ok(contrast(lum, hexLuminance(bg)) >= 4.5, `hue ${hue} on ${bg}: ${contrast(lum, hexLuminance(bg)).toFixed(2)}`)
        }
      }
    }
  })
  it("keeps the pale text shades readable once darkened", () => {
    const shades = [...css.slice(css.indexOf("\n.light {")).matchAll(/--color-(?!stone)[\w-]+: oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/g)]
    assert.ok(shades.length >= 10)
    for (const [text, l, c, h] of shades) {
      assert.ok(contrast(luminance(+l, +c, +h), hexLuminance(THEME_BACKGROUND.light)) >= 4.5, text)
    }
  })
})
