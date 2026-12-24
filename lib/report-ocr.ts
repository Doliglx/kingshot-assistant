// Lecture d'une capture d'un rapport de combat, sur l'appareil. Trois écrans sont reconnus :
//
//  - « Stat Bonuses » / « Bonus Details » : 12 lignes de stats, les icônes de troupes au-dessus
//    (effectif, niveau moyen, badge True Gold) et l'ID de mail en dessous ;
//  - « Notes on Special Bonuses » : les bonus de ville, de familier, de widget, de cristal ;
//  - « Battle Overview » : qui attaque et qui défend (rouge = attaquant, bleu = défenseur).
//
// Les positions sont relatives à la largeur de l'écran (`s` = largeur / 720), mesurées sur de vraies
// captures en 720 et 1080 px. Aucune lecture de toute la page : chaque nombre est découpé, nettoyé,
// puis lu plusieurs fois ; deux lectures qui ne s'accordent pas donnent un champ « à vérifier ».

import {
  bonusKey,
  parseBadge,
  parseBonusLabel,
  parseBonusValue,
  parseCount,
  parseLevel,
  parseMailId,
  parseStat,
  type BonusLine,
  type Parsed,
} from "./report-text"
import { glyphGrid, iconCosts, iconSignature, matchDigit, type IconReading, type Pixels, type Reading } from "./report-icons"

export type { IconReading, Reading } from "./report-icons"

/** Ce qu'on demande au moteur : les caractères attendus et la forme du texte changent selon le champ. */
export type OcrMode = "stat" | "count" | "level" | "digit" | "digitline" | "bonus" | "label"
export interface OcrEngine {
  recognize(canvas: HTMLCanvasElement, mode: OcrMode): Promise<{ text: string; confidence: number }>
}

/** Confiance sous laquelle un champ est montré « à vérifier ». */
export const LOW = 80

/** Un côté de l'écran des stats. */
export interface SideReading {
  /** De gauche à droite. */
  icons: IconReading[]
  /** 12 valeurs dans l'ordre de l'écran : infanterie, cavalerie, archers × attaque, défense, létalité, santé. */
  stats: Reading<number | null>[]
}

export interface BonusReading extends BonusLine {
  left: Reading<number | null>
  right: Reading<number | null>
}

export type CaptureReading =
  | { kind: "stats"; left: SideReading; right: SideReading; mailId: Reading<string> | null; sourceWidth: number }
  | { kind: "bonuses"; lines: BonusReading[]; /** Lignes vues mais pas comprises. */ unread: number; sourceWidth: number }
  | { kind: "overview"; leftAttacks: boolean; sourceWidth: number }
  | { kind: "unknown"; sourceWidth: number }

// ---------- Pixels ----------

const lum = (d: Uint8ClampedArray, i: number) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]
/** Texte sur fond beige : vert, rouge ou brun, tous nettement plus sombres que le fond. */
const isInk = (d: Uint8ClampedArray, i: number) => lum(d, i) < 160

/** Sous cette largeur la capture est agrandie, au-dessus de `REDUCE_ABOVE` elle est réduite, à `TARGET` px. */
const ENLARGE_BELOW = 700
const REDUCE_ABOVE = 1600
const TARGET = 1080
/** Sous cette largeur, les petits textes ne sont plus fiables même quand la lecture semble sûre. */
const TINY_BELOW = 500

interface Shot {
  canvas: HTMLCanvasElement
  p: Pixels
  /** Largeur / 720. */
  s: number
  sourceWidth: number
}

async function prepare(source: Blob): Promise<Shot> {
  const bitmap = await createImageBitmap(source)
  const grow = bitmap.width < ENLARGE_BELOW || bitmap.width > REDUCE_ABOVE ? TARGET / bitmap.width : 1
  const w = Math.round(bitmap.width * grow)
  const h = Math.round(bitmap.height * grow)
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(bitmap, 0, 0, w, h)
  const sourceWidth = bitmap.width
  bitmap.close()
  return { canvas, p: { data: ctx.getImageData(0, 0, w, h).data, w, h }, s: w / 720, sourceWidth }
}

