"use client"

// Le menu du simulateur : le combat chargé, la liste des fonctions, et ce qui tourne en ce moment.

import { ChevronLeft, ChevronRight, FileJson, LoaderCircle, PieChart, RefreshCw, ScrollText, ShieldCheck, Swords, TrendingUp, Trophy, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { HeroAvatar } from "@/components/hero-avatar"
import { SIM_GROUPS, type BattleMenuText, type SimFunction } from "@/lib/locales/battle-menu"

const ICONS: Record<SimFunction, LucideIcon> = {
  fight: ScrollText,
  best: Trophy,
  allround: ShieldCheck,
  stats: TrendingUp,
  duel: Swords,
  mix: PieChart,
  frak: FileJson,
}

/** Le combat chargé, en bref : son origine, les héros des deux camps et le résultat simulé. */
export function FightSummary({
  title,
  players,
  result,
  onChange,
  M,
}: {
  title: string
  players: readonly { name: string; heroes: string[] }[]
  result: string
  onChange: () => void
  M: BattleMenuText
}) {
  return (
    <section className="space-y-3 rounded-xl border border-border/50 bg-card p-4" data-sim="summary">
      <div className="flex items-center justify-between gap-3">
        <h3 className="min-w-0 truncate text-xs font-semibold uppercase tracking-wider text-primary">{title}</h3>
        <Button type="button" variant="outline" size="sm" onClick={onChange} className="h-9 shrink-0" data-sim="change">
          <RefreshCw aria-hidden />
          {M.change}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {players.map((p, i) => (
          <div key={i} className={i === 1 ? "min-w-0 space-y-1.5 text-right" : "min-w-0 space-y-1.5"}>
            <p className="text-xs leading-tight text-muted-foreground">{p.name}</p>
            <div className={i === 1 ? "flex justify-end gap-1" : "flex gap-1"}>
              {p.heroes.map((h) => (
                <HeroAvatar key={h} name={h} size={36} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="text-sm font-semibold tabular-nums">{result}</p>
    </section>
  )
}

/** Toutes les fonctions, rangées par usage. `notes` : ce qu'une ligne a à signaler. */
export function SimMenu({
  running,
  notes,
  onOpen,
  M,
}: {
  running: SimFunction | null
  notes: Partial<Record<SimFunction, { text: string; bad?: boolean }>>
  onOpen: (f: SimFunction) => void
  M: BattleMenuText
}) {
  return (
    <nav className="space-y-4" data-sim="menu">
      {SIM_GROUPS.map((g) => (
        <section key={g.id} className="space-y-2">
          <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{M.groups[g.id]}</h3>
          <div className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/50 bg-card">
            {g.items.map((id) => {
              const Icon = ICONS[id]
              const note = notes[id]
              return (
                <button
                  key={id}
                  type="button"
                  data-open={id}
                  onClick={() => onOpen(id)}
                  className="flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors active:bg-primary/10"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-tight">{M.items[id].name}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{M.items[id].desc}</span>
                    {running === id ? (
                      <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-primary">
                        <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
                        {M.running}
                      </span>
                    ) : (
                      note && <span className={note.bad ? "mt-1 block text-xs font-semibold text-destructive" : "mt-1 block text-xs font-semibold tabular-nums text-primary"}>{note.text}</span>
                    )}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </nav>
  )
}

/** Retour à la liste des fonctions, ou au combat en cours. */
export function BackLink({ text, onClick }: { text: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-sim="back"
      className="-mt-3 flex min-h-11 items-center gap-1 pr-3 text-sm font-semibold text-primary transition active:scale-95"
    >
      <ChevronLeft className="size-5" aria-hidden />
      {text}
    </button>
  )
}

/** Une recherche continue pendant que l'on regarde autre chose : la retrouver, ou l'arrêter. */
export function RunningBar({ name, count, onSee, onStop, stop, M }: { name: string; count: string | null; onSee: () => void; onStop: () => void; stop: string; M: BattleMenuText }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 py-2 pl-3 pr-2" data-sim="running">
      <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
      <p className="min-w-0 flex-1 text-xs leading-snug">
        <span className="font-semibold">{M.runningIs(name)}</span>
        {count && <span className="tabular-nums text-muted-foreground"> · {count}</span>}
      </p>
      <Button type="button" variant="ghost" size="sm" onClick={onSee} className="h-9 shrink-0 px-2.5">
        {M.see}
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={onStop} className="h-9 shrink-0 px-2.5">
        {stop}
      </Button>
    </div>
  )
}
