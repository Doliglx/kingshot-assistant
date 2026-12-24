"use client"

// Un combat saisi à la main ou lu sur des captures : héros et joiners d'abord, puis troupes et stats.
// Après une lecture, les stats restent masquées tant que le joueur ne demande pas à les vérifier.

import { useEffect, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { HeroAvatar } from "@/components/hero-avatar"
import { TroopIcon } from "@/components/troop-icon"
import { StarPicker } from "@/components/star-picker"
import { Choice, PlayerChoice, playerNumber } from "@/components/battle-run"
import { FrakExport } from "@/components/frak-export"
import type { Captured } from "@/components/report-capture"
import { cn } from "@/lib/utils"
import { CARD_STATS, TROOP_TYPES, otherCamp, type Camp, type StatName, type TroopType } from "@/lib/battle-logic"
import {
  BONUS_FIELDS,
  MANUAL_BATTLES,
  MAX_TG,
  MAX_TIER,
  buildFight,
  emptyFight,
  loadDraft,
  manualHeroes,
  manualJoiners,
  saveDraft,
  swapRoles,
  widgetGaps,
  type BonusField,
  type ManualArmy,
  type ManualFight,
  type ManualProblem,
  type ManualTroop,
} from "@/lib/battle-manual"
import { sidesFromManual } from "@/lib/frak-json"
import { heroByName } from "@/lib/heroes"
import { PETALS, type Roster } from "@/lib/hero-roster"
import { retype, typeChoices, type CaptureInfo } from "@/lib/report-fight"
import type { BattleText } from "@/lib/locales/battle"
import type { BattleLabText } from "@/lib/locales/battle-lab"
import type { BattleReportText } from "@/lib/locales/battle-report"
import type { HeroesText } from "@/lib/locales/heroes"

const selectCls = "h-11 w-full min-w-0 rounded-md border border-border bg-background px-2 text-sm disabled:opacity-50"
const label = "block truncate text-xs text-muted-foreground"
/** Une couleur par stat, pour s'y retrouver d'un coup d'œil. */
const STAT_TINT: Record<StatName, string> = { attack: "text-rose-400", defense: "text-sky-400", lethality: "text-violet-400", health: "text-emerald-400" }
const UNSURE = "border-amber-400 bg-amber-400/10"
/** Le cristal n'a d'effet que sur l'attaque et la défense. */
const BONUS_STATS = (f: BonusField): readonly StatName[] => (f === "crystal" ? ["attack", "defense"] : CARD_STATS)

export function ManualFightForm({
  captured,
  roster,
  canSimulate,
  disabled,
  busy,
  onSubmit,
  onUseId,
  T,
  L,
  R,
  HT,
}: {
  /** Le combat lu sur des captures, ou null pour une saisie (le brouillon gardé est repris). */
  captured: Captured | null
  roster: Roster
  /** Faux sans token : la saisie et le fichier marchent, pas la simulation. */
  canSimulate: boolean
  disabled: boolean
  busy: boolean
  onSubmit: (request: Record<string, unknown>, fight: ManualFight) => void
  onUseId: (mailId: string) => void
  T: BattleText
  L: BattleLabText
  R: BattleReportText
  HT: HeroesText
}) {
  const [fight, setFight] = useState<ManualFight>(captured?.fight ?? emptyFight)
  const [info, setInfo] = useState<CaptureInfo | null>(captured?.info ?? null)
  const [camp, setCamp] = useState<Camp>(captured?.fight.first ?? "attacker")
  const [problems, setProblems] = useState<ManualProblem[]>([])
  const [showStats, setShowStats] = useState(captured === null)
  const [showExport, setShowExport] = useState(false)
  const readyRef = useRef(false)
  const capturedRef = useRef(captured)

  useEffect(() => {
    if (capturedRef.current) saveDraft(capturedRef.current.fight)
    else {
      const draft = loadDraft()
      setFight(draft)
      setCamp(draft.first)
    }
    readyRef.current = true
  }, [])

  const update = (next: ManualFight) => {
    setFight(next)
    setProblems([])
    if (readyRef.current) saveDraft(next)
  }
  const army = fight[camp]
  const setArmy = (patch: Partial<ManualArmy>) => update({ ...fight, [camp]: { ...army, ...patch } })
  /** Un champ corrigé à la main n'est plus à vérifier. */
  const setTroop = (k: TroopType, patch: Partial<ManualTroop>, field?: string) =>
    setArmy({ troops: { ...army.troops, [k]: { ...army.troops[k], ...patch } }, ...(field ? { unsure: army.unsure.filter((x) => x !== `${k}-${field}`) } : {}) })
  /** Choisir un héros reprend ses niveaux dans « Mes héros » s'ils y sont. */
  const setHero = (k: TroopType, hero: string) =>
    setTroop(k, { hero, ...(roster[hero] ? { star: roster[hero].star, widget: String(roster[hero].widget) } : {}) })

  /** Montre ce qui manque, chez le joueur concerné. */
  const showProblems = (list: ManualProblem[]) => {
    setProblems(list)
    setShowStats(true)
    if (list.length > 0 && !list.some((p) => p.camp === camp)) setCamp(list[0].camp)
  }
  const submit = () => {
    const built = buildFight(fight)
    if ("problems" in built) return showProblems(built.problems)
    setProblems([])
    onSubmit(built.request, fight)
  }

  const named = (c: Camp) => R.player(playerNumber(c, fight.first), c)
  const problemText = (p: ManualProblem): string => {
    const P = L.manualProblem
    if (p.kind === "no_troops") return P.no_troops
    if (p.kind === "bonus") return P.bonus(`${R.bonus[p.field]} · ${L.stat[p.stat]}`)
    if (p.kind === "stat") return P.stat(L.statOf(L.stat[p.stat], p.troop))
    if (p.kind === "tier") return P.tier(T.troop[p.troop], MAX_TIER, MAX_TG)
    return P[p.kind](T.troop[p.troop])
  }
  const digits = (v: string, n: number) => v.replace(/\D/g, "").slice(0, n)
  const decimal = (v: string) => v.replace(/[^\d.,]/g, "").slice(0, 9)
  const id = (name: string) => `manual-${camp}-${name}`
  const isUnsure = (field: string) => army.unsure.includes(field)
  const doubts = fight.attacker.unsure.length + fight.defender.unsure.length
  const mark = (field: string) => (isUnsure(field) ? UNSURE : "")
  const caption = (text: string, field: string, tint = "text-muted-foreground") => (
    <span className={cn("block truncate text-xs", tint)}>
      {text}
      {isUnsure(field) && <span className="text-amber-400"> · {R.toCheck}</span>}
    </span>
  )
  const title = (text: string) => <p className="text-xs font-semibold uppercase tracking-wider text-primary">{text}</p>
  const gaps = widgetGaps(fight, camp)
  const widgetsRead = army.widgets ? CARD_STATS.filter((s) => Number(army.widgets![s]) > 0) : []
  const exported = sidesFromManual(fight)

  return (
    <div className="space-y-4 rounded-lg border border-border/50 p-3" data-manual="form">
      {info ? (
        <div className="space-y-3" data-capture="result">
          <div className="space-y-1">
            {title(R.readDone)}
            <p className="text-xs leading-relaxed text-muted-foreground">{info.bonuses ? R.readBonuses : R.readNoBonuses}</p>
            {info.warnings.map((w) => (
              <p key={w} className="text-xs leading-relaxed text-amber-400">
                {R.warning[w]}
              </p>
            ))}
          </div>
          {info.mailId && canSimulate && (
            <div className="space-y-2 rounded-lg border border-border/50 p-2.5">
              <p className="break-all text-sm font-semibold tabular-nums">{R.idFound(info.mailId)}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{R.idHint}</p>
              <Button type="button" variant="outline" disabled={disabled} onClick={() => onUseId(info.mailId!)} className="h-10 w-full">
                {R.idUse}
              </Button>
            </div>
          )}
          {info.players.map((p, i) => {
            if (p.icons.length === 0 || p.icons.length > 2) return null
            const c = i === 0 ? fight.first : otherCamp(fight.first)
            return (
              <div key={i} data-capture={`types-${i + 1}`} className={cn("space-y-2 rounded-lg border p-2.5", p.sure ? "border-border/50" : "border-amber-400/60")}>
                <p className="text-sm font-semibold">{R.typesAsk(named(c))}</p>
                <div className="flex gap-2">
                  {p.icons.map((x, n) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={n} src={x.thumb} alt="" width={55} height={58} className="rounded" />
                  ))}
                </div>
                <Choice
                  options={typeChoices(p).map((types) => ({ key: types.join(), text: types.map((t) => T.troop[TROOP_TYPES[t]]).join(" + ") }))}
                  value={p.types.join()}
                  onChange={(key) => {
                    const next = retype(fight, info, i as 0 | 1, key.split(",").map(Number))
                    setInfo(next.info)
                    update(next.fight)
                  }}
                />
              </div>
            )
          })}
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">{L.manualIntro}</p>
      )}

      <Choice
        label={L.manualBattle}
        options={MANUAL_BATTLES.map((b) => ({ key: b, text: L.manualBattles[b] }))}
        value={fight.battle}
        onChange={(battle) => update({ ...fight, battle })}
      />
      <div className="space-y-1" data-manual="role">
        <Choice
          label={R.roleLabel}
          options={(["attacker", "defender"] as const).map((c) => ({ key: c, text: R.role[c] }))}
          value={fight.first}
          onChange={(c) => {
            if (c === fight.first) return
            // Le joueur affiché reste le même, avec son nouveau rôle.
            setCamp(otherCamp(camp))
            update(swapRoles(fight))
          }}
        />
        {info && !info.roleKnown && <p className="text-xs leading-relaxed text-amber-400">{R.roleCheck}</p>}
      </div>
      <PlayerChoice pick={{ camp, first: fight.first, onChange: setCamp }} text={R.player} />

      <div className="space-y-3">
        <div className="space-y-1">
          {title(R.heroesTitle)}
          {info && <p className="text-xs leading-relaxed text-muted-foreground">{R.heroesHint}</p>}
        </div>
        {TROOP_TYPES.map((k) => {
          const t = army.troops[k]
          const hero = heroByName(t.hero)
          return (
            <div key={`${camp}-${k}`} className="space-y-3 rounded-lg border border-border/50 p-2.5" data-manual={`hero-${k}`}>
              <div className="flex items-end gap-2">
                {hero && <HeroAvatar name={hero.name} size={44} />}
                <label className="min-w-0 flex-1 space-y-1">
                  <span className={label}>
                    {L.manualHero} · {T.troop[k]}
                  </span>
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
        {gaps.map((g) => (
          <p key={g.stat} data-manual="widget-gap" className="text-xs leading-relaxed text-amber-400">
            {R.widgetGap(L.stat[g.stat], String(g.seen), String(g.chosen))}
          </p>
        ))}
      </div>

      {info && (
        <Button
          type="button"
          variant="outline"
          aria-expanded={showStats}
          onClick={() => setShowStats((v) => !v)}
          className={cn("h-auto min-h-11 w-full whitespace-normal", doubts > 0 && !showStats && "border-amber-400/60")}
        >
          {showStats ? R.checkHide : R.checkShow(doubts)}
        </Button>
      )}

      {showStats && (
        <div className="space-y-3" data-manual="stats">
          {title(R.troopsTitle)}
          {doubts > 0 && <p className="text-xs leading-relaxed text-amber-400">{R.checkHint}</p>}
          {TROOP_TYPES.map((k) => {
            const t = army.troops[k]
            return (
              <div key={`${camp}-${k}`} className="space-y-3 rounded-lg border border-border/50 p-2.5" data-manual={k}>
                <div className="flex items-center gap-2">
                  <TroopIcon type={k} tier={Math.ceil(Number(t.tier.replace(",", ".")) || 10)} size={30} />
                  <span className="text-sm font-semibold">{T.troop[k]}</span>
                </div>
                <div className="grid grid-cols-[2fr_1fr_1fr] gap-2">
                  <label className="min-w-0 space-y-1">
                    {caption(L.manualCount, `${k}-count`)}
                    <Input
                      id={id(`${k}-count`)}
                      inputMode="numeric"
                      value={t.count}
                      placeholder="0"
                      onChange={(e) => setTroop(k, { count: digits(e.target.value, 8) }, "count")}
                      className={cn("h-11", mark(`${k}-count`))}
                    />
                  </label>
                  <label className="min-w-0 space-y-1">
                    <span className={label}>{L.manualTier}</span>
                    <Input
                      id={id(`${k}-tier`)}
                      inputMode="decimal"
                      value={t.tier}
                      onChange={(e) => setTroop(k, { tier: decimal(e.target.value).slice(0, 4) }, "tier")}
                      className={cn("h-11 px-1 text-center", mark(`${k}-tier`))}
                    />
                  </label>
                  <label className="min-w-0 space-y-1">
                    <span className={label}>{L.manualTg}</span>
                    <Input
                      id={id(`${k}-tg`)}
                      inputMode="numeric"
                      value={t.tg}
                      onChange={(e) => setTroop(k, { tg: digits(e.target.value, 2) }, "tg")}
                      className={cn("h-11 px-1 text-center", mark(`${k}-tg`))}
                    />
                  </label>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">{L.manualStats}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {CARD_STATS.map((s) => (
                      <label key={s} className="min-w-0 space-y-1">
                        {caption(L.stat[s], `${k}-${s}`, STAT_TINT[s])}
                        <Input
                          id={id(`${k}-${s}`)}
                          inputMode="decimal"
                          value={t.stats[s]}
                          onChange={(e) => setTroop(k, { stats: { ...t.stats, [s]: decimal(e.target.value) } }, s)}
                          className={cn("h-11 min-w-0", mark(`${k}-${s}`))}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}

          {!army.widgets && (
            <div className="space-y-1">
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input id={id("bare")} type="checkbox" checked={army.bare} onChange={(e) => setArmy({ bare: e.target.checked })} className="size-5 shrink-0 accent-primary" />
                {L.manualBare}
              </label>
              <p className="text-xs leading-relaxed text-muted-foreground">{L.manualBareHint}</p>
            </div>
          )}
          <div className="space-y-3 rounded-lg border border-border/50 p-2.5" data-manual="bonus">
            <p className="text-xs leading-relaxed text-muted-foreground">{R.bonusHint}</p>
            {BONUS_FIELDS.filter((f) => f !== "crystal" || camp === "defender").map((f) => (
              <div key={f} className="space-y-1">
                <p className="text-sm font-semibold">{R.bonus[f]}</p>
                <div className="grid grid-cols-2 gap-2">
                  {BONUS_STATS(f).map((s) => (
                    <label key={s} className="min-w-0 space-y-1">
                      {caption(L.stat[s], `${f}-${s}`, STAT_TINT[s])}
                      <Input
                        id={id(`${f}-${s}`)}
                        inputMode="decimal"
                        placeholder="0"
                        value={army[f][s]}
                        onChange={(e) => setArmy({ [f]: { ...army[f], [s]: decimal(e.target.value) }, unsure: army.unsure.filter((x) => x !== `${f}-${s}`) })}
                        className={cn("h-11 min-w-0", mark(`${f}-${s}`))}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
            {widgetsRead.length > 0 && (
              <p className="text-xs leading-relaxed text-muted-foreground">{R.widgetsRead(widgetsRead.map((s) => `${L.stat[s]} +${army.widgets![s]} %`).join(", "))}</p>
            )}
          </div>
          {army.unsure.length > 0 && (
            <Button type="button" variant="outline" onClick={() => setArmy({ unsure: [] })} className="h-auto min-h-11 w-full whitespace-normal">
              {R.allChecked}
            </Button>
          )}
          {!info && (
            <Button type="button" variant="outline" onClick={() => setArmy(structuredClone(fight[otherCamp(camp)]))} className="h-10 w-full">
              {L.manualCopy(named(otherCamp(camp)))}
            </Button>
          )}
        </div>
      )}

      {problems.length > 0 && (
        <div className="space-y-1 text-sm text-destructive" role="alert">
          <p>{L.manualMissing}</p>
          <ul className="list-disc space-y-0.5 pl-5">
            {problems.slice(0, 6).map((p, i) => (
              <li key={i}>
                {named(p.camp)} · {problemText(p)}
              </li>
            ))}
            {problems.length > 6 && <li>+ {problems.length - 6}</li>}
          </ul>
        </div>
      )}
      {doubts > 0 && <p className="text-xs leading-relaxed text-amber-400">{R.doubtsLeft(doubts)}</p>}
      <Button type="button" onClick={submit} disabled={disabled || !canSimulate} className="h-11 w-full">
        {busy ? T.simulating : L.manualSubmit}
      </Button>
      {!canSimulate && <p className="text-xs leading-relaxed text-muted-foreground">{R.needTokenToSimulate}</p>}
      <Button type="button" variant="outline" aria-expanded={showExport} onClick={() => setShowExport((v) => !v)} className="h-11 w-full">
        {showExport ? R.frakClose : R.frakOpen}
      </Button>
      {showExport && (
        <FrakExport
          sides={"sides" in exported ? exported.sides : null}
          onIncomplete={() => "problems" in exported && showProblems(exported.problems)}
          roles={[L.camp[fight.first], L.camp[otherCamp(fight.first)]]}
          R={R}
        />
      )}
    </div>
  )
}
