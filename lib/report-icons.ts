// Quel type de troupes montre une icône du rapport (infanterie, cavalerie, archers) ?
//
// Quand un camp a moins de trois types, ses icônes sont tassées contre le bord de l'écran au lieu de
// rester à la place de leur type : la position ne suffit pas, c'est le dessin qui compte. Logique pure.

import { DIGIT_TEMPLATES, ICON_TEMPLATES } from "./report-icon-templates"

export interface Pixels {
  data: Uint8ClampedArray
  w: number
  h: number
}

/** Une valeur lue sur l'image et la confiance qu'on lui accorde. */
export interface Reading<T> {
  value: T
  /** De 0 à 100 ; sous `LOW` (report-ocr.ts), le champ est montré « à vérifier ». */
  confidence: number
}

/** L'icône est découpée en cases ; chacune donne sa couleur moyenne. */
const COLS = 6
const ROWS = 4

/**
 * Empreinte de couleurs d'une icône, indépendante de la taille de la capture. Prise dans le dessin,
 * au-dessus du niveau et à gauche du badge, pour que les chiffres n'y entrent pas.
 * `s` : largeur de la capture / 720 ; `countY` : ligne de l'effectif, sous l'icône.
 */
export function iconSignature(p: Pixels, cx: number, countY: number, s: number): number[] {
  const x0 = cx - 32 * s
  const x1 = cx + 20 * s
  const y0 = countY - 92 * s
  const y1 = countY - 46 * s
  const out: number[] = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const xa = Math.round(x0 + ((x1 - x0) * c) / COLS)
      const xb = Math.max(xa + 1, Math.round(x0 + ((x1 - x0) * (c + 1)) / COLS))
      const ya = Math.round(y0 + ((y1 - y0) * r) / ROWS)
      const yb = Math.max(ya + 1, Math.round(y0 + ((y1 - y0) * (r + 1)) / ROWS))
      const sum = [0, 0, 0]
      let n = 0
      for (let y = Math.max(0, ya); y < Math.min(p.h, yb); y++) {
        for (let x = Math.max(0, xa); x < Math.min(p.w, xb); x++) {
          const i = (y * p.w + x) * 4
          for (let k = 0; k < 3; k++) sum[k] += p.data[i + k]
          n++
        }
      }
      for (const v of sum) out.push(n ? Math.round(v / n) : 0)
    }
  }
  return out
}

const dist = (a: readonly number[], b: readonly number[]) => {
  let d = 0
  for (let i = 0; i < a.length; i++) d += (a[i] - b[i]) ** 2
  return Math.sqrt(d / a.length)
}

type Template = readonly [number, readonly number[]]

/** Par type : distance à l'icône connue la plus proche. Petit = ressemblant. */
export function iconCosts(sig: readonly number[], templates: readonly Template[] = ICON_TEMPLATES): number[] {
  const nearest = [Infinity, Infinity, Infinity]
  for (const [type, t] of templates) nearest[type] = Math.min(nearest[type], dist(sig, t))
  return nearest
}

/** Ce qui est lu sur une icône, avant de savoir de quel type elle est. */
export interface IconReading {
  troops: Reading<number>
  level: Reading<number | null>
  badge: Reading<number | null>
  /** `iconCosts` du dessin. */
  costs: number[]
  /** Petite image de l'icône, pour la montrer au joueur. Vide dans les tests. */
  thumb: string
}

/** Un choix est sûr quand le dessin ressemble à une icône connue et pas aux autres types. */
const SURE_BEST = 20
const SURE_MARGIN = 25

export interface Assignment {
  /** Type de chaque icône (0 infanterie, 1 cavalerie, 2 archers), dans l'ordre de l'écran : toujours croissant. */
  types: number[]
  /** Faux quand le joueur doit confirmer. */
  sure: boolean
}

