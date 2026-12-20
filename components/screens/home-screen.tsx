"use client"

// Accueil : le royaume en un coup d'œil (santé, prochain transfert, top 10 Mystic Trial,
// prochains événements, alliances). Les données viennent de l'API jeablist, via le cache.

import { useState } from "react"
import { ArrowRight, ArrowRightLeft, CalendarDays, ShieldCheck, Trophy, Users } from "lucide-react"
import { cn } from "@/lib/utils"
import { useSettings } from "@/components/app-settings"
import { LoadState, Panel, Prompt, RefreshButton, ScreenHeader, fmt } from "@/components/screens/parts"
import type { Tab } from "@/components/tab-bar"
import { SCREEN_TEXT, relativeTime } from "@/lib/locales/screens"
import type { ApiErrorKind } from "@/lib/jeablist/api"
import { isOngoing, upcoming } from "@/lib/calendar-logic"
import { transferView } from "@/lib/transfer-logic"
import { useCachedResource, useNow, useToken, useTransferStore } from "@/lib/jeablist/hooks"
import {
  MANUAL_REFRESH_GAP_MS,
  TTL,
  calendarKey,
  fetchCalendar,
  fetchMystic,
  fetchSummary,
  mysticKey,
  summaryKey,
} from "@/lib/jeablist/service"

/** « Lundi 14 décembre 2026 » : une date de transfert est un jour (UTC), pas un instant. */
const dayLabel = (day: string, locale: string): string => {
  const text = new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)
}

/** Le message d'erreur à garder sous des données déjà affichées (sinon rien). */
const staleNote = (
  error: ApiErrorKind | null,
  hasValue: boolean,
  errors: Record<ApiErrorKind, string>
): string | null => (error && hasValue ? errors[error] : null)