/** Les lignes de texte d'une colonne : suites de lignes de pixels encrées, de la hauteur d'un texte. */
function textRuns(p: Pixels, s: number, x0: number, x1: number): { y: number; h: number }[] {
  const out: { y: number; h: number }[] = []
  const need = Math.max(2, 2 * s)
  let start = -1
  for (let y = 0; y <= p.h; y++) {
    let n = 0
    if (y < p.h) for (let x = Math.round(x0); x < x1 && n < need; x++) if (isInk(p.data, (y * p.w + x) * 4)) n++
    if (n >= need) {
      if (start < 0) start = y
    } else if (start >= 0) {
      const h = y - start
      if (h >= 11 * s && h <= 28 * s) out.push({ y: start + h / 2, h })
      start = -1
    }
  }
  return out
}

/** Lignes d'un tableau à deux colonnes de valeurs : du texte à gauche et à droite, à la même hauteur. */
function tableRows(p: Pixels, s: number, left: [number, number], right: [number, number]): { y: number; h: number }[] {
  const r = textRuns(p, s, right[0] * p.w, right[1] * p.w)
  return textRuns(p, s, left[0] * p.w, left[1] * p.w)
    .map((a) => {
      const b = r.find((x) => Math.abs(x.y - a.y) < 6 * s)
      return b ? { y: (a.y + b.y) / 2, h: Math.min(a.h, b.h) } : null
    })
    .filter((x) => x !== null)
}

/** Écart entre deux lignes de tableau, à s = 1. */
const PITCH = 58.4
const STAT_COLUMNS: [[number, number], [number, number]] = [
  [0.15, 0.335],
  [0.665, 0.85],
]
const BONUS_COLUMNS: [[number, number], [number, number]] = [
  [0.055, 0.25],
  [0.765, 0.955],
]
/** Les valeurs de l'écran des bonus commencent plus à gauche (0,105) que celles des stats (0,16 et plus). */
const BONUS_STARTS_BEFORE = 0.135

/** Les 12 lignes de stats : la meilleure suite régulière ; une ligne manquée est placée d'après les autres. */
export function findStatRows(p: Pixels, s: number): number[] | null {
  const rows = tableRows(p, s, ...STAT_COLUMNS).map((r) => r.y)
  const starts = rows.map((y) => inkExtent(p, y - 10 * s, y + 10 * s, 0.055 * p.w, 0.335 * p.w)?.[0] ?? 0).sort((a, b) => a - b)
  if (rows.length === 0 || starts[Math.floor(starts.length / 2)] < BONUS_STARTS_BEFORE * p.w) return null
  let best: { ys: number[]; found: number; off: number } | null = null
  for (const y of rows) {
    for (let j = 0; j < 12; j++) {
      const start = y - j * PITCH * s
      let found = 0
      let off = 0
      const ys = Array.from({ length: 12 }, (_, k) => {
        const at = start + k * PITCH * s
        const hit = rows.find((r) => Math.abs(r - at) < 5 * s)
        if (hit === undefined) return at
        found++
        off += Math.abs(hit - at)
        return hit
      })
      if (ys[0] < 0 || ys[11] > p.h) continue
      if (!best || found > best.found || (found === best.found && off < best.off)) best = { ys, found, off }
    }
  }
  return best && best.found >= 9 ? best.ys : null
}

/** Étendue horizontale de l'encre d'une ligne, ou null. */
function inkExtent(p: Pixels, y0: number, y1: number, x0: number, x1: number): [number, number] | null {
  let lo = -1
  let hi = -1
  for (let x = Math.max(0, Math.round(x0)); x < Math.min(p.w, x1); x++) {
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(p.h, y1); y++) {
      if (!isInk(p.data, (y * p.w + x) * 4)) continue
      if (lo < 0) lo = x
      hi = x
      break
    }
  }
  return lo < 0 ? null : [lo, hi]
}

// ---------- Découpe et nettoyage ----------

/** Pixel → gris de l'image donnée au moteur (0 = encre, 255 = fond). */
type Tone = (d: Uint8ClampedArray, i: number) => number

/** Texte sombre sur fond clair : contraste étiré entre `lo` et `hi`. */
const darkInk =
  (lo: number, hi: number) =>
  (): Tone =>
  (d, i) =>
    Math.max(0, Math.min(255, ((lum(d, i) - lo) * 255) / (hi - lo)))

