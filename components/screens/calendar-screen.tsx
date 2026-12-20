"use client"

// Calendrier du royaume : la semaine en cours en entier, les semaines suivantes sur demande,
// et les rappels d'événements (programmés sur l'appareil Android).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Bell, BellRing, ChevronDown, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { useSettings } from "@/components/app-settings"
import { LoadState, Panel, Prompt, RefreshButton, ScreenHeader } from "@/components/screens/parts"
import { ReminderSheet, offsetText, whenText } from "@/components/screens/reminder-sheet"
import type { Tab } from "@/components/tab-bar"
import type { Lang } from "@/lib/messages"
import { SCREEN_TEXT, relativeTime } from "@/lib/locales/screens"
import { buildWeeks, hasEnded, isOngoing, startOfDay, type WeekBucket } from "@/lib/calendar-logic"
import type { CalActivity } from "@/lib/jeablist/model"
import { useCachedResource, useNow, useToken } from "@/lib/jeablist/hooks"
import { MANUAL_REFRESH_GAP_MS, TTL, calendarKey, fetchCalendar } from "@/lib/jeablist/service"
import {
  canNotify,
  cancelReminders,
  ensureNotificationPermission,
  scheduleReminders,
  type NotifyTexts,
} from "@/lib/reminder-native"
import { fireAtMs, newReminder, reconcileReminders, syncPlan, type Reminder } from "@/lib/reminder-logic"
import { loadReminders, saveReminders } from "@/lib/reminder-store"

/** Textes des notifications, dans la langue de l'application. */
function notifyTexts(lang: Lang, locale: string): NotifyTexts {
  const T = SCREEN_TEXT[lang].calendar
  return {
    channelName: T.channelName,
    channelDescription: T.channelDescription,
    title: (r) => r.activityName ?? T.unnamed,
    body: (r) => {
      const when =
        r.offsetSec === 0 ? T.notifStartNow : T.notifStartsIn(relativeTime(r.startTs * 1000, fireAtMs(r), locale))
      return r.note ? `${when} · ${r.note}` : when
    },
  }
}

/**
 * Les rappels gardés sur l'appareil, et leur programmation. Un rappel suit son événement
 * quand le calendrier le déplace, et disparaît une fois déclenché.
 */
function useReminderBook(acts: CalActivity[] | null, now: number, texts: NotifyTexts) {
  const [list, setList] = useState<Reminder[]>([])
  const listRef = useRef<Reminder[]>([])
  const loaded = useRef(false)

  useEffect(() => {
    const kept = loadReminders()
    listRef.current = kept
    loaded.current = true
    setList(kept)
  }, [])

  const commit = useCallback(
    (after: Reminder[]) => {
      const before = listRef.current
      listRef.current = after
      setList(after)
      saveReminders(after)
      const plan = syncPlan(before, after)
      void cancelReminders(plan.cancel)
        .then(() => scheduleReminders(plan.schedule, texts))
        .catch(() => undefined)
    },
    [texts]
  )

  const nowReady = now !== 0
  useEffect(() => {
    if (!loaded.current || acts === null || !nowReady) return
    commit(reconcileReminders(listRef.current, acts, Date.now()))
  }, [acts, nowReady, commit])

  const add = useCallback(
    async (a: CalActivity, offsetSec: number, note: string): Promise<"ok" | "past" | "denied"> => {
      const r = newReminder(a, offsetSec, note, Math.random)
      if (fireAtMs(r) <= Date.now()) return "past"
      if (!(await ensureNotificationPermission())) return "denied"
      commit([...listRef.current, r])
      return "ok"
    },
    [commit]
  )

  const remove = useCallback((r: Reminder) => commit(listRef.current.filter((x) => x.id !== r.id)), [commit])

  return { list, add, remove }
}

