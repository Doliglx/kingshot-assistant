// Le même combat avec les armées échangées : ce qui vaut pour l'attaquant doit valoir pour le défenseur.
import type { SimResult } from "../lib/battle-logic"

type Rec = Record<string, unknown>
const flip = { attacker: "defender", defender: "attacker", draw: "draw" } as const

export const mirrorRequest = (r: Rec): Rec => ({ ...r, attacker: r.defender, defender: r.attacker })

export const mirrorResult = (r: SimResult): SimResult => ({
  ...r,
  winner: r.winner && flip[r.winner],
  win: { attacker: r.win.defender, defender: r.win.attacker, draw: r.win.draw },
  attackerLost: r.defenderLost,
  defenderLost: r.attackerLost,
  expected: r.expected && { attackerLost: r.expected.defenderLost, defenderLost: r.expected.attackerLost },
  attackerTroops: r.defenderTroops,
  defenderTroops: r.attackerTroops,
  cards: r.defenderCards ?? {},
  defenderCards: r.cards,
  wasted: r.wasted?.map((w) => ({ ...w, camp: flip[w.camp] })),
  stats: r.stats && { attacker: r.stats.defender, defender: r.stats.attacker },
})

/** Un faux simulateur écrit pour l'attaquant, utilisé du côté du défenseur. */
export const mirrored =
  (sim: (body: Rec) => Promise<SimResult>) =>
  async (body: Rec): Promise<SimResult> =>
    mirrorResult(await sim(mirrorRequest(body)))