/** Seuil d'Otsu : sépare au mieux les pixels clairs des sombres. */
function otsu(values: Uint8Array): number {
  const hist = new Array<number>(256).fill(0)
  for (const v of values) hist[v]++
  const total = values.length
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let wB = 0
  let sumB = 0
  let best = 0
  let at = 128
  for (let i = 0; i < 256; i++) {
    wB += hist[i]
    if (wB === 0) continue
    const wF = total - wB
    if (wF === 0) break
    sumB += i * hist[i]
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2
    if (between > best) {
      best = between
      at = i
    }
  }
  return at
}

/** Texte blanc sur un dessin : clair et sans couleur, le seuil s'adapte à l'image. */
const whiteInk =
  (floor: number, chroma: number) =>
  (lums: Uint8Array): Tone => {
    const at = Math.max(floor, Math.min(225, otsu(lums)))
    return (d, i) => {
      const c = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])
      return c > chroma ? 255 : Math.max(0, Math.min(255, 255 - ((lum(d, i) - (at - 30)) * 255) / 60))
    }
  }

interface Cut {
  canvas: HTMLCanvasElement
  /** Part de pixels encrés. */
  ink: number
  /** Forme du chiffre (découpe d'un badge seulement). */
  grid: string | null
}

/** Découpe un rectangle et le rend noir sur blanc, à `height` px de haut, avec une marge. */
function cut(p: Pixels, x: number, y: number, w: number, h: number, plan: (lums: Uint8Array) => Tone, height: number, glyphOnly = false): Cut {
  const x0 = Math.max(0, Math.min(p.w - 1, Math.round(x)))
  const y0 = Math.max(0, Math.min(p.h - 1, Math.round(y)))
  const cw = Math.max(1, Math.min(p.w - x0, Math.round(w)))
  const ch = Math.max(1, Math.min(p.h - y0, Math.round(h)))
  const at = (xx: number, yy: number) => ((y0 + yy) * p.w + x0 + xx) * 4
  const lums = new Uint8Array(cw * ch)
  for (let k = 0; k < cw * ch; k++) lums[k] = lum(p.data, at(k % cw, Math.floor(k / cw)))
  const tone = plan(lums)
  const g = new Uint8ClampedArray(cw * ch)
  for (let k = 0; k < cw * ch; k++) g[k] = tone(p.data, at(k % cw, Math.floor(k / cw)))
  if (glyphOnly) keepGlyph(g, cw, ch)
  let ink = 0
  const tmp = document.createElement("canvas")
  tmp.width = cw
  tmp.height = ch
  const tctx = tmp.getContext("2d")!
  const img = tctx.createImageData(cw, ch)
  for (let k = 0; k < cw * ch; k++) {
    if (g[k] < 128) ink++
    img.data[k * 4] = img.data[k * 4 + 1] = img.data[k * 4 + 2] = g[k]
    img.data[k * 4 + 3] = 255
  }
  tctx.putImageData(img, 0, 0)
  return { canvas: resized(tmp, height, 1, 14), ink: ink / (cw * ch), grid: glyphOnly ? glyphGrid(g, cw, ch) : null }
}

/** Ne garde que le chiffre du badge : ce qui touche le bord (le cadre) et les petites taches sont effacés. */
function keepGlyph(g: Uint8ClampedArray, w: number, h: number): void {
  const seen = new Uint8Array(w * h)
  const blobs: { cells: number[]; height: number; edge: boolean }[] = []
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || g[start] >= 128) continue
    const cells: number[] = []
    const todo = [start]
    seen[start] = 1
    let top = h
    let bottom = 0
    let edge = false
    while (todo.length > 0) {
      const k = todo.pop()!
      cells.push(k)
      const x = k % w
      const y = (k - x) / w
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          const nk = ny * w + nx
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[nk] || g[nk] >= 128) continue
          seen[nk] = 1
          todo.push(nk)
        }
      }
    }
    blobs.push({ cells, height: bottom - top + 1, edge })
  }
  const tallest = Math.max(0, ...blobs.filter((b) => !b.edge).map((b) => b.height))
  const keep = new Set(blobs.filter((b) => !b.edge && b.height >= tallest * 0.5).flatMap((b) => b.cells))
  for (let k = 0; k < w * h; k++) {
    if (keep.has(k)) continue
    // Le contour adouci du chiffre reste : seul ce qui est loin de lui est effacé.
    const x = k % w
    const y = (k - x) / w
    let near = false
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < w && keep.has((y + dy) * w + x + dx)) near = true
    if (!near || g[k] < 128) g[k] = 255
  }
}

