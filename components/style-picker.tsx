"use client"

// Choix du fond de l'application : une vignette par fond, sombres puis clairs.

import { Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { useSettings } from "@/components/app-settings"
import { DARK_STYLES, LIGHT_STYLES, accentCss, styleOf, type StyleId } from "@/lib/theme"

function StyleTile({ id, on }: { id: StyleId; on: boolean }) {
  const { t, setStyle, hueOf } = useSettings()
  const hue = hueOf(id)
  const { background, bottom, card, accent } = styleOf(id, hue)
  const accentColor = accentCss(accent, hue)
  return (
    <button
      type="button"
      data-style-choice={id}
      aria-pressed={on}
      onClick={() => setStyle(id)}
      className={cn("min-w-0 rounded-xl border p-1.5 transition active:scale-95", on ? "border-primary bg-primary/10" : "border-border/50")}
    >
      {/* Un écran en miniature : le titre, deux cartes et la barre d'onglets. */}
      <span
        aria-hidden
        className="relative flex h-16 flex-col gap-1 overflow-hidden rounded-lg border border-foreground/15 p-1.5"
        style={{ background: bottom ? `linear-gradient(${background}, ${bottom})` : background }}
      >
        <span className="h-1.5 w-1/2 rounded-full" style={{ background: accentColor }} />
        <span className="h-3 rounded-sm" style={{ background: card, boxShadow: `inset 0 0 0 1px ${accentColor}` }} />
        <span className="h-3 rounded-sm" style={{ background: card, boxShadow: "inset 0 0 0 1px rgb(128 128 128 / 0.35)" }} />
        {on && (
          <span className="absolute bottom-1 right-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-3.5" strokeWidth={3} />
          </span>
        )}
      </span>
      <span className={cn("mt-1.5 block truncate text-center text-xs", on ? "font-semibold" : "text-muted-foreground")}>{t.settings.styles[id]}</span>
    </button>
  )
}

export function StylePicker() {
  const { t, theme, darkStyle, lightStyle } = useSettings()
  const groups = [
    { title: t.settings.darkStyles, ids: DARK_STYLES, used: theme === "light" ? null : darkStyle },
    { title: t.settings.lightStyles, ids: LIGHT_STYLES, used: theme === "dark" ? null : lightStyle },
  ]
  return groups.map((g) => (
    <div key={g.title} role="group" aria-label={g.title} className="space-y-2 pt-1">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g.title}</p>
      <div className="grid grid-cols-3 gap-2">
        {g.ids.map((id) => (
          <StyleTile key={id} id={id} on={g.used === id} />
        ))}
      </div>
    </div>
  ))
}