export function CalendarScreen({ onNavigate }: { onNavigate: (tab: Tab) => void }) {
  const { lang, locale, kingdom } = useSettings()
  const X = SCREEN_TEXT[lang]
  const T = X.calendar
  const kid = kingdom
  const token = useToken()
  const now = useNow()
  const nowReady = now !== 0
  const native = canNotify()
  const [lastRefresh, setLastRefresh] = useState(0)
  const [later, setLater] = useState(false)
  const [picked, setPicked] = useState<CalActivity | null>(null)

  const cal = useCachedResource(
    kid !== null ? calendarKey(kid) : null,
    TTL.calendar,
    kid !== null && token ? () => fetchCalendar(kid, token) : null,
    token
  )
  const acts = cal.value?.activities ?? null
  const texts = useMemo(() => notifyTexts(lang, locale), [lang, locale])
  const book = useReminderBook(acts, now, texts)

  const canRefresh = kid !== null && !!token && now - lastRefresh >= MANUAL_REFRESH_GAP_MS
  const refresh = () => {
    setLastRefresh(Date.now())
    cal.refresh()
  }

  const today = nowReady ? startOfDay(now) : 0
  const weeks = nowReady && acts ? buildWeeks(acts, now, 4) : []
  const reminded = new Set(book.list.map((r) => r.activityId))
  const future = book.list.filter((r) => fireAtMs(r) > now).sort((a, b) => fireAtMs(a) - fireAtMs(b))
  const clock = (ts: number) =>
    new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(new Date(ts * 1000))
  const dayText = (ms: number) => new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short" })
  const sectionName = (key: string) => cal.value?.sections.find((s) => s.key === key)?.name ?? ""

  const activityRow = (a: CalActivity) => {
    const name = a.name ?? T.unnamed
    const ended = hasEnded(a, now)
    const status = isOngoing(a, now) ? X.common.ongoing : ended ? X.common.finished : ""
    const hasReminder = reminded.has(a.id)
    return (
      <li key={a.id} className={cn("flex items-center gap-3", ended && "opacity-50")}>
        <span className="w-12 shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{clock(a.beginTs)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {[sectionName(a.section), status].filter(Boolean).join(" · ")}
          </span>
        </span>
        {!ended && (
          <button
            type="button"
            onClick={() => setPicked(a)}
            aria-label={T.reminderFor(name)}
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition active:scale-95",
              hasReminder ? "border-primary/60 text-primary" : "border-border/50 text-muted-foreground hover:text-foreground"
            )}
          >
            {hasReminder ? <BellRing className="h-4 w-4" aria-hidden /> : <Bell className="h-4 w-4" aria-hidden />}
          </button>
        )}
      </li>
    )
  }

  const weekView = (w: WeekBucket, current: boolean) => {
    const total = w.days.reduce((n, d) => n + d.activities.length, 0)
    return (
      <section key={w.start} className="tile-breathe relative space-y-3 rounded-2xl border border-border/50 bg-card p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-primary">
            {current ? T.thisWeek : T.weekOf(dayText(w.start))}
          </h2>
          <p className="text-xs text-muted-foreground">{X.common.eventCount(total)}</p>
        </div>
        {total === 0 ? (
          <p className="text-sm text-muted-foreground">{T.emptyWeek}</p>
        ) : (
          w.days.map((d, i) => (
            <div key={d.start} className="flex gap-3 border-t border-border/50 py-3">
              <div className={cn("w-11 shrink-0 text-center", d.start === today ? "text-primary" : "text-muted-foreground")}>
                <p className="text-[11px] font-semibold uppercase tracking-wider">{T.weekdays[i]}</p>
                <p className="text-lg font-black leading-tight tabular-nums">{new Date(d.start).getDate()}</p>
              </div>
              <ul className="min-w-0 flex-1 space-y-3">
                {d.activities.length > 0 ? (
                  d.activities.map(activityRow)
                ) : (
                  <li className="text-xs text-muted-foreground">—</li>
                )}
              </ul>
            </div>
          ))
        )}
      </section>
    )
  }

  let body: ReactNode = null
  if (kid === null) {
    body = (
      <Prompt
        title={X.home.setupTitle}
        text={T.noKingdom}
        button={X.home.setupButton}
        onClick={() => onNavigate("settings")}
      />
    )
  } else if (token === null) {
    body = (
      <Prompt
        title={X.home.setupTitle}
        text={X.home.needToken}
        button={X.home.setupButton}
        onClick={() => onNavigate("settings")}
      />
    )
  } else if (token === undefined) {
    body = null
  } else if (!nowReady || acts === null) {
    body = (
      <LoadState
        loading={cal.loading || !nowReady}
        error={cal.error}
        loadingText={X.common.loading}
        errors={X.home.errors}
      />
    )
  } else {
    body = (
      <>
        {weeks.length > 0 && weekView(weeks[0], true)}
        <button
          type="button"
          onClick={() => setLater((v) => !v)}
          aria-expanded={later}
          className="flex h-12 w-full items-center justify-between rounded-2xl border border-border/50 px-4 text-sm font-semibold transition active:scale-[0.99]"
        >
          {T.nextWeeks}
          <ChevronDown className={cn("h-4 w-4 transition-transform duration-300", later && "rotate-180")} aria-hidden />
        </button>
        {later && weeks.slice(1).map((w) => weekView(w, false))}
        <Panel title={T.scheduled} icon={BellRing} breathe note={native ? null : T.nativeOnly}>
          {future.length === 0 ? (
            <p className="text-sm text-muted-foreground">{T.noReminder}</p>
          ) : (
            <ul className="divide-y divide-border/50">
              {future.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{r.activityName ?? T.unnamed}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {offsetText(r.offsetSec, T)} · {whenText(fireAtMs(r), locale)}
                      {r.note ? ` · ${r.note}` : ""}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => book.remove(r)}
                    aria-label={X.common.remove}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/50 text-muted-foreground transition hover:text-destructive active:scale-95"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </>
    )
  }

  return (
    <div className="space-y-4">
      <ScreenHeader
        title={T.title}
        subtitle={T.subtitle}
        action={
          kid !== null && token ? (
            <RefreshButton
              label={X.home.refresh}
              disabled={!canRefresh}
              busy={cal.loading}
              onClick={refresh}
            />
          ) : null
        }
      />
      {body}
      {picked && (
        <ReminderSheet
          activity={picked}
          reminders={book.list.filter((r) => r.activityId === picked.id)}
          canNotify={native}
          onAdd={(sec, note) => book.add(picked, sec, note)}
          onRemove={book.remove}
          onClose={() => setPicked(null)}
        />
      )}
    </div>
  )
}
