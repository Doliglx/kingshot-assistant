"use client"

// Carte « Composition passe-partout » : ce qui tient le mieux contre cinq ennemis différents.

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { HeroAvatar, HeroStrip } from "@/components/hero-avatar"
import { TroopIcon } from "@/components/troop-icon"
import { fmt } from "@/components/screens/parts"
import { CAMPS, Choice, RunProgress, useBattleRun, type BattleRunner } from "@/components/battle-run"
import { TROOP_TYPES, hashText, isRally, type Camp, type Mix, type SimCatalog } from "@/lib/battle-logic"
import { canSearchAllRound, estimateAllRound, searchAllRound, type AllRound, type AllRoundOptions, type AllRoundPhase } from "@/lib/battle-allround"
import { heroByName } from "@/lib/heroes"
import type { BattleText } from "@/lib/locales/battle"
import type { BattleLabText } from "@/lib/locales/battle-lab"

const pct = (x: number) => Math.round(x * 100)
/** Infanterie, cavalerie, archers : le même ordre que la répartition. */
const byTroop = (names: string[]) => {
  const rank = (n: string) => TROOP_TYPES.indexOf(heroByName(n)?.troop ?? "archer")
  return [...names].sort((a, b) => rank(a) - rank(b))
}
const ratio = (m: Mix) => TROOP_TYPES.map((k) => pct(m[k])).join(" / ")

export function AllRoundCard({
  mailId,
  request,
  catalog,
  options,
  optionsKey,
  runner,
  T,
  L,
  locale,
}: {
  mailId: string
  request: Record<string, unknown>
  catalog: SimCatalog
  /** Null si les options de la recherche ne sont pas valables. */
  options: AllRoundOptions | null
  /** Ce qui, dans les options, change le résultat. */
  optionsKey: unknown
  runner: BattleRunner
  T: BattleText
  L: BattleLabText
  locale: string
}) {
  const [camp, setCamp] = useState<Camp>("attacker")
  const { progress, shown, message, clear, run } = useBattleRun<{ phase: AllRoundPhase; done: number; total: number }, AllRound>(runner, L.stopped)
  const possible = canSearchAllRound(request)
  const est = possible && options ? estimateAllRound(request, camp, catalog, options) : null
  const total = est ? est.quick + est.deep : 0
  const key = `sim-all1:${mailId}:${camp}:${hashText(JSON.stringify(optionsKey))}`
  // Un résultat affiché ne vaut que pour les options avec lesquelles il a été calculé.
  const [shownKey, setShownKey] = useState<string | null>(null)
  const result = shown && shownKey === key ? shown : null

  return (
    <Card className="gap-3 border-border/50 bg-card py-4" data-card="allround">
      <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{L.allTitle}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 px-4">
        <p className="text-sm leading-relaxed text-muted-foreground">{L.allIntro}</p>
        {!possible ? (
          <p className="text-sm text-muted-foreground">{L.allUnavailable}</p>
        ) : (
          <>
            <Choice
              options={CAMPS.map((c) => ({ key: c, text: L.allCamp[c] }))}
              value={camp}
              disabled={runner.locked}
              onChange={(c) => {
                setCamp(c)
                clear()
              }}
            />
            {runner.running ? (
              <RunProgress
                label={L.allPhase[progress?.phase ?? "stats"]}
                done={progress?.done ?? 0}
                total={progress?.total ?? total}
                stop={T.optStop}
                onStop={runner.onStop}
              />
            ) : (
              !result && (
                <div className="space-y-1.5">
                  <Button
                    type="button"
                    disabled={runner.locked || !options}
                    onClick={() => {
                      if (!options) return
                      setShownKey(key)
                      void run(key, (sim, report) =>
                        searchAllRound(request, camp, catalog, options, { sim, progress: (phase, done, t) => report({ phase, done, total: t }) })
                      )
                    }}
                    className="h-11 w-full"
                  >
                    {L.allStart}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    {runner.locked ? L.wait : est ? L.cost(total, Math.max(1, Math.ceil((est.quick * 1.05 + est.deep * 5.1) / 60))) : ""}
                  </p>
                </div>
              )
            )}
            {message && <p className="text-sm text-muted-foreground">{message}</p>}
            {result && <AllRoundView all={result.value} rally={isRally(request)} T={T} L={L} locale={locale} keptAt={result.cached ? result.at : null} />}
          </>
        )}
      </CardContent>
    </Card>
  )
}