export function HomeScreen({ onNavigate }: { onNavigate: (tab: Tab) => void }) {
  const { lang, locale, kingdom } = useSettings()
  const S = SCREEN_TEXT[lang]
  const T = S.home
  const kid = kingdom
  const token = useToken()
  const now = useNow()
  const [lastRefresh, setLastRefresh] = useState(0)

  const summary = useCachedResource(
    kid !== null ? summaryKey(kid) : null,
    TTL.summary,
    kid !== null && token ? () => fetchSummary(kid, token) : null,
    token
  )
  // Le classement Mystic Trial n'est pas rechargé à la main : l'API le met à jour une fois par jour.
  const mystic = useCachedResource(
    kid !== null ? mysticKey(kid) : null,
    TTL.mystic,
    kid !== null && token ? () => fetchMystic(kid, token) : null,
    token
  )
  const calendar = useCachedResource(
    kid !== null ? calendarKey(kid) : null,
    TTL.calendar,
    kid !== null && token ? () => fetchCalendar(kid, token) : null,
    token
  )
  // La date du prochain transfert est gardée sur l'appareil : elle ne sort de là que lorsqu'elle est passée.
  const transfer = useTransferStore(token)

  const canRefresh = kid !== null && !!token && now - lastRefresh >= MANUAL_REFRESH_GAP_MS
  const refresh = () => {
    setLastRefresh(Date.now())
    summary.refresh()
    calendar.refresh()
  }

  const header = (
    <ScreenHeader
      title={T.welcome}
      badge
      subtitle={
        kid !== null
          ? [
              T.kingdomLine(kid),
              summary.at !== null && now !== 0 ? S.common.updatedAgo(relativeTime(summary.at, now, locale)) : null,
            ]
              .filter(Boolean)
              .join(" · ")
          : T.noKingdomLine
      }
      action={
        kid !== null && token ? (
          <RefreshButton
            label={T.refresh}
            disabled={!canRefresh}
            busy={summary.loading || calendar.loading}
            onClick={refresh}
          />
        ) : null
      }
    />
  )

  if (kid === null || token === null) {
    return (
      <div className="space-y-4">
        {header}
        <Prompt
          title={kid === null ? T.setupTitle : S.settings.tokenTitle}
          text={kid === null ? T.setupText : T.needToken}
          button={T.setupButton}
          onClick={() => onNavigate("settings")}
        />
      </div>
    )
  }
  if (token === undefined) return <div className="space-y-4">{header}</div>

  const sum = summary.value
  const rows = mystic.value
  const events = calendar.value && now !== 0 ? upcoming(calendar.value.activities, now, 5) : []
  const tv = transfer !== undefined && now !== 0 ? transferView(transfer, now, kid) : null
  const sectionName = (key: string) => calendar.value?.sections.find((s) => s.key === key)?.name ?? ""
  const errors = T.errors

  return (
    <div className="space-y-4">
      {header}

      <Panel title={T.healthTitle} icon={ShieldCheck} breathe note={staleNote(summary.error, sum !== null, errors)}>
        {sum ? (
          <>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-5xl font-black leading-none">{sum.grade ?? "—"}</p>
                {sum.gradeScore !== null && (
                  <p className="mt-2 text-sm text-muted-foreground">{T.gradeScore(fmt(sum.gradeScore, locale, 1))}</p>
                )}
              </div>
              {sum.tracked !== null && (
                <p className="text-right text-sm text-muted-foreground">{T.tracked(fmt(sum.tracked, locale))}</p>
              )}
            </div>
            {sum.stats.length > 0 && (
              <ul className="divide-y divide-border/50 border-t border-border/50">
                {sum.stats.slice(0, 8).map((s) => (
                  <li key={s.key} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate text-sm">{s.label}</span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold tabular-nums">
                        {s.total !== null ? fmt(s.total, locale) : "—"}
                      </span>
                      {s.rank !== null && s.outOf !== null && (
                        <span className="block text-xs text-muted-foreground">
                          {T.rankOf(fmt(s.rank, locale), fmt(s.outOf, locale))}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <LoadState loading={summary.loading} error={summary.error} loadingText={S.common.loading} errors={errors} />
        )}
      </Panel>

      <Panel title={T.transferTitle} icon={ArrowRightLeft} breathe>
        {tv === null ? (
          <p className="text-sm text-muted-foreground">{S.common.loading}</p>
        ) : tv.known ? (
          <>
            <p className="text-2xl font-black leading-tight">{dayLabel(tv.eventDate, locale)}</p>
            <p className="text-sm text-muted-foreground">
              {tv.certainty === "announced" ? T.transferAnnounced : tv.certainty === "predicted" ? T.transferPredicted : ""}
            </p>
            {tv.group && <p className="text-sm">{T.transferGroup(tv.group.label)}</p>}
          </>
        ) : (
          <>
            <p className="text-2xl font-black">{T.transferUnknown}</p>
            <p className="text-sm text-muted-foreground">{T.transferUnknownHint}</p>
          </>
        )}
      </Panel>

      <Panel title={T.mysticTitle} icon={Trophy} breathe note={staleNote(mystic.error, rows !== null, errors)}>
        {rows === null ? (
          mystic.error === "premium_required" ? (
            <p className="text-sm leading-relaxed text-muted-foreground">{T.mysticPremium}</p>
          ) : (
            <LoadState loading={mystic.loading} error={mystic.error} loadingText={S.common.loading} errors={errors} />
          )
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{T.mysticEmpty}</p>
        ) : (
          <ol className="divide-y divide-border/50">
            {rows.map((r) => (
              <li key={r.rank} className="flex items-center gap-3 py-2.5">
                <span
                  className={cn(
                    "w-7 shrink-0 text-right text-sm font-black tabular-nums",
                    r.rank <= 3 ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  {r.rank}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{r.name || T.untracked}</span>
                  {r.alliance && <span className="block truncate text-xs text-muted-foreground">{r.alliance}</span>}
                </span>
                {r.score !== null && <span className="shrink-0 text-sm tabular-nums">{fmt(r.score, locale)}</span>}
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel
        title={T.eventsTitle}
        icon={CalendarDays}
        breathe
        note={staleNote(calendar.error, calendar.value !== null, errors)}
        action={
          <button
            type="button"
            onClick={() => onNavigate("calendar")}
            className="flex shrink-0 items-center gap-1 text-xs font-semibold text-primary"
          >
            {T.seeCalendar}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </button>
        }
      >
        {calendar.value === null || now === 0 ? (
          <LoadState loading={calendar.loading} error={calendar.error} loadingText={S.common.loading} errors={errors} />
        ) : events.length === 0 ? (
          <p className="text-sm text-muted-foreground">{T.eventsEmpty}</p>
        ) : (
          <ul className="divide-y divide-border/50">
            {events.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{a.name ?? S.calendar.unnamed}</span>
                  <span className="block truncate text-xs text-muted-foreground">{sectionName(a.section)}</span>
                </span>
                <span className="shrink-0 text-right text-xs font-semibold text-muted-foreground">
                  {isOngoing(a, now) ? S.common.ongoing : relativeTime(a.beginTs * 1000, now, locale)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={T.alliancesTitle} icon={Users} breathe note={staleNote(summary.error, sum !== null, errors)}>
        {sum && (
          <ol className="divide-y divide-border/50">
            {sum.alliances.slice(0, 5).map((a, i) => (
              <li key={`${a.id}-${i}`} className="flex items-center gap-3 py-2.5">
                <span className="w-6 shrink-0 text-right text-sm font-black tabular-nums text-muted-foreground">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {a.name}
                  {a.abbr && <span className="font-normal text-muted-foreground"> [{a.abbr}]</span>}
                </span>
                {a.power !== null && <span className="shrink-0 text-sm tabular-nums">{fmt(a.power, locale)}</span>}
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  )
}
