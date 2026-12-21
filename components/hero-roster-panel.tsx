"use client"

// Réglages → « Mes héros » : héros possédés, étoiles et niveau d'arme (utilisés par le simulateur de combat).

import { useEffect, useRef, useState } from "react"
import { Shield } from "lucide-react"
import { cn } from "@/lib/utils"
import { Panel } from "@/components/screens/parts"
import { HeroAvatar } from "@/components/hero-avatar"
import { HeroSkills } from "@/components/skill-icon"
import { useSettings } from "@/components/app-settings"
import { HEROES_TEXT } from "@/lib/locales/heroes"
import { MAX_STAR, MAX_WIDGET, ROSTER_EVENT, SORTED_HEROES, loadRoster, ownedCount, saveRoster, type Roster } from "@/lib/hero-roster"
import { takeSettingsSection } from "@/lib/nav-intent"

const numCls =
  "h-9 w-14 rounded-md border border-border/50 bg-input px-1 text-center text-sm tabular-nums text-foreground"

/** Liste des héros possédés, gardée à jour quand elle change ailleurs. */
export function useRoster(): Roster {
  const [roster, setRoster] = useState<Roster>({})
  useEffect(() => {
    const sync = () => setRoster(loadRoster())
    sync()
    window.addEventListener(ROSTER_EVENT, sync)
    window.addEventListener("storage", sync)
    return () => {
      window.removeEventListener(ROSTER_EVENT, sync)
      window.removeEventListener("storage", sync)
    }
  }, [])
  return roster
}

export function HeroRosterPanel() {
  const { lang } = useSettings()
  const H = HEROES_TEXT[lang]
  const [roster, setRoster] = useState<Roster>({})
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setRoster(loadRoster())
    // Arrivée depuis le simulateur : la section s'ouvre et vient à l'écran.
    if (takeSettingsSection() === "heroes") {
      setOpen(true)
      setTimeout(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120)
    }
  }, [])

  const update = (next: Roster) => {
    setRoster(next)
    saveRoster(next)
  }

  const toggle = (name: string, hasWidget: boolean) => {
    const next = { ...roster }
    if (next[name]) delete next[name]
    else next[name] = { star: MAX_STAR, widget: hasWidget ? MAX_WIDGET : 0 }
    update(next)
  }

  const setLevel = (name: string, field: "star" | "widget", raw: string, max: number) => {
    const digits = raw.replace(/\D/g, "").slice(0, 2)
    const n = digits === "" ? 0 : Math.min(max, Number(digits))
    update({ ...roster, [name]: { ...roster[name], [field]: n } })
  }

  const generations = [...new Set(SORTED_HEROES.map((h) => h.generation))]
  const count = ownedCount(roster)

  return (
    <div ref={ref} id="settings-heroes" className="scroll-mt-4">
      <Panel
        title={H.title}
        icon={Shield}
        note={open ? H.note : null}
        action={
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="h-9 rounded-lg border border-border/50 px-3 text-sm transition hover:border-primary/40 active:scale-95"
          >
            {open ? H.close : H.edit}
          </button>
        }
      >
        <div className="flex items-center gap-2">
          <div className="flex -space-x-2">
            {Object.keys(roster)
              .slice(0, 6)
              .map((n) => (
                <HeroAvatar key={n} name={n} size={28} className="ring-2 ring-card" />
              ))}
          </div>
          <p className="text-sm text-muted-foreground">{H.count(count)}</p>
        </div>

        {open && (
          <div className="space-y-4">
            {generations.map((g) => (
              <div key={g} className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{H.generation(g)}</p>
                {SORTED_HEROES.filter((h) => h.generation === g).map((h) => {
                  const lv = roster[h.name]
                  return (
                    <div
                      key={h.name}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-2",
                        lv ? "border-primary/40 bg-primary/5" : "border-border/50"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => toggle(h.name, !!h.widget)}
                        aria-pressed={!!lv}
                        aria-label={`${h.name} : ${lv ? H.owned : H.notOwned}`}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <HeroAvatar name={h.name} size={44} className={lv ? "" : "opacity-40 grayscale"} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{h.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {H.troop[h.troop]} · {h.widget ? H.widgetScope(h.widget.scope, h.widget.stat) : H.noWidget}
                          </span>
                          <HeroSkills name={h.name} size={18} className={cn("mt-1 justify-start", lv ? "" : "opacity-50")} />
                        </span>
                      </button>
                      {lv && (
                        <div className="flex shrink-0 gap-2">
                          <label className="flex flex-col items-center gap-0.5">
                            <span className="text-[10px] uppercase text-muted-foreground">{H.stars}</span>
                            <input
                              inputMode="numeric"
                              aria-label={`${h.name} ${H.stars}`}
                              value={String(lv.star)}
                              onChange={(e) => setLevel(h.name, "star", e.target.value, MAX_STAR)}
                              className={numCls}
                            />
                          </label>
                          {h.widget && (
                            <label className="flex flex-col items-center gap-0.5">
                              <span className="text-[10px] uppercase text-muted-foreground">{H.widget}</span>
                              <input
                                inputMode="numeric"
                                aria-label={`${h.name} ${H.widget}`}
                                value={String(lv.widget)}
                                onChange={(e) => setLevel(h.name, "widget", e.target.value, MAX_WIDGET)}
                                className={numCls}
                              />
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
            {count > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(H.clearConfirm)) update({})
                }}
                className="h-10 w-full rounded-lg border border-border/50 text-sm text-muted-foreground transition hover:border-destructive/50 active:scale-95"
              >
                {H.clear}
              </button>
            )}
          </div>
        )}
      </Panel>
    </div>
  )
}
