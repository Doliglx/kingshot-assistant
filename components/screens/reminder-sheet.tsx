"use client"

// Feuille pour ajouter un rappel à un événement, et voir ou supprimer ceux qu'il a déjà.

import { useEffect, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Trash2, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { useSettings } from "@/components/app-settings"
import { SCREEN_TEXT, type ScreenText } from "@/lib/locales/screens"
import { onBack } from "@/lib/back-stack"
import { NOTE_MAX, UNIT_SEC, customOffset, fireAtMs, type OffsetUnit, type Reminder } from "@/lib/reminder-logic"
import type { CalActivity } from "@/lib/jeablist/model"

type CalT = ScreenText["calendar"]
type ChipKey = Exclude<keyof CalT["presets"], "custom">
export type AddResult = "ok" | "past" | "denied"

/** Délais rapides, en secondes avant le début. */
export const CHIPS: ReadonlyArray<{ sec: number; key: ChipKey }> = [
  { sec: 0, key: "start" },
  { sec: 300, key: "m5" },
  { sec: 900, key: "m15" },
  { sec: 3600, key: "h1" },
  { sec: 10800, key: "h3" },
  { sec: 86400, key: "d1" },
  { sec: 259200, key: "d3" },
]

/** « Au début », « 1 h avant », « 2 jours avant »… */
export function offsetText(sec: number, T: CalT): string {
  const chip = CHIPS.find((c) => c.sec === sec)
  if (chip) return T.presets[chip.key]
  const unit: OffsetUnit = sec % 86400 === 0 ? "d" : sec % 3600 === 0 ? "h" : "min"
  return T.beforeValue(`${sec / UNIT_SEC[unit]} ${T.unit[unit]}`)
}

/** Date et heure d'un rappel, dans la langue de l'application. */
export const whenText = (ms: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms))

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3.5 py-2 text-sm transition active:scale-95",
        on ? "border-primary bg-primary/15 font-semibold text-primary" : "border-border/50 text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  )
}

export function ReminderSheet({
  activity,
  reminders,
  canNotify,
  onAdd,
  onRemove,
  onClose,
}: {
  activity: CalActivity
  reminders: Reminder[]
  canNotify: boolean
  onAdd: (offsetSec: number, note: string) => Promise<AddResult>
  onRemove: (r: Reminder) => void
  onClose: () => void
}) {
  const { lang, locale, t } = useSettings()
  const texts = SCREEN_TEXT[lang]
  const T = texts.calendar
  const name = activity.name ?? T.unnamed
  const [pick, setPick] = useState<number | "custom">(3600)
  const [value, setValue] = useState("30")
  const [unit, setUnit] = useState<OffsetUnit>("min")
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Le bouton retour (et Échap) ferment cette feuille d'abord.
  useEffect(() => onBack(onClose), [onClose])

  const offset = pick !== "custom" ? pick : value.trim() === "" ? null : customOffset(Number(value), unit)

  const submit = async () => {
    if (offset === null) {
      setError(T.invalidDelay)
      return
    }
    setBusy(true)
    const res = await onAdd(offset, note)
    setBusy(false)
    if (res === "ok") {
      setNote("")
      setError(null)
    } else {
      setError(res === "past" ? T.pastTime : T.denied)
    }
  }

  const mine = [...reminders].sort((a, b) => fireAtMs(a) - fireAtMs(b))

  // Attachée au document : sinon la barre d'onglets passe par-dessus.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label={t.common.close}
        onClick={onClose}
        className="fade-enter absolute inset-0 bg-black/70"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={T.reminderFor(name)}
        className="sheet-enter relative max-h-[92vh] w-full max-w-xl space-y-6 overflow-y-auto rounded-t-3xl border border-b-0 border-border/60 bg-background p-6 pb-8"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.reminderTitle}</p>
            <h2 className="truncate text-lg font-black tracking-tight">{name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/50 transition hover:border-primary/40 active:scale-95"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{T.whenLabel}</legend>
          <div className="flex flex-wrap gap-2">
            {CHIPS.map((c) => (
              <Chip key={c.sec} on={pick === c.sec} onClick={() => setPick(c.sec)}>
                {T.presets[c.key]}
              </Chip>
            ))}
            <Chip on={pick === "custom"} onClick={() => setPick("custom")}>
              {T.presets.custom}
            </Chip>
          </div>
          {pick === "custom" && (
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <label className="space-y-1.5 text-xs text-muted-foreground">
                {T.customValue}
                <input
                  inputMode="numeric"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="h-11 w-full rounded-lg border border-border/50 bg-input px-3 text-base text-foreground"
                />
              </label>
              <label className="space-y-1.5 text-xs text-muted-foreground">
                {T.unitLabel}
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as OffsetUnit)}
                  className="h-11 rounded-lg border border-border/50 bg-input px-3 text-base text-foreground"
                >
                  <option value="min">{T.unit.min}</option>
                  <option value="h">{T.unit.h}</option>
                  <option value="d">{T.unit.d}</option>
                </select>
              </label>
            </div>
          )}
        </fieldset>

        <label className="block space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{T.noteLabel}</span>
          <input
            type="text"
            value={note}
            maxLength={NOTE_MAX}
            placeholder={T.notePlaceholder}
            onChange={(e) => setNote(e.target.value)}
            className="h-11 w-full rounded-lg border border-border/50 bg-input px-3 text-base text-foreground placeholder:text-muted-foreground/70"
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!canNotify && <p className="text-sm text-muted-foreground">{T.nativeOnly}</p>}
        <button
          type="button"
          onClick={() => void submit()}
          disabled={!canNotify || busy}
          className="flex h-12 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-40"
        >
          {T.addReminder}
        </button>

        <div className="space-y-3 border-t border-border/50 pt-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.scheduled}</p>
          {mine.length === 0 ? (
            <p className="text-sm text-muted-foreground">{T.noReminder}</p>
          ) : (
            <ul className="space-y-2">
              {mine.map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-xl border border-border/50 p-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{offsetText(r.offsetSec, T)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {whenText(fireAtMs(r), locale)}
                      {r.note ? ` · ${r.note}` : ""}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemove(r)}
                    aria-label={texts.common.remove}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/50 text-muted-foreground transition hover:text-destructive active:scale-95"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
