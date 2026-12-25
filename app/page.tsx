"use client"

// Shell de l'application : barre d'onglets (accueil, calendrier, modules, localiser, réglages),
// et ouverture d'un module par-dessus l'écran courant.

import { useCallback, useEffect, useRef, useState } from "react"
import { Capacitor } from "@capacitor/core"
import { App as CapacitorApp } from "@capacitor/app"
import {
  ArrowLeft,
  Dices,
  Crosshair,
  MessageSquareText,
  MousePointerClick,
  Package,
  Swords,
  Target,
  Timer,
  TrendingUp,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useSettings } from "@/components/app-settings"
import { TabBar, type Tab } from "@/components/tab-bar"
import { HomeScreen } from "@/components/screens/home-screen"
import { CalendarScreen } from "@/components/screens/calendar-screen"
import { ModulesScreen } from "@/components/screens/modules-screen"
import { SettingsScreen } from "@/components/screens/settings-screen"
import { TrackerScreen } from "@/components/screens/tracker-screen"
import { ResourceCalculator } from "@/components/resource-calculator"
import { Frakinator } from "@/components/frakinator"
import { RatioCalculator } from "@/components/ratio-calculator"
import { BuffDebuffCalculator } from "@/components/buff-debuff-calculator"
import { GatherTimeCalculator } from "@/components/gather-time-calculator"
import { RallyTiming } from "@/components/rally-timing"
import { AutoClicker } from "@/components/auto-clicker"
import { TextArtModule } from "@/components/text-art"
import { BattleSimModule } from "@/components/battle-sim"
import { OPEN_SETTINGS_EVENT } from "@/lib/nav-intent"
import type { TileDef } from "@/components/module-grid"
import { DevBadge, NewBadge } from "@/components/badges"
import { handleBack } from "@/lib/back-stack"
import type { ModuleId } from "@/lib/module-order"

const MODULES: {
  id: ModuleId
  icon: LucideIcon
  /** "dev": still being tested. "new": just arrived. */
  badge?: "dev" | "new"
  Component: React.ComponentType
}[] = [
  { id: "rss", icon: Package, Component: ResourceCalculator },
  { id: "fraki", icon: Swords, Component: Frakinator },
  { id: "ratio", icon: Target, Component: RatioCalculator },
  { id: "buff", icon: TrendingUp, Component: BuffDebuffCalculator },
  { id: "gather", icon: Timer, Component: GatherTimeCalculator },
  { id: "rally", icon: Crosshair, badge: "dev", Component: RallyTiming },
  { id: "clicker", icon: MousePointerClick, badge: "dev", Component: AutoClicker },
  { id: "textart", icon: MessageSquareText, badge: "new", Component: TextArtModule },
  { id: "battle", icon: Dices, badge: "new", Component: BattleSimModule },
]

const Badge = ({ kind, className }: { kind?: "dev" | "new"; className?: string }) =>
  kind === "dev" ? <DevBadge className={className} /> : kind === "new" ? <NewBadge className={className} /> : null

const EXIT_MS = 220

export default function KingshotAssistant() {
  const { t, ready, favorites } = useSettings()
  const [tab, setTab] = useState<Tab>("home")
  const [active, setActive] = useState<ModuleId | null>(null)
  const [closing, setClosing] = useState(false)
  const [origin, setOrigin] = useState("50% 50%")
  const [reordering, setReordering] = useState(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const open = useCallback((id: string, el: HTMLElement) => {
    // The module grows out of the tile that was tapped.
    const r = el.getBoundingClientRect()
    setOrigin(`${r.left + r.width / 2}px ${r.top + r.height / 2}px`)
    setClosing(false)
    setActive(id as ModuleId)
  }, [])

  const close = useCallback(() => {
    if (closeTimer.current) return
    setClosing(true)
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null
      setActive(null)
      setClosing(false)
    }, EXIT_MS)
  }, [])

  // Retour (bouton Android ou Échap) : écran ouvert dans un module → module → accueil → sortie de l'application.
  const stateRef = useRef({ active, tab })
  stateRef.current = { active, tab }

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const sub = CapacitorApp.addListener("backButton", () => {
      if (handleBack()) return
      if (stateRef.current.active) close()
      else if (stateRef.current.tab !== "home") setTab("home")
      else void CapacitorApp.exitApp()
    })
    return () => {
      void sub.then((s) => s.remove())
    }
  }, [close])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      if (handleBack()) return
      if (stateRef.current.active) close()
      else if (stateRef.current.tab !== "home") setTab("home")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [close])

  // Un module demande les Réglages (ex. simulateur → « Mes héros ») : il se ferme et l'onglet change.
  useEffect(() => {
    const onOpen = () => {
      if (stateRef.current.active) close()
      setTab("settings")
    }
    window.addEventListener(OPEN_SETTINGS_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, onOpen)
  }, [close])

  const current = MODULES.find((m) => m.id === active)
  const tiles: TileDef[] = MODULES.map((m) => ({
    id: m.id,
    icon: m.icon,
    badge: m.badge,
    name: t.home.modules[m.id].name,
    desc: t.home.modules[m.id].desc,
    // Les modules choisis dans les Réglages ont l'animation sur leur tuile.
    animated: favorites.includes(m.id),
  }))

  return (
    <div className="page-bg min-h-screen">
      {/* L'écran de l'onglet choisi : il apparaît en fondu quand l'onglet change. */}
      {ready && (
        <div
          key={tab}
          aria-hidden={!!active}
          className={cn(
            "fade-enter relative mx-auto min-h-screen w-full max-w-3xl px-4 pb-32 pt-4 sm:px-6",
            active && !closing && "pointer-events-none"
          )}
        >
          {tab === "home" && <HomeScreen onNavigate={setTab} />}
          {tab === "calendar" && <CalendarScreen onNavigate={setTab} />}
          {tab === "modules" && (
            <ModulesScreen tiles={tiles} reordering={reordering} onReordering={setReordering} onOpen={open} />
          )}
          {tab === "tracker" && <TrackerScreen />}
          {tab === "settings" && <SettingsScreen />}
        </div>
      )}

      <TabBar tab={tab} onTab={setTab} hidden={!ready || !!active || reordering} />

      {/* ---------- Module ouvert ---------- */}
      {current && (
        <div
          className={cn(
            "module-bg fixed inset-0 z-40 overflow-y-auto",
            closing ? "module-exit" : "module-enter"
          )}
          style={{ transformOrigin: origin }}
        >
          <div className="sticky top-0 z-10 border-b border-border/50 bg-bar/95">
            <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => {
                  if (!handleBack()) close()
                }}
                aria-label={t.common.back}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-card/80 transition hover:border-primary/40 active:scale-95"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <current.icon className="h-5 w-5 shrink-0 text-primary" />
              <h2 className="min-w-0 truncate text-lg font-black uppercase tracking-tight">
                {t.home.modules[current.id].name}
              </h2>
              <Badge kind={current.badge} />
            </div>
          </div>
          <main className="relative mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
            <current.Component />
          </main>
        </div>
      )}
    </div>
  )
}
