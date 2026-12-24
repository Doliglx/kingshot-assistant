// Lecture d'un rapport de combat, partie texte : du texte rendu par l'OCR aux valeurs du jeu.
// Logique pure, sans image (voir report-ocr.ts).

import type { StatName } from "./battle-logic"

/** Une valeur lue, et si elle a dû être réparée (virgule perdue). */
export interface Parsed<T> {
  value: T
  /** Vrai quand la lecture est à confirmer : le nombre a été réparé. */
  weak?: boolean
}

/** « +1514.3% », « +1401,0% » → 1514.3. Le jeu montre toujours une décimale : sans séparateur, elle a été perdue. */
export function parseStat(raw: string): Parsed<number> | null {
  const t = raw.replace(/[\s+%]/g, "").replace(",", ".")
  if (/^\d{1,5}\.\d$/.test(t)) return { value: Number(t) }
  if (/^\d{3,6}$/.test(t)) return { value: Number(`${t.slice(0, -1)}.${t.slice(-1)}`), weak: true }
  return null
}

/** Un effectif, avec n'importe quel séparateur de milliers : « 1,125,700 », « 6 000 ». */
export function parseCount(raw: string): Parsed<number> | null {
  const d = raw.replace(/\D/g, "")
  return d.length > 0 && d.length <= 9 ? { value: Number(d) } : null
}

/** « Lv. 10.5 », « Niv. 11,0 » → 10.5. Le petit point se perd parfois : « Lv. 110 » est 11.0. */
export function parseLevel(raw: string): Parsed<number> | null {
  const t = raw.replace(/\s/g, "")
  const m = t.match(/(\d{1,2})[.,](\d)/)
  const d = t.replace(/\D/g, "")
  const value = m ? Number(`${m[1]}.${m[2]}`) : d.length === 3 ? Number(`${d.slice(0, 2)}.${d[2]}`) : d.length === 2 ? Number(`${d[0]}.${d[1]}`) : null
  return value !== null && value >= 1 && value <= 12 ? { value, ...(m ? {} : { weak: true }) } : null
}

/** Le chiffre du badge True Gold. */
export function parseBadge(raw: string): Parsed<number> | null {
  const d = raw.replace(/\D/g, "")
  if (d === "10") return { value: 10 }
  return d.length === 1 && d !== "0" ? { value: Number(d) } : null
}

/** « +20.00% », « -4,50% » → 20 et le signe. Deux décimales dans cet écran. */
export function parseBonusValue(raw: string): Parsed<number> | null {
  const t = raw.replace(/[\s%]/g, "").replace(",", ".")
  const sign = /^[-–—]/.test(t) ? -1 : 1
  const n = t.replace(/^[+\-–—]/, "")
  if (/^\d{1,3}\.\d{2}$/.test(n)) return { value: sign * Number(n) }
  if (/^\d{3,5}$/.test(n)) return { value: (sign * Number(n)) / 100, weak: true }
  return null
}

/** « Mail ID: 1283343309170493 » → l'ID. Tous ceux vus ont 16 chiffres : une autre longueur est à confirmer. */
export function parseMailId(raw: string): Parsed<string> | null {
  const m = raw.replace(/[ .,]/g, "").match(/\d{15,19}/)
  return m ? { value: m[0], ...(m[0].length === 16 ? {} : { weak: true }) } : null
}

// ---------- Écran « Notes on Special Bonuses » ----------

/**
 * D'où vient une ligne de bonus :
 * - squad : bonus de ville (« Squads' Attack Bonus ») et assimilés ; pet : compétence de familier ;
 * - rally, garrison : widgets des héros, en attaque de ralliement ou en défense ;
 * - malus : baisse les stats de l'ennemi ; crystal : compétence de cristal du défenseur.
 */
export type BonusKind = "squad" | "pet" | "rally" | "garrison" | "malus" | "crystal"
export const BONUS_KINDS: readonly BonusKind[] = ["squad", "pet", "rally", "garrison", "malus", "crystal"]

export interface BonusLine {
  kind: BonusKind
  stat: StatName
  /** Bonus de territoire (« Aerie ») : une ligne à part du bonus de ville, sur la même stat. */
  extra?: boolean
}

const plain = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z]+/g, " ")
    .trim()

/**
 * Le libellé d'une ligne → ce qu'elle est. Reconnu par mots-clés, en anglais et en français. Le
 * vocabulaire anglais vient de captures ; le français, des mots de l'écran des stats et du jeu : il
 * n'a pas été vérifié sur cet écran-là. Null si le libellé ne dit pas quelle stat est touchée.
 */
export function parseBonusLabel(raw: string): BonusLine | null {
  const all = plain(raw)
  // « Defender » / « défenseur » contient « defen » : retiré avant de chercher la stat.
  const defender = /defend[eo]r|defenseur|garnison/.test(all)
  const t = all.replace(/defend[eo]rs?|defenseurs?/g, " ")
  const stat: StatName | null = /l[ei]th|letal/.test(t)
    ? "lethality"
    : /healt|sante/.test(t)
      ? "health"
      : /defen/.test(t)
        ? "defense"
        : /att?ac|attaq/.test(t)
          ? "attack"
          : null
  if (!stat) return null
  if (/cr[iy]st/.test(t)) return { kind: "crystal", stat }
  if (/enem|ennem|adver/.test(t)) return { kind: "malus", stat }
  if (/\bpet\b|familier/.test(t)) return { kind: "pet", stat }
  if (/rall/.test(t)) return { kind: "rally", stat }
  if (defender) return { kind: "garrison", stat }
  return { kind: "squad", stat, ...(/aerie|\baire\b/.test(t) ? { extra: true } : {}) }
}

export const bonusKey = (b: BonusLine): string => `${b.kind}${b.extra ? "2" : ""}-${b.stat}`
