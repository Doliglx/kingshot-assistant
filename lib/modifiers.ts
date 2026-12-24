// Small game formulas shared by the calculators.

/**
 * Real stat after a buff or a debuff, as the game's battle reports compute it
 * (checked on the 24 stat lines of one report, within 0.05).
 *
 * Buff: special bonuses (city, pet, widgets…) add up with each other, then multiply the rest.
 * The stat shown already includes the active ones, so +15 % on top of 27 % already active is
 * worth 1.42 / 1.27 = +11.8 %, not +15 %. `activePct` is the sum of those active bonuses.
 *
 * Debuff (negative modifier): the game divides. −20 % gives 1 / 1.20 = −16.7 %, not −20 %.
 */
export function applyModifier(initialPct: number, modifierPct: number, activePct = 0) {
  const stat = 1 + initialPct / 100
  const active = 1 + Math.max(0, activePct) / 100
  const factor = modifierPct >= 0 ? (active + modifierPct / 100) / active : 1 / (1 - modifierPct / 100)
  const finalStat = (stat * factor - 1) * 100
  return { finalStat, variation: finalStat - initialPct, realPct: (factor - 1) * 100 }
}

/**
 * The game shows a gathering time already reduced by the current speed bonus.
 * Work to do = shown × (1 + current); with more bonus it takes
 * work / (1 + current + added).
 */
export function boostedDuration(shownSec: number, currentPct: number, addedPct: number): number {
  const now = 1 + currentPct / 100
  const next = now + addedPct / 100
  return next > 0 ? (shownSec * now) / next : 0
}