/** Toutes les façons de donner un type à `count` icônes en gardant l'ordre du jeu (infanterie, cavalerie, archers). */
export function typeOptions(count: number): number[][] {
  if (count === 1) return [[0], [1], [2]]
  if (count === 2) return [[0, 1], [0, 2], [1, 2]]
  return count >= 3 ? [[0, 1, 2]] : [[]]
}

/** Donne un type à chaque icône : l'ordre suffit avec trois, sinon les dessins décident. */
export function assignTypes(costs: readonly (readonly number[])[]): Assignment {
  const n = costs.length
  if (n === 0 || n >= 3) return { types: typeOptions(n)[0], sure: true }
  const ranked = typeOptions(n)
    .map((types) => ({ types, cost: types.reduce((s, t, i) => s + costs[i][t], 0) }))
    .sort((a, b) => a.cost - b.cost)
  return { types: ranked[0].types, sure: ranked[0].cost / n <= SURE_BEST && ranked[1].cost - ranked[0].cost >= SURE_MARGIN }
}

// ---------- Chiffre du badge ----------
//
// Le badge est toujours écrit dans la même police : comparer sa forme à celles déjà vues est plus sûr
// que l'OCR, qui confond le 5, le 6 et le 8 à cette taille (14 px de haut).

export const GLYPH_COLS = 8
export const GLYPH_ROWS = 10

/**
 * Forme d'un chiffre noir sur blanc (`g` : 0 = encre, 255 = fond), ramenée à une grille de 8 × 10 cases
 * de 0 (vide) à 9 (plein), quelle que soit la taille de la capture. Null sans encre.
 */
export function glyphGrid(g: ArrayLike<number>, w: number, h: number): string | null {
  let [x0, y0, x1, y1] = [w, h, -1, -1]
  for (let k = 0; k < w * h; k++) {
    if (g[k] >= 128) continue
    const x = k % w
    const y = (k - x) / w
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  if (x1 < 0) return null
  // La hauteur fixe l'échelle ; la largeur reste proportionnelle et centrée, pour qu'un 1 reste mince.
  const cell = (y1 - y0 + 1) / GLYPH_ROWS
  const left = (x0 + x1 + 1) / 2 - (GLYPH_COLS / 2) * cell
  let out = ""
  for (let r = 0; r < GLYPH_ROWS; r++) {
    for (let c = 0; c < GLYPH_COLS; c++) {
      let sum = 0
      for (let i = 0; i < 16; i++) {
        const x = Math.floor(left + (c + ((i % 4) + 0.5) / 4) * cell)
        const y = Math.floor(y0 + (r + (Math.floor(i / 4) + 0.5) / 4) * cell)
        sum += x < 0 || y < 0 || x >= w || y >= h ? 0 : 255 - g[y * w + x]
      }
      out += Math.round((sum / 16 / 255) * 9)
    }
  }
  return out
}

const gridDist = (a: string, b: string) => {
  let d = 0
  for (let i = 0; i < a.length; i++) d += (Number(a[i]) - Number(b[i])) ** 2
  return Math.sqrt(d / a.length)
}

/** Forme presque identique à une forme connue, et nettement plus proche d'elle que des autres. */
const GLYPH_NEAR = 1.2
const GLYPH_MARGIN = 0.5

/** Le chiffre le plus ressemblant ; s'il n'est pas `sure`, une autre lecture doit le confirmer. */
export function matchDigit(
  grid: string,
  templates: readonly (readonly [number, string])[] = DIGIT_TEMPLATES
): { digit: number; sure: boolean } | null {
  const nearest = new Map<number, number>()
  for (const [digit, t] of templates) nearest.set(digit, Math.min(nearest.get(digit) ?? Infinity, gridDist(grid, t)))
  const ranked = [...nearest].sort((a, b) => a[1] - b[1])
  if (ranked.length === 0) return null
  const [digit, best] = ranked[0]
  const second = ranked[1]?.[1] ?? Infinity
  return { digit, sure: best <= GLYPH_NEAR && second - best >= GLYPH_MARGIN }
}
