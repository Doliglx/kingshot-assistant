"use client"

// Blocs communs aux écrans : cartes, états de chargement, titres et bouton d'actualisation.

import type { ReactNode } from "react"
import { ArrowRight, KeyRound, RefreshCw, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ApiErrorKind } from "@/lib/jeablist/api"

/** Le message de chaque sorte d'erreur de l'API, dans la langue de l'application. */
export type ErrorTexts = Record<ApiErrorKind, string>

/** Carte d'un écran : titre avec une action facultative, contenu, et une note facultative en bas. `breathe` : anneau respirant, pour les cartes qui affichent des données. */
export function Panel({
  title,
  icon: Icon,
  action,
  note,
  breathe = false,
  children,
}: {
  title: string
  icon: LucideIcon
  action?: ReactNode
  note?: string | null
  breathe?: boolean
  children: ReactNode
}) {
  return (
    <section className={cn("space-y-3 rounded-2xl border border-border/50 bg-card p-4", breathe && "tile-breathe relative")}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate">{title}</span>
        </h2>
        {action}
      </div>
      {children}
      {note && <p className="text-xs leading-relaxed text-muted-foreground">{note}</p>}
    </section>
  )
}

/** Ce qu'on affiche sans donnée : l'erreur s'il y en a une, sinon le texte de chargement. */
export function LoadState({
  loading,
  error,
  loadingText,
  errors,
}: {
  loading: boolean
  error: ApiErrorKind | null
  loadingText: string
  errors: ErrorTexts
}) {
  if (error) return <p className="text-sm leading-relaxed text-muted-foreground">{errors[error]}</p>
  return loading ? <p className="text-sm text-muted-foreground">{loadingText}</p> : null
}

/** Carte qui demande une réglage avant que l'écran puisse afficher quelque chose. */
export function Prompt({ title, text, button, onClick }: { title: string; text: string; button: string; onClick: () => void }) {
  return (
    <Panel title={title} icon={KeyRound}>
      <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
      <button
        type="button"
        onClick={onClick}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-[0.98]"
      >
        {button}
        <ArrowRight className="h-4 w-4" aria-hidden />
      </button>
    </Panel>
  )
}

/** Titre d'un écran, avec un sous-titre et une action à droite. `badge` : titre encadré comme le logo KS. */
export function ScreenHeader({
  title,
  subtitle,
  action,
  badge = false,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  badge?: boolean
}) {
  return (
    <header className="flex items-end justify-between gap-3 px-1 pt-2">
      <div className="min-w-0">
        {badge ? (
          <h1>
            <span className="neon-logo inline-flex items-center rounded-[1.4rem] border-[3px] bg-[#090504] px-5 py-2 text-[2.1rem] font-black leading-none tracking-tight">
              {title}
            </span>
          </h1>
        ) : (
          <h1 className="neon-title text-[34px] font-extrabold leading-tight tracking-tight">{title}</h1>
        )}
        {subtitle && <p className="mt-0.5 truncate text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}

/** Bouton d'actualisation. Grisé tant qu'une actualisation n'est pas permise (délai minimum entre deux). */
export function RefreshButton({
  label,
  disabled,
  busy,
  onClick,
}: {
  label: string
  disabled: boolean
  busy: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-border/50 px-3 text-sm transition hover:border-primary/40 active:scale-95 disabled:opacity-40"
    >
      <RefreshCw className={cn("h-4 w-4", busy && "animate-spin")} aria-hidden />
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}

/** Un nombre dans la langue de l'application. */
export const fmt = (n: number, locale: string, digits = 0): string =>
  n.toLocaleString(locale, { maximumFractionDigits: digits })