/** Le même texte à une autre hauteur, au besoin étiré en largeur, avec une marge blanche. */
function resized(c: HTMLCanvasElement, height: number, stretch = 1, margin = 0): HTMLCanvasElement {
  const out = document.createElement("canvas")
  const w = Math.max(1, Math.round((c.width * height * stretch) / c.height))
  out.width = w + margin * 2
  out.height = height + margin * 2
  const x = out.getContext("2d")!
  x.fillStyle = "#fff"
  x.fillRect(0, 0, out.width, out.height)
  x.imageSmoothingQuality = "high"
  x.drawImage(c, margin, margin, w, height)
  return out
}

/** « Lv. 10.5 » sans le « Lv. » : coupe au plus grand blanc entre deux caractères. */
function numberPart(c: HTMLCanvasElement): HTMLCanvasElement | null {
  const { data, width, height } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height)
  const inked = Array.from({ length: width }, (_, x) => {
    for (let y = 0; y < height; y++) if (data[(y * width + x) * 4] < 128) return true
    return false
  })
  const first = inked.indexOf(true)
  const last = inked.lastIndexOf(true)
  if (first < 0) return null
  let gap = { at: -1, size: 0 }
  for (let x = first, run = 0; x < first + (last - first) * 0.6; x++) {
    run = inked[x] ? 0 : run + 1
    if (run > gap.size) gap = { at: x, size: run }
  }
  if (gap.at < 0 || gap.size < 3) return null
  const from = gap.at + 1
  const out = document.createElement("canvas")
  out.width = last - from + 1 + 28
  out.height = height
  const x = out.getContext("2d")!
  x.fillStyle = "#fff"
  x.fillRect(0, 0, out.width, out.height)
  x.drawImage(c, from, 0, last - from + 1, height, 14, 0, last - from + 1, height)
  return out
}

// ---------- Lire un champ plusieurs fois ----------
//
// Une lecture seule est juste environ 98 fois sur 100 ; l'erreur est presque toujours un « 1 » fin qui
// disparaît (3717.2 lu 377.2). À une autre taille, la même erreur ne se répète pas : deux tailles
// d'accord suffisent, sinon on essaie d'autres tailles et la majorité l'emporte.

/** Hauteurs de lecture. Un chiffre seul ne se lit bien que dans une bande étroite. */
interface Heights {
  fast: readonly number[]
  more: readonly number[]
}
const TEXT: Heights = { fast: [48, 80], more: [64, 96] }
const DIGIT: Heights = { fast: [70, 72], more: [68, 74, 66, 71] }

interface Variant {
  canvas: HTMLCanvasElement
  mode: OcrMode
}

async function readField<T extends string | number>(
  engine: OcrEngine,
  variants: readonly Variant[],
  parse: (text: string) => Parsed<T> | null,
  { always = false, heights = TEXT, stretch = true }: { always?: boolean; heights?: Heights; stretch?: boolean } = {}
): Promise<Reading<T | null>> {
  const reads: { parsed: Parsed<T> | null; conf: number }[] = []
  const read = async (v: Variant, h: number, wide = 1) => {
    const r = await engine.recognize(resized(v.canvas, h, wide), v.mode)
    reads.push({ parsed: parse(r.text), conf: r.confidence })
  }
  const main = variants[0]
  for (const h of heights.fast) await read(main, h)
  const [a, b] = reads
  if (!always && a.parsed && b.parsed && a.parsed.value === b.parsed.value && !a.parsed.weak && !b.parsed.weak) {
    return { value: a.parsed.value, confidence: Math.max(90, Math.min(a.conf, b.conf)) }
  }
  for (const h of heights.more) await read(main, h)
  // Des caractères plus écartés séparent mieux deux « 1 » voisins.
  if (stretch) for (const h of heights.fast) await read(main, h, 1.3)
  for (const v of variants.slice(1)) for (const h of heights.fast) await read(v, h)

  const tally = new Map<T, { votes: number; score: number; conf: number; weak: boolean }>()
  for (const r of reads) {
    if (!r.parsed) continue
    const t = tally.get(r.parsed.value) ?? { votes: 0, score: 0, conf: 0, weak: true }
    const weight = r.parsed.weak ? 0.5 : 1
    t.votes += weight
    // À voix égales, la lecture la plus longue : l'erreur habituelle est un chiffre perdu.
    t.score += weight * (1 + r.conf / 200) + String(r.parsed.value).replace(/\D/g, "").length * 0.02
    t.conf = Math.max(t.conf, r.conf)
    t.weak = t.weak && !!r.parsed.weak
    tally.set(r.parsed.value, t)
  }
  const ranked = [...tally.entries()].sort((x, y) => y[1].score - x[1].score)
  if (ranked.length === 0) return { value: null, confidence: 0 }
  const [value, top] = ranked[0]
  const second = ranked[1]?.[1].votes ?? 0
  const confidence = top.votes >= 3 && second <= top.votes / 2 ? 92 : top.votes >= 2 && second < top.votes ? 82 : Math.min(60, top.conf)
  return { value, confidence: top.weak ? Math.min(confidence, 60) : confidence }
}

