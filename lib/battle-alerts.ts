// Joiners qui n'apportent rien dans un rapport : skill en double qui ne se cumule pas, ou sans
// effet dans un vrai combat. Le simulateur le signale dans ses notes ; ici on retrouve les héros.

import { heroName, joinersOf, leaderHeroes, type Camp, type SimResult } from "./battle-logic"
import { HEROES } from "./heroes"

type Rec = Record<string, unknown>

export interface JoinerAlert {
  camp: Camp
  kind: "duplicate" | "useless"
  skill: string
  hero: string
  /** Places de joiner perdues. */
  lost: number
  /** Vrai si le même héros est aussi leader : c'est son skill qui rend le joiner inutile. */
  leader: boolean
}

export function joinerAlerts(request: Rec, result: SimResult, counted = 4): JoinerAlert[] {
  const out: JoinerAlert[] = []
  for (const w of result.wasted ?? []) {
    const hero = HEROES.find((h) => h.joinerSkill === w.skill)?.name
    if (!hero) continue
    const copies = joinersOf(request, w.camp)
      .slice(0, counted)
      .filter((j) => j.hero === hero).length
    const leader = leaderHeroes(request, w.camp).some((h) => heroName(h) === hero)
    // Un skill sans effet ne coûte une place que chez un joiner ; en double, un exemplaire reste utile.
    const lost = w.kind === "useless" ? copies : copies - (leader ? 0 : 1)
    if (lost > 0) out.push({ camp: w.camp, kind: w.kind, skill: w.skill, hero, lost, leader: w.kind === "duplicate" && leader })
  }
  return out
}
