"use client"

// Ce que partagent les analyses du simulateur : lancer une série de simulations au rythme de l'API,
// montrer l'avancement, arrêter, et garder le résultat 24 h.

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { otherCamp, type Camp, type SimResult } from "@/lib/battle-logic"
import { loadResource, peekResource } from "@/lib/jeablist/cache"

const DAY = 24 * 60 * 60 * 1000

/** Ce que le module donne à chaque analyse. */
export interface BattleRunner {
  /** Vrai si une simulation est déjà en cours dans le module. */
  locked: boolean
  running: boolean
  onRunning: (on: boolean) => void
  /** Ouvre une série de simulations et donne la fonction qui les envoie, au rythme de l'API. */
  startRun: () => (body: Record<string, unknown>) => Promise<SimResult>
  onStop: () => void
  errorOf: (e: unknown) => string
}

export interface Kept<R> {
  value: R
  at: number
  cached: boolean
}

/** Le résultat d'une analyse, son avancement et son lancement. */
export function useBattleRun<P, R>(runner: BattleRunner, stopped: string) {
  const [progress, setProgress] = useState<P | null>(null)
  const [shown, setShown] = useState<Kept<R> | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const clear = () => {
    setShown(null)
    setMessage(null)
  }
  const run = async (key: string, job: (sim: ReturnType<BattleRunner["startRun"]>, report: (p: P) => void) => Promise<R>) => {
    if (runner.locked) return
    setMessage(null)
    const kept = peekResource<R>(key)
    if (kept && Date.now() - kept.at < DAY) {
      setShown({ value: kept.value, at: kept.at, cached: true })
      return
    }
    setShown(null)
    setProgress(null)
    runner.onRunning(true)
    try {
      const value = await job(runner.startRun(), setProgress)
      const saved = await loadResource(key, DAY, async () => value, true)
      setShown({ value, at: saved.at ?? Date.now(), cached: false })
    } catch (e) {
      setMessage(e instanceof Error && e.message === "stopped" ? stopped : runner.errorOf(e))
    }
    runner.onRunning(false)
  }
  return { progress, shown, message, clear, run }
}

export function RunProgress({ label, done, total, stop, onStop }: { label: string; done: number; total: number; stop: string; onStop: () => void }) {
  return (
    <div className="space-y-2">
      <p className="text-sm">
        {label} · {done} / {total}
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300"
          style={{ width: `${total > 0 ? Math.min(100, (done / total) * 100) : 0}%` }}
        />
      </div>
      <Button type="button" variant="outline" onClick={onStop} className="h-11 w-full">
        {stop}
      </Button>
    </div>
  )
}

/** Boutons côte à côte, un seul choisi. */
export function Choice<K extends string>({
  options,
  value,
  onChange,
  disabled,
  label,
}: {
  options: readonly { key: K; text: string }[]
  value: K
  onChange: (k: K) => void
  disabled?: boolean
  label?: string
}) {
  return (
    <div className="space-y-1">
      {label && <p className="text-xs text-muted-foreground">{label}</p>}
      <div role="group" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            aria-pressed={value === o.key}
            disabled={disabled}
            onClick={() => onChange(o.key)}
            className={cn(
              "min-h-11 rounded-lg border px-2 py-1.5 text-sm leading-tight disabled:opacity-50",
              value === o.key ? "border-primary/60 bg-primary/10 font-semibold" : "border-border/50 text-muted-foreground"
            )}
          >
            {o.text}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Le numéro d'un camp : le joueur 1 est celui de gauche sur le rapport. */
export const playerNumber = (camp: Camp, first: Camp): 1 | 2 => (camp === first ? 1 : 2)

/** Le joueur testé, choisi une fois pour toutes les cartes du simulateur. */
export interface PlayerPick {
  camp: Camp
  /** Le camp du joueur 1. */
  first: Camp
  onChange: (c: Camp) => void
}

/** « Joueur 1 · Attaquant » / « Joueur 2 · Défenseur ». */
export function PlayerChoice({ pick, disabled, label, text }: { pick: PlayerPick; disabled?: boolean; label?: string; text: (n: 1 | 2, camp: Camp) => string }) {
  return (
    <div data-player={playerNumber(pick.camp, pick.first)}>
      <Choice
        label={label}
        options={[pick.first, otherCamp(pick.first)].map((c) => ({ key: c, text: text(playerNumber(c, pick.first), c) }))}
        value={pick.camp}
        disabled={disabled}
        onChange={pick.onChange}
      />
    </div>
  )
}