function AllRoundView({ all, rally, T, L, locale, keptAt }: { all: AllRound; rally: boolean; T: BattleText; L: BattleLabText; locale: string; keptAt: number | null }) {
  const win = (x: number) => `${fmt(x, locale, 0)} %`
  const worst = Math.min(...all.enemies.map((e) => e.best))
  const title = (text: string) => <p className="text-xs font-semibold uppercase tracking-wider text-primary">{text}</p>
  return (
    <div className="space-y-4" data-all="result">
      <div className="space-y-2">
        {title(T.bestRatio)}
        <p className="text-3xl font-black tabular-nums">{ratio(all.mix)}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {TROOP_TYPES.filter((k) => all.mix[k] > 0).map((k) => (
            <span key={k} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <TroopIcon type={k} tier={10} size={22} />
              {T.troop[k]} {pct(all.mix[k])} %
            </span>
          ))}
        </div>
      </div>
      <div className="space-y-2 border-t border-border/50 pt-3">
        {title(T.rallyHeroes)}
        <HeroStrip names={byTroop(all.heroes)} skills="all" />
      </div>
      {rally && all.joiners.length > 0 && (
        <div className="space-y-2 border-t border-border/50 pt-3">
          {title(T.duelJoiners)}
          <HeroStrip names={all.joiners.slice(0, 4).map((j) => j.hero)} skills="joiner" />
        </div>
      )}
      <div className="space-y-1.5 rounded-lg border border-primary/40 bg-primary/5 p-3" data-all="summary">
        <p className="flex justify-between gap-3 text-sm">
          <span className="text-muted-foreground">{L.allAverage}</span>
          <span className="font-semibold tabular-nums">{win(all.best)}</span>
        </p>
        <p className="flex justify-between gap-3 text-sm">
          <span className="text-muted-foreground">{L.allWorst}</span>
          <span className="font-semibold tabular-nums">{win(worst)}</span>
        </p>
        <p className="text-sm leading-relaxed">{all.same ? L.allSame : L.allVersus(win(all.now))}</p>
        {all.troopsPct !== null && all.troopsPct >= 0.5 && (
          <p className="text-sm font-semibold leading-relaxed">{L.allTroops(fmt(all.troopsPct, locale, 0))}</p>
        )}
      </div>
      <div className="space-y-2">
        {title(L.allEnemies[all.camp])}
        <p className="text-xs leading-relaxed text-muted-foreground">{L.allEnemiesHint}</p>
        {all.enemies.map((e, i) => (
          <div key={i} data-all="enemy" className="flex items-center gap-2 rounded-lg border border-border/50 p-2">
            <div className="flex -space-x-2">
              {byTroop(e.heroes).map((n) => (
                <HeroAvatar key={n} name={n} size={30} className="ring-2 ring-card" />
              ))}
            </div>
            <div className="min-w-0 flex-1 text-xs leading-tight">
              <p className="font-semibold tabular-nums">{ratio(e.mix)}</p>
              <p className="truncate text-muted-foreground">{byTroop(e.heroes).join(" · ")}</p>
              {!e.close && <p className="text-muted-foreground">{L.allNotClose}</p>}
            </div>
            <div className="shrink-0 text-right leading-tight">
              <p className="text-sm font-semibold tabular-nums">{win(e.best)}</p>
              {!all.same && (
                <p className="text-xs tabular-nums text-muted-foreground">
                  {L.allNow} {win(e.now)}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
      {keptAt !== null && (
        <p className="text-xs text-muted-foreground">
          {T.bestCached(new Date(keptAt).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" }))}
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">{L.allCaveat}</p>
    </div>
  )
}
