"use client"

// Saisie d'un combat à la main dans le simulateur, pour un rapport dont l'ID n'est pas lisible.

import { useEffect, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { HeroAvatar } from "@/components/hero-avatar"
import { TroopIcon } from "@/components/troop-icon"
import { StarPicker } from "@/components/star-picker"
import { CAMPS, Choice } from "@/components/battle-run"
import { CARD_STATS, TROOP_TYPES, otherCamp, type Camp, type TroopType } from "@/lib/battle-logic"
import {
  MANUAL_BATTLES,
  MAX_TG,
  MAX_TIER,
  buildFight,
  emptyFight,
  loadDraft,
  manualHeroes,
  manualJoiners,
  saveDraft,
  type ManualArmy,
  type ManualFight,
  type ManualProblem,
  type ManualTroop,
} from "@/lib/battle-manual"
import { heroByName } from "@/lib/heroes"
import { PETALS, type Roster } from "@/lib/hero-roster"
import type { BattleText } from "@/lib/locales/battle"
import type { BattleLabText } from "@/lib/locales/battle-lab"
import type { HeroesText } from "@/lib/locales/heroes"

const selectCls = "h-11 w-full min-w-0 rounded-md border border-border bg-background px-2 text-sm disabled:opacity-50"
const label = "block truncate text-xs text-muted-foreground"

export function ManualFightForm({
  roster,
  disabled,
  busy,
  onSubmit,
  T,
  L,
  HT,
}: {
  roster: Roster
  disabled: boolean
  busy: boolean
  onSubmit: (request: Record<string, unknown>) => void
  T: BattleText
  L: BattleLabText
  HT: HeroesText
}) {
  const [fight, setFight] = useState<ManualFight>(emptyFight)
  const [camp, setCamp] = useState<Camp>("attacker")
  const [problems, setProblems] = useState<ManualProblem[]>([])
  const readyRef = useRef(false)

  useEffect(() => {
    setFight(loadDraft())
    readyRef.current = true
  }, [])

  const update = (next: ManualFight) => {
    setFight(next)
    setProblems([])
    if (readyRef.current) saveDraft(next)
  }
  const army = fight[camp]
  const setArmy = (patch: Partial<ManualArmy>) => update({ ...fight, [camp]: { ...army, ...patch } })
  const setTroop = (k: TroopType, patch: Partial<ManualTroop>) => setArmy({ troops: { ...army.troops, [k]: { ...army.troops[k], ...patch } } })
  /** Choisir un héros reprend ses niveaux dans « Mes héros » s'ils y sont. */
  const setHero = (k: TroopType, hero: string) =>
    setTroop(k, { hero, ...(roster[hero] ? { star: roster[hero].star, widget: String(roster[hero].widget) } : {}) })

  const submit = () => {
    const built = buildFight(fight)
    if ("problems" in built) {
      setProblems(built.problems)
      if (!built.problems.some((p) => p.camp === camp)) setCamp(built.problems[0].camp)
      return
    }
    setProblems([])
    onSubmit(built.request)
  }

  const problemText = (p: ManualProblem): string => {
    const P = L.manualProblem
    if (p.kind === "no_troops" || p.kind === "special") return P[p.kind]
    if (p.kind === "stat") return P.stat(L.statOf(L.stat[p.stat], p.troop))
    if (p.kind === "tier") return P.tier(T.troop[p.troop], MAX_TIER, MAX_TG)
    return P[p.kind](T.troop[p.troop])
  }
  const digits = (v: string, n: number) => v.replace(/\D/g, "").slice(0, n)
  const decimal = (v: string) => v.replace(/[^\d.,]/g, "").slice(0, 9)
  const id = (name: string) => `manual-${camp}-${name}`

  return (
    <div className="space-y-4 rounded-lg border border-border/50 p-3" data-manual="form">
      <p className="text-sm leading-relaxed text-muted-foreground">{L.manualIntro}</p>
      <Choice
        label={L.manualBattle}
        options={MANUAL_BATTLES.map((b) => ({ key: b, text: L.manualBattles[b] }))}
        value={fight.battle}
        onChange={(battle) => update({ ...fight, battle })}
      />
      <Choice options={CAMPS.map((c) => ({ key: c, text: L.camp[c] }))} value={camp} onChange={setCamp} />

      {TROOP_TYPES.map((k) => {
        const t = army.troops[k]
        const hero = heroByName(t.hero)
        return (
          <div key={`${camp}-${k}`} className="space-y-3 rounded-lg border border-border/50 p-2.5" data-manual={k}>
            <div className="flex items-center gap-2">
              <TroopIcon type={k} tier={Number(t.tier) || 10} size={30} />
              <span className="text-sm font-semibold">{T.troop[k]}</span>
            </div>
            <div className="grid grid-cols-[2fr_1fr_1fr] gap-2">
              <label className="min-w-0 space-y-1">
                <span className={label}>{L.manualCount}</span>
                <Input id={id(`${k}-count`)} inputMode="numeric" value={t.count} placeholder="0" onChange={(e) => setTroop(k, { count: digits(e.target.value, 8) })} className="h-11" />
              </label>
              <label className="min-w-0 space-y-1">
                <span className={label}>{L.manualTier}</span>
                <Input id={id(`${k}-tier`)} inputMode="numeric" value={t.tier} onChange={(e) => setTroop(k, { tier: digits(e.target.value, 2) })} className="h-11 px-1 text-center" />
              </label>
              <label className="min-w-0 space-y-1">
                <span className={label}>{L.manualTg}</span>
                <Input id={id(`${k}-tg`)} inputMode="numeric" value={t.tg} onChange={(e) => setTroop(k, { tg: digits(e.target.value, 2) })} className="h-11 px-1 text-center" />
              </label>
            </div>
            <div className="flex items-end gap-2">
              {hero && <HeroAvatar name={hero.name} size={44} />}
              <label className="min-w-0 flex-1 space-y-1">
                <span className={label}>{L.manualHero}</span>
                <select id={id(`${k}-hero`)} value={t.hero} onChange={(e) => setHero(k, e.target.value)} className={selectCls}>
                  <option value="">{L.manualNone}</option>
                  {manualHeroes(k).map((h) => (
                    <option key={h.name} value={h.name}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </label>
              {hero?.widget && (
                <label className="w-16 shrink-0 space-y-1">
                  <span className={label}>{L.manualWidget}</span>
                  <Input id={id(`${k}-widget`)} inputMode="numeric" value={t.widget} onChange={(e) => setTroop(k, { widget: digits(e.target.value, 2) })} className="h-11 px-1 text-center" />
                </label>
              )}
            </div>
            {hero && (
              <StarPicker
                value={t.star}
                onChange={(star) => setTroop(k, { star })}
                label={`${hero.name} ${HT.stars}`}
                lessLabel={`${hero.name} : ${HT.starLess}`}
                moreLabel={`${hero.name} : ${HT.starMore}`}
                valueText={HT.starValue(Math.floor(t.star / PETALS), t.star % PETALS)}
              />
            )}
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">{L.manualStats}</p>
              <div className="grid grid-cols-2 gap-2">
                {CARD_STATS.map((s) => (
                  <label key={s} className="min-w-0 space-y-1">
                    <span className="block truncate text-xs">{L.stat[s]}</span>
                    <Input
                      id={id(`${k}-${s}`)}
                      inputMode="decimal"
                      value={t.stats[s]}
                      onChange={(e) => setTroop(k, { stats: { ...t.stats, [s]: decimal(e.target.value) } })}
                      className="h-11 min-w-0"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )
      })}

      {fight.battle === "rally" && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">{L.manualJoiners}</p>
          <div className="grid grid-cols-2 gap-2">
            {army.joiners.map((j, i) => (
              <span key={i} className="flex min-w-0 items-center gap-1.5">
                {j && <HeroAvatar name={j} size={32} />}
                <select
                  id={id(`joiner-${i + 1}`)}
                  aria-label={L.manualJoiner(i + 1)}
                  value={j}
                  onChange={(e) => setArmy({ joiners: army.joiners.map((x, n) => (n === i ? e.target.value : x)) })}
                  className={selectCls}
                >
                  <option value="">{L.manualNone}</option>
                  {manualJoiners().map((h) => (
                    <option key={h.name} value={h.name}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-1">
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input id={id("bare")} type="checkbox" checked={army.bare} onChange={(e) => setArmy({ bare: e.target.checked })} className="size-5 shrink-0 accent-primary" />
          {L.manualBare}
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground">{L.manualBareHint}</p>
      </div>
      <label className="block space-y-1">
        <span className="text-xs text-muted-foreground">{L.manualSpecial}</span>
        <Input id={id("special")} inputMode="decimal" placeholder="0" value={army.special} onChange={(e) => setArmy({ special: decimal(e.target.value) })} className="h-11" />
        <span className="block text-xs leading-relaxed text-muted-foreground">{L.manualSpecialHint}</span>
      </label>
      <Button type="button" variant="outline" onClick={() => setArmy(structuredClone(fight[otherCamp(camp)]))} className="h-10 w-full">
        {L.manualCopy(L.camp[otherCamp(camp)])}
      </Button>

      {problems.length > 0 && (
        <div className="space-y-1 text-sm text-destructive" role="alert">
          <p>{L.manualMissing}</p>
          <ul className="list-disc space-y-0.5 pl-5">
            {problems.slice(0, 6).map((p, i) => (
              <li key={i}>
                {L.camp[p.camp]} · {problemText(p)}
              </li>
            ))}
            {problems.length > 6 && <li>+ {problems.length - 6}</li>}
          </ul>
        </div>
      )}
      <Button type="button" onClick={submit} disabled={disabled} className="h-11 w-full">
        {busy ? T.simulating : L.manualSubmit}
      </Button>
    </div>
  )
}
