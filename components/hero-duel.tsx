"use client"

// Carte « Comparer deux héros » du simulateur : même place de leader, même équipement, mêmes
// troupes ; seuls le héros et, au choix, les joiners changent.

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { HeroAvatar, HeroStrip } from "@/components/hero-avatar"
import { TroopIcon } from "@/components/troop-icon"
import { fmt } from "@/components/screens/parts"
import { cn } from "@/lib/utils"
import { hashText, heroName, isRally, leaderHeroes, type CatalogHero, type SimCatalog, type SimResult, type TroopType } from "@/lib/battle-logic"
import {
  compareHeroes,
  duelHeroes,
  duelTypes,
  duelVerdict,
  estimateDuel,
  slotOf,
  type DuelOptions,
  type DuelPhase,
  type DuelResult,
  type DuelVerdict,
} from "@/lib/battle-duel"
import type { Roster } from "@/lib/hero-roster"
import type { BattleText } from "@/lib/locales/battle"
import { loadResource, peekResource } from "@/lib/jeablist/cache"

const DAY = 24 * 60 * 60 * 1000
const pct = (x: number) => Math.round(x * 100)

export function HeroDuel({
  mailId,
  request,
  catalog,
  roster,
  joinerPool,
  joinerLevel,
  T,
  locale,
  locked,
  running,
  onRunning,
  startRun,
  onStop,
  errorOf,
}: {
  mailId: string
  request: Record<string, unknown>
  catalog: SimCatalog
  roster: Roster
  joinerPool: readonly CatalogHero[]
  joinerLevel: number
  T: BattleText
  locale: string
  /** Vrai si une simulation est déjà en cours dans le module. */
  locked: boolean
  running: boolean
  onRunning: (on: boolean) => void
  /** Ouvre une série de simulations et donne la fonction qui les envoie, au rythme de l'API. */
  startRun: () => (body: Record<string, unknown>) => Promise<SimResult>
  onStop: () => void
  errorOf: (e: unknown) => string
}) {
  const types = duelTypes(request, catalog)
  const rally = isRally(request)
  const [troopIn, setTroop] = useState<TroopType | null>(null)
  const [aIn, setA] = useState<string | null>(null)
  const [bIn, setB] = useState<string | null>(null)
  const [mine, setMine] = useState(false)
  const [bestJoiners, setBestJoiners] = useState(false)
  const [progress, setProgress] = useState<{ phase: DuelPhase; done: number; total: number } | null>(null)
  const [shown, setShown] = useState<{ duel: DuelResult; at: number; cached: boolean } | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const troop = troopIn ?? (types.includes("cavalry") ? "cavalry" : types[0])
  if (!troop) return null
  const heroes = duelHeroes(request, catalog, troop)
  if (heroes.length < 2) return null
  const inReport = heroName(leaderHeroes(request)[slotOf(request, catalog, troop)])
  const a = aIn ?? inReport
  const b = bIn && bIn !== a ? bIn : [...heroes].reverse().find((h) => h.name !== a)!.name
  const canMine = !!roster[a] || !!roster[b]
  const useMine = mine && canMine

  const opts: DuelOptions = {
    levelsOf: (name) => (useMine && roster[name] ? roster[name] : {}),
    bestJoiners: rally && bestJoiners,
    joinerPool,
    joinerLevel,
  }
  const est = estimateDuel(request, catalog, troop, opts)
  const minutes = Math.max(1, Math.ceil((est.quick * 1.05 + est.deep * 5.1) / 60))

  const change = (set: () => void) => {
    set()
    setShown(null)
    setMessage(null)
  }

  const run = async () => {
    if (locked) return
    const key = `sim-duel1:${mailId}:${hashText(
      JSON.stringify({
        a,
        b,
        levels: useMine ? [roster[a] ?? null, roster[b] ?? null] : null,
        joiners: opts.bestJoiners ? [joinerLevel, joinerPool.map((h) => h.name)] : null,
      })
    )}`
    setMessage(null)
    const kept = peekResource<DuelResult>(key)
    if (kept && Date.now() - kept.at < DAY) {
      setShown({ duel: kept.value, at: kept.at, cached: true })
      return
    }
    setShown(null)
    setProgress(null)
    onRunning(true)
    try {
      const duel = await compareHeroes(request, catalog, troop, a, b, opts, {
        sim: startRun(),
        progress: (phase, done, total) => setProgress({ phase, done, total }),
      })
      const saved = await loadResource(key, DAY, async () => duel, true)
      setShown({ duel, at: saved.at ?? Date.now(), cached: false })
    } catch (e) {
      setMessage(e instanceof Error && e.message === "stopped" ? T.duelStopped : errorOf(e))
    }
    onRunning(false)
  }

  const heroSelect = (id: string, label: string, value: string, list: CatalogHero[], set: (v: string) => void) => (
    <label className="min-w-0 space-y-1">
      <span className="block truncate text-xs text-muted-foreground">{T.duelHero(label, heroes.find((h) => h.name === value)?.generation ?? 1)}</span>
      <span className="flex items-center gap-2">
        <HeroAvatar name={value} size={40} />
        <select
          id={id}
          value={value}
          disabled={locked}
          onChange={(e) => change(() => set(e.target.value))}
          className="h-11 w-full min-w-0 rounded-md border border-border bg-background px-2 text-sm"
        >
          {list.map((h) => (
            <option key={h.name} value={h.name}>
              {h.name}
            </option>
          ))}
        </select>
      </span>
    </label>
  )

  const choice = (label: string, value: boolean, set: (v: boolean) => void, off: string, on: string) => (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        {[false, true].map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={value === v}
            disabled={locked}
            onClick={() => change(() => set(v))}
            className={cn(
              "min-h-11 rounded-lg border px-2 py-1.5 text-sm leading-tight disabled:opacity-50",
              value === v ? "border-primary/60 bg-primary/10 font-semibold" : "border-border/50 text-muted-foreground"
            )}
          >
            {v ? on : off}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <Card className="gap-3 border-border/50 bg-card py-4" data-card="duel">
      <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{T.duelTitle}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 px-4">
        <p className="text-sm leading-relaxed text-muted-foreground">{T.duelIntro}</p>

        {types.length > 1 && (
          <div className="flex gap-2">
            {types.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={troop === k}
                disabled={locked}
                onClick={() =>
                  change(() => {
                    setTroop(k)
                    setA(null)
                    setB(null)
                  })
                }
                className={cn(
                  "flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border px-1 text-xs disabled:opacity-50",
                  troop === k ? "border-primary/60 bg-primary/10 font-semibold" : "border-border/50 text-muted-foreground"
                )}
              >
                <TroopIcon type={k} tier={10} size={22} />
                {T.troop[k]}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {heroSelect("duel-a", T.duelFirst, a, heroes, setA)}
          {heroSelect("duel-b", T.duelSecond, b, heroes.filter((h) => h.name !== a), setB)}
        </div>
        {rally && choice(T.duelJoiners, bestJoiners, setBestJoiners, T.duelJoinersReport, T.duelJoinersBest)}
        {canMine && choice(T.duelLevels, useMine, setMine, T.duelLevelsSame, T.duelLevelsMine)}

        {running ? (
          <div className="space-y-2">
            <p className="text-sm">
              {T.duelPhase[progress?.phase ?? "stats"]} · {T.optProgress(progress?.done ?? 0, progress?.total ?? est.quick + est.deep)}
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${progress && progress.total > 0 ? Math.min(100, (progress.done / progress.total) * 100) : 0}%` }}
              />
            </div>
            <Button type="button" variant="outline" onClick={onStop} className="h-11 w-full">
              {T.optStop}
            </Button>
          </div>
        ) : (
          // La même comparaison donne toujours le même résultat : pas de bouton tant qu'il est affiché.
          !shown && (
            <div className="space-y-1.5">
              <Button type="button" onClick={() => void run()} disabled={locked} className="h-11 w-full">
                {T.duelStart}
              </Button>
              <p className="text-xs text-muted-foreground">{locked ? T.duelWait : T.duelCost(est.quick + est.deep, minutes)}</p>
            </div>
          )
        )}
        {message && <p className="text-sm text-muted-foreground">{message}</p>}
        {shown && <DuelView duel={shown.duel} T={T} locale={locale} keptAt={shown.cached ? shown.at : null} />}
      </CardContent>
    </Card>
  )
}

function DuelView({ duel, T, locale, keptAt }: { duel: DuelResult; T: BattleText; locale: string; keptAt: number | null }) {
  const name = { a: duel.a, b: duel.b }
  const verdicts = duel.rows.map((r) => duelVerdict(r.a, r.b))
  const type = T.troop[duel.troop].toLowerCase()
  const shares = (v: DuelVerdict) => duel.rows.filter((_, i) => verdicts[i] === v).map((r) => `${pct(r.share)} %`).join(", ")
  const only = verdicts.length > 0 && verdicts.every((v) => v === verdicts[0]) ? verdicts[0] : null
  const doubled = (["a", "b"] as const).filter((k) => (duel.report[k].notStacking ?? []).length > 0)

  return (
    <div className="space-y-4">
      {verdicts.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-primary/40 bg-primary/5 p-3" data-duel="summary">
          {only === "tie" && <p className="text-sm font-semibold">{T.duelAllTie}</p>}
          {(only === "a" || only === "b") && <p className="text-sm font-semibold">{T.duelAll(name[only])}</p>}
          {only === null && (
            <>
              <p className="text-sm font-semibold">{T.duelDepends(type)}</p>
              {(["a", "b", "tie"] as const)
                .filter((v) => shares(v) !== "")
                .map((v) => (
                  <p key={v} className="flex justify-between gap-3 text-sm">
                    <span className="text-muted-foreground">{v === "tie" ? T.duelTie : name[v]}</span>
                    <span className="font-semibold tabular-nums">{shares(v)}</span>
                  </p>
                ))}
            </>
          )}
        </div>
      )}

      {duel.rows.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.duelRows(type)}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">{T.duelRowsHint}</p>
          {duel.rows.map((r, i) => (
            <Fight key={r.share} title={`${pct(r.share)} %`} a={r.a} b={r.b} name={name} verdict={verdicts[i]} T={T} locale={locale} note={r.close ? null : T.duelNotClose} />
          ))}
        </div>
      )}

      <div className="space-y-2 border-t border-border/50 pt-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.duelReport}</p>
        <Fight title={`${pct(duel.report.share)} %`} a={duel.report.a} b={duel.report.b} name={name} verdict={duelVerdict(duel.report.a, duel.report.b)} T={T} locale={locale} note={null} />
      </div>

      {duel.rally && (
        <div className="space-y-2 border-t border-border/50 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.duelJoiners} · {duel.joiners.best ? T.duelJoinersBest : T.duelJoinersReport}</p>
          {duel.joiners.best ? (
            (["a", "b"] as const).map((k) => (
              <div key={k} className="space-y-1" data-duel={`joiners-${k}`}>
                <p className="text-xs text-muted-foreground">{T.duelWith(name[k])}</p>
                <HeroStrip names={duel.joiners[k].map((j) => j.hero)} size={36} />
              </div>
            ))
          ) : (
            <HeroStrip names={duel.joiners.a.map((j) => j.hero)} size={36} />
          )}
          {doubled.map((k) => (
            <p key={k} className="text-sm leading-relaxed text-destructive">
              {T.duelDouble(name[k], (duel.report[k].notStacking ?? []).join(", "))}
            </p>
          ))}
        </div>
      )}

      {keptAt !== null && (
        <p className="text-xs text-muted-foreground">
          {T.bestCached(new Date(keptAt).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" }))}
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">{duel.ownStats ? T.duelCaveat : T.duelCaveatNoStats}</p>
    </div>
  )
}

/** Un duel : chances de victoire et pertes infligées de chaque héros, le meilleur mis en avant. */
function Fight({
  title,
  a,
  b,
  name,
  verdict,
  T,
  locale,
  note,
}: {
  title: string
  a: SimResult
  b: SimResult
  name: { a: string; b: string }
  verdict: DuelVerdict
  T: BattleText
  locale: string
  note: string | null
}) {
  return (
    <div className="rounded-lg border border-border/50 p-2" data-duel="row">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-black tabular-nums">{title}</span>
        <span className="text-xs text-muted-foreground">{verdict === "tie" ? T.duelTie : T.duelBetter(name[verdict])}</span>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {(["a", "b"] as const).map((k) => {
          const r = k === "a" ? a : b
          return (
            <div key={k} className={cn("flex items-center gap-2 rounded-md border p-1.5", verdict === k ? "border-primary/60 bg-primary/10" : "border-transparent")}>
              <HeroAvatar name={name[k]} size={32} />
              <div className="min-w-0 text-xs leading-tight">
                <p className="text-sm font-semibold tabular-nums">{fmt(r.win.attacker, locale, 1)} %</p>
                {r.defenderLost !== null && (
                  <p className="tabular-nums text-muted-foreground">
                    {fmt(Math.round(r.defenderLost), locale)}
                  </p>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}
