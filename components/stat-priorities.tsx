"use client"

// Carte « Stats à monter en priorité » : classe les 12 stats d'une armée selon ce qu'elles rapportent.

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { TroopIcon } from "@/components/troop-icon"
import { fmt } from "@/components/screens/parts"
import { PlayerChoice, RunProgress, useBattleRun, type BattleRunner, type PlayerPick } from "@/components/battle-run"
import { STAT_POINTS, canRankStats, estimateStats, rankStats, type StatPriorities } from "@/lib/battle-stats"
import type { BattleText } from "@/lib/locales/battle"
import type { BattleLabText } from "@/lib/locales/battle-lab"
import type { BattleReportText } from "@/lib/locales/battle-report"

export function StatPrioritiesCard({
  mailId,
  request,
  pick,
  runner,
  T,
  L,
  R,
  locale,
}: {
  mailId: string
  request: Record<string, unknown>
  pick: PlayerPick
  runner: BattleRunner
  T: BattleText
  L: BattleLabText
  R: BattleReportText
  locale: string
}) {
  const camp = pick.camp
  const possible = canRankStats(request, camp)
  const { progress, shown, message, run } = useBattleRun<{ done: number; total: number }, StatPriorities>(runner, L.stopped)
  const est = possible ? estimateStats(request, camp) : { quick: 0, deep: 0 }
  const calls = est.quick + est.deep
  const top = shown?.value.rows[0]?.troopsPct ?? 0
  const name = (r: StatPriorities["rows"][number]) => L.statOf(L.stat[r.stat], r.troop)

  return (
    <Card className="gap-3 border-border/50 bg-card py-4" data-card="stats">
      <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{L.statsTitle}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 px-4">
        <p className="text-sm leading-relaxed text-muted-foreground">{L.statsIntro(STAT_POINTS)}</p>
        <PlayerChoice pick={pick} disabled={runner.locked} label={R.tested} text={R.player} />
        {!possible ? (
          <p className="text-sm text-muted-foreground">{R.noStats}</p>
        ) : runner.running ? (
          <RunProgress label={L.statsProgress} done={progress?.done ?? 0} total={progress?.total ?? calls} stop={T.optStop} onStop={runner.onStop} />
        ) : (
          !shown && (
            <div className="space-y-1.5">
              <Button
                type="button"
                disabled={runner.locked}
                onClick={() =>
                  void run(`sim-stats1:${mailId}:${camp}`, (sim, report) =>
                    rankStats(request, camp, { sim, progress: (done, total) => report({ done, total }) })
                  )
                }
                className="h-11 w-full"
              >
                {L.statsStart}
              </Button>
              <p className="text-xs text-muted-foreground">{runner.locked ? L.wait : L.cost(calls, Math.ceil((est.quick * 1.05 + est.deep * 5.1) / 60))}</p>
            </div>
          )
        )}
        {message && <p className="text-sm text-muted-foreground">{message}</p>}
        {shown && (
          <div className="space-y-3" data-stats="result">
            {!shown.value.close ? (
              <p className="text-sm text-destructive">{L.statsNotClose}</p>
            ) : (
              shown.value.rows.length > 1 && (
                <p className="rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm font-semibold">
                  {L.statsTop(name(shown.value.rows[0]).toLowerCase(), name(shown.value.rows[1]).toLowerCase())}
                </p>
              )
            )}
            <div className="space-y-2">
              {shown.value.rows.map((r) => (
                <div key={`${r.troop}-${r.stat}`} data-stats="row" className="flex items-center gap-2">
                  <TroopIcon type={r.troop} tier={10} size={26} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate">{name(r)}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{L.statsUnit(fmt(r.troopsPct, locale, 1))}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${top > 0 ? (r.troopsPct / top) * 100 : 0}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {shown.cached && (
              <p className="text-xs text-muted-foreground">
                {T.bestCached(new Date(shown.at).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" }))}
              </p>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">{L.statsHint(STAT_POINTS)}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
