"use client"

// Barre d'onglets en forme de pilule, en bas de l'écran. Le disque d'accent glisse
// sous l'icône active (animation CSS `tab-dot`, désactivée si le système réduit les animations).

import { Capacitor } from "@capacitor/core"
import { Haptics, ImpactStyle } from "@capacitor/haptics"
import { CalendarDays, House, LayoutGrid, MapPin, Settings, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { useSettings } from "@/components/app-settings"
import { SCREEN_TEXT } from "@/lib/locales/screens"

export type Tab = "home" | "calendar" | "modules" | "tracker" | "settings"
export const TABS: readonly Tab[] = ["home", "calendar", "modules", "tracker", "settings"]

const ICONS: Record<Tab, LucideIcon> = {
  home: House,
  calendar: CalendarDays,
  modules: LayoutGrid,
  tracker: MapPin,
  settings: Settings,
}

// Géométrie en px : une case par onglet, et le disque centré dans sa case.
const PAD = 6
const SLOT_W = 56
const SLOT_H = 52
const DOT = 42

export function TabBar({ tab, onTab, hidden }: { tab: Tab; onTab: (next: Tab) => void; hidden: boolean }) {
  const { lang } = useSettings()
  const labels = SCREEN_TEXT[lang].nav
  const index = Math.max(0, TABS.indexOf(tab))
  const dotX = PAD + (SLOT_W - DOT) / 2 + index * SLOT_W
  const dotY = PAD + (SLOT_H - DOT) / 2

  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none",
        hidden && "pointer-events-none translate-y-[140%] opacity-0"
      )}
    >
      {/* Anneau respirant, comme la tuile du module favori (classe tile-breathe). Test : à retirer si trop chargé. */}
      <nav className="relative flex rounded-full border border-foreground/10 bg-popover p-[6px] shadow-2xl shadow-black/20 tile-breathe dark:shadow-black">
        <span
          aria-hidden
          className="tab-dot absolute left-0 top-0 rounded-full bg-primary"
          style={{ width: DOT, height: DOT, transform: `translate3d(${dotX}px, ${dotY}px, 0)` }}
        />
        {TABS.map((id) => {
          const Icon = ICONS[id]
          const on = id === tab
          return (
            <button
              key={id}
              type="button"
              aria-label={labels[id]}
              aria-current={on ? "page" : undefined}
              onClick={() => {
                if (on) return
                if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined)
                onTab(id)
              }}
              style={{ width: SLOT_W, height: SLOT_H }}
              className={cn(
                "relative z-10 flex items-center justify-center rounded-full transition-colors duration-200 active:scale-90",
                on ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-[22px] w-[22px]" aria-hidden />
            </button>
          )
        })}
      </nav>
    </div>
  )
}