/** Trop ou trop peu d'encre pour ce champ : la découpe est mauvaise, la valeur est à vérifier. */
const guard = <T,>(r: Reading<T>, ink: number, lo: number, hi: number): Reading<T> =>
  ink >= lo && ink <= hi ? r : { ...r, confidence: Math.min(r.confidence, 50) }

// ---------- Écran des stats ----------

/** Centres des icônes, en part de la largeur : trois à gauche, trois à droite. */
export const SLOTS = [0.122, 0.26, 0.397, 0.603, 0.74, 0.878]
/** De la première ligne de stats à la ligne des effectifs, et de la dernière à l'ID de mail. */
const COUNT_ABOVE = 127
const ID_BELOW = 207
/** Moins de blanc que ça dans le coin de l'icône : pas de badge (mesuré : 0,00 sans, 0,06 à 0,12 avec). */
const NO_BADGE = 0.02

/** Vrai si une icône occupe cette place : autre chose que le fond beige. */
export function iconPresent(p: Pixels, cx: number, countY: number, s: number): boolean {
  let other = 0
  let total = 0
  for (let y = Math.round(countY - 88 * s); y < countY - 30 * s; y += 2) {
    for (let x = Math.round(cx - 32 * s); x < cx + 32 * s; x += 2) {
      if (y < 0 || y >= p.h || x < 0 || x >= p.w) continue
      const i = (y * p.w + x) * 4
      const [r, g, b] = [p.data[i], p.data[i + 1], p.data[i + 2]]
      total++
      if (!(r > 205 && g > 195 && b > 170 && r - b > 8 && r - b < 60 && Math.abs(r - g) < 25)) other++
    }
  }
  return total > 0 && other / total > 0.3
}

/** Le plus long mot de la ligne : le numéro, sans « Mail ID: » avant ni l'icône « copier » après. */
function widestText(p: Pixels, s: number, y: number): [number, number] | null {
  let best: [number, number] | null = null
  let x = 0.1 * p.w
  while (x < 0.9 * p.w) {
    const start = inkExtent(p, y - 15 * s, y + 15 * s, x, 0.9 * p.w)?.[0]
    if (start === undefined) break
    let end = start
    for (let next = end; next !== undefined; ) {
      end = next
      const ext = inkExtent(p, y - 15 * s, y + 15 * s, end + 1, end + 1 + 6 * s)
      if (!ext) break
      next = ext[1]
    }
    if (!best || end - start > best[1] - best[0]) best = [start, end]
    x = end + 1
  }
  return best
}

/** L'icône avec son niveau, en petit, pour que le joueur la reconnaisse. */
function thumbnail(canvas: HTMLCanvasElement, cx: number, countY: number, s: number): string {
  const out = document.createElement("canvas")
  out.width = 66
  out.height = 69
  out.getContext("2d")!.drawImage(canvas, cx - 44 * s, countY - 102 * s, 88 * s, 92 * s, 0, 0, out.width, out.height)
  return out.toDataURL("image/png")
}

/** Le chiffre du badge, par sa forme. Si elle n'est pas nette, l'OCR doit dire la même chose, sinon il est à vérifier. */
async function readBadge(bd: Cut, engine: OcrEngine): Promise<Reading<number | null>> {
  const m = bd.grid ? matchDigit(bd.grid) : null
  if (m?.sure) return { value: m.digit, confidence: 95 }
  const variants = [
    { canvas: bd.canvas, mode: "digit" as const },
    { canvas: bd.canvas, mode: "digitline" as const },
  ]
  const r = await readField(engine, variants, parseBadge, { always: true, heights: DIGIT, stretch: false })
  if (!m) return { ...r, confidence: Math.min(r.confidence, 60) }
  return { value: m.digit, confidence: r.value === m.digit ? 85 : 50 }
}

