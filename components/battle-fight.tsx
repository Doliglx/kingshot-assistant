"use client"

// Page « Résultat et armées » : joiners inutiles, combat réel et simulé, troupes des deux camps.

import type { ReactNode } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { HeroAvatar } from "@/components/hero-avatar"
import { TroopIcon } from "@/components/troop-icon"
import { fmt } from "@/components/screens/parts"
import { TROOP_TYPES, otherCamp, sideTotals, totalOf, troopRows, type Camp, type TroopType } from "@/lib/battle-logic"
import type { joinerAlerts } from "@/lib/battle-alerts"
import type { BattleLabText } from "@/lib/locales/battle-lab"

export type JoinerAlert = ReturnType<typeof joinerAlerts>[number]

const pct = (x: number) => Math.round(x * 100)

/** Les joiners qui n'apportent rien, et pourquoi. */
export function AlertsCard({ alerts, nameOf, L }: { alerts: JoinerAlert[]; nameOf: (c: Camp) => string; L: BattleLabText }) {
  return (
    <Card className="gap-3 border-destructive/50 bg-card py-4" data-card="alerts">
      <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-destructive">{L.alertTitle}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        {alerts.map((a, i) => (
          <div key={i} data-alert={`${a.camp}-${a.hero}`} className="flex items-start gap-3">
            <HeroAvatar name={a.hero} size={36} />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold">
                {nameOf(a.camp)} · {L.alertLost(a.lost)}
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">{alertText(a, L)}</p>
            </div>
          </div>
        ))}
        <p className="text-xs leading-relaxed text-muted-foreground">{L.alertNote}</p>
      </CardContent>
    </Card>
  )
}

function alertText(a: JoinerAlert, L: BattleLabText): string {
  if (a.kind === "useless") return L.alertUseless(a.hero, a.skill)
  return a.leader ? L.alertLeader(a.hero, a.skill) : L.alertDuplicate(a.hero, a.skill)
}

/** Le résultat (`children`), puis les troupes des deux camps, le joueur 1 d'abord. */
export function FightCard({
  title,
  request,
  first,
  troopsTitle,
  labels,
  locale,
  children,
}: {
  title: string
  request: Record<string, unknown>
  first: Camp
  troopsTitle: (c: Camp) => string
  labels: Record<TroopType, string>
  locale: string
  children: ReactNode
}) {
  return (
    <Card className="gap-3 border-border/50 bg-card py-4" data-card="fight">
      <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 px-4">
        {children}
        {[first, otherCamp(first)].map((c) => (
          <div key={c} className="space-y-2 border-t border-border/50 pt-3">
            <ArmyBlock request={request} side={c} title={troopsTitle(c)} labels={labels} locale={locale} />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

/** Les troupes d'un camp : une icône par type (au plus haut tier), puis le détail tier / TG. */
function ArmyBlock({
  request,
  side,
  title,
  labels,
  locale,
}: {
  request: Record<string, unknown>
  side: "attacker" | "defender"
  title: string
  labels: Record<TroopType, string>
  locale: string
}) {
  const totals = sideTotals(request, side)
  const sum = totalOf(totals)
  const types = TROOP_TYPES.filter((k) => totals[k] > 0)
  if (types.length === 0) return null
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">{title}</p>
      {types.map((k) => {
        const rows = troopRows(request, side, k)
        return (
          <div key={k} className="rounded-lg border border-border/50 p-2" data-army={`${side}-${k}`}>
            <div className="flex items-center gap-2">
              <TroopIcon type={k} tier={rows[0]?.tier ?? 10} size={36} />
              <span className="flex-1 text-sm font-semibold">{labels[k]}</span>
              <span className="text-sm font-semibold tabular-nums">
                {fmt(totals[k], locale)} · {sum > 0 ? pct(totals[k] / sum) : 0} %
              </span>
            </div>
            <div className="mt-1 space-y-0.5 pl-11">
              {rows.map((r, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <TroopIcon type={k} tier={r.tier} size={20} />
                  <span className="flex-1">
                    T{r.tier} · TG{r.tg}
                  </span>
                  <span className="tabular-nums">{fmt(r.count, locale)}</span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={strong ? "text-base font-black" : "font-semibold tabular-nums"}>{value}</span>
    </div>
  )
}