type Tick = (share: number) => void

async function readStats(shot: Shot, ys: number[], engine: OcrEngine, tick: Tick): Promise<CaptureReading> {
  const { p, s, canvas, sourceWidth } = shot
  const steps = 24 + 6 + 1
  let done = 0
  const step = () => tick(++done / steps)
  const sides: [SideReading, SideReading] = [
    { icons: [], stats: [] },
    { icons: [], stats: [] },
  ]
  for (const y of ys) {
    for (const k of [0, 1] as const) {
      const [x0, x1] = STAT_COLUMNS[k]
      const ext = inkExtent(p, y - 14 * s, y + 14 * s, x0 * p.w, x1 * p.w)
      const field = ext && cut(p, ext[0] - 5 * s, y - 14 * s, ext[1] - ext[0] + 10 * s, 28 * s, darkInk(90, 210), 60)
      sides[k].stats.push(field ? await readField(engine, [{ canvas: field.canvas, mode: "stat" }], parseStat) : { value: null, confidence: 0 })
      step()
    }
  }

  const countY = ys[0] - COUNT_ABOVE * s
  // Capture recadrée au-dessus des stats : pas d'icônes à lire.
  const hasIcons = countY > 100 * s
  for (let slot = 0; slot < 6; slot++) {
    const cx = SLOTS[slot] * p.w
    const count = cut(p, cx - 0.0675 * p.w, countY - 13 * s, 0.135 * p.w, 26 * s, darkInk(90, 200), 60)
    if (hasIcons && (iconPresent(p, cx, countY, s) || count.ink > 0.03)) {
      const troops = await readField(engine, [{ canvas: count.canvas, mode: "count" }], parseCount)
      const lv = cut(p, cx - 36 * s, countY - 36 * s, 72 * s, 20 * s, whiteInk(180, 50), 64)
      const only = numberPart(lv.canvas)
      const level = await readField(
        engine,
        [{ canvas: lv.canvas, mode: "level" }, ...(only ? [{ canvas: only, mode: "level" as const }, { canvas: only, mode: "stat" as const }] : [])],
        parseLevel,
        { always: true }
      )
      const bd = cut(p, cx + 22 * s, countY - 111 * s, 26 * s, 27 * s, whiteInk(170, 50), 72, true)
      const badge = bd.ink < NO_BADGE ? { value: null, confidence: 100 } : guard(await readBadge(bd, engine), bd.ink, 0.04, 0.45)
      sides[slot < 3 ? 0 : 1].icons.push({
        troops: { value: troops.value ?? 0, confidence: troops.confidence },
        level: guard(level, lv.ink, 0.06, 0.45),
        badge,
        costs: iconCosts(iconSignature(p, cx, countY, s)),
        thumb: thumbnail(canvas, cx, countY, s),
      })
    }
    step()
  }

  let mailId: Reading<string> | null = null
  const idY = ys[11] + ID_BELOW * s
  if (idY + 16 * s < p.h) {
    const at = widestText(p, s, idY)
    const c = at && cut(p, at[0] - 5 * s, idY - 17 * s, at[1] - at[0] + 10 * s, 34 * s, darkInk(90, 200), 60)
    const r = c ? await readField(engine, [{ canvas: c.canvas, mode: "count" }], parseMailId) : { value: null, confidence: 0 }
    if (r.value !== null) mailId = { value: r.value, confidence: r.confidence }
  }
  step()

  if (sourceWidth < TINY_BELOW) {
    for (const side of sides) {
      for (const r of side.stats) r.confidence = Math.min(r.confidence, 60)
      for (const i of side.icons) for (const r of [i.troops, i.level, i.badge]) r.confidence = Math.min(r.confidence, 60)
    }
  }
  return { kind: "stats", left: sides[0], right: sides[1], mailId, sourceWidth }
}

// ---------- Écran des bonus spéciaux ----------

async function readBonuses(shot: Shot, rows: { y: number; h: number }[], engine: OcrEngine, tick: Tick): Promise<CaptureReading | null> {
  const { p, s, sourceWidth } = shot
  const lines = new Map<string, BonusReading>()
  let unread = 0
  for (let i = 0; i < rows.length; i++) {
    const { y } = rows[i]
    const label = cut(p, 0.262 * p.w, y - 26 * s, 0.476 * p.w, 52 * s, darkInk(90, 200), 104)
    const text = (await engine.recognize(label.canvas, "label")).text
    const line = parseBonusLabel(text)
    const value = async (k: 0 | 1): Promise<Reading<number | null>> => {
      const [x0, x1] = BONUS_COLUMNS[k]
      const ext = inkExtent(p, y - 14 * s, y + 14 * s, x0 * p.w, x1 * p.w)
      if (!ext) return { value: null, confidence: 0 }
      const c = cut(p, ext[0] - 5 * s, y - 14 * s, ext[1] - ext[0] + 10 * s, 28 * s, darkInk(90, 210), 60)
      return readField(engine, [{ canvas: c.canvas, mode: "bonus" }], parseBonusValue)
    }
    // Trois lignes de suite sans aucun nom de stat : ce n'est pas cet écran.
    if (!line && lines.size === 0 && i >= 2) return null
    const [left, right] = [await value(0), await value(1)]
    if (!line) {
      // Une phrase de l'écran n'a pas de valeurs ; une ligne qui en a est un bonus inconnu.
      if (left.value !== null && right.value !== null && (left.value !== 0 || right.value !== 0)) unread++
    } else {
      // Le signe suffit à reconnaître un malus même si « Enemy » a été mal lu.
      const minus = (left.value ?? 0) < 0 || (right.value ?? 0) < 0
      const abs = (r: Reading<number | null>) => ({ ...r, value: r.value === null ? null : Math.abs(r.value) })
      const found: BonusReading = { ...line, kind: minus ? "malus" : line.kind, left: abs(left), right: abs(right) }
      const key = bonusKey(found)
      if (!lines.has(key)) lines.set(key, found)
    }
    tick((i + 1) / rows.length)
  }
  return lines.size >= 2 ? { kind: "bonuses", lines: [...lines.values()], unread, sourceWidth } : null
}

// ---------- Résumé du combat ----------

/** Bandeau du résumé : moitié rouge pour l'attaquant, bleue pour le défenseur. Null si ce n'est pas cet écran. */
export function findRoles(p: Pixels, s: number): { leftAttacks: boolean } | null {
  /** 1 rouge, -1 bleu, 0 autre, pour un pixel. */
  const tint = (x: number, y: number) => {
    const i = (y * p.w + Math.round(x * p.w)) * 4
    const [r, g, b] = [p.data[i], p.data[i + 1], p.data[i + 2]]
    return r > 170 && r - g > 50 && r - b > 40 ? 1 : b > 150 && b - r > 50 && b - g > 20 ? -1 : 0
  }
  let run = 0
  let sign = 0
  for (let y = 0; y < p.h; y += 2) {
    const l = [0.06, 0.08, 0.1].reduce((t, x) => t + tint(x, y), 0)
    const r = [0.9, 0.92, 0.94].reduce((t, x) => t + tint(x, y), 0)
    const now = l >= 2 && r <= -2 ? 1 : l <= -2 && r >= 2 ? -1 : 0
    run = now !== 0 && now === sign ? run + 2 : 0
    sign = now
    if (run >= 100 * s) return { leftAttacks: sign > 0 }
  }
  return null
}

/** Lit une capture. `onProgress` reçoit l'avancement, de 0 à 1. */
export async function readCapture(source: Blob, engine: OcrEngine, onProgress?: Tick): Promise<CaptureReading> {
  const shot = await prepare(source)
  const { p, s, sourceWidth } = shot
  const tick: Tick = (x) => onProgress?.(x)
  const ys = findStatRows(p, s)
  if (ys) return readStats(shot, ys, engine, tick)
  const roles = findRoles(p, s)
  if (roles) return { kind: "overview", ...roles, sourceWidth }
  // Une ligne coupée par le bord du cadre est plus basse que les autres : elle est laissée de côté.
  const rows = tableRows(p, s, ...BONUS_COLUMNS)
  const usual = [...rows].sort((a, b) => a.h - b.h)[Math.floor(rows.length / 2)]?.h ?? 0
  const whole = rows.filter((r) => r.h >= usual - 3 * s)
  return (whole.length >= 3 ? await readBonuses(shot, whole, engine, tick) : null) ?? { kind: "unknown", sourceWidth }
}
