"use client"

// Onglet « Localiser » : la dernière ville connue d'un joueur, à partir de son ID.
// Le site ne garde que les villes déjà vues sur la carte : ce n'est pas la position en direct du jeu.

import { useState, type FormEvent } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useSettings } from "@/components/app-settings"
import { ScreenHeader, fmt } from "@/components/screens/parts"
import { useNow, useToken } from "@/lib/jeablist/hooks"
import { loadResource, type Loaded } from "@/lib/jeablist/cache"
import type { ApiErrorKind } from "@/lib/jeablist/api"
import { TTL, fetchAllianceCities, fetchPlayerProfile } from "@/lib/jeablist/service"
import type { CityPosition, PlayerProfile } from "@/lib/jeablist/model"
import { cleanPlayerId, findPosition } from "@/lib/tracker-logic"
import { SCREEN_TEXT, relativeTime } from "@/lib/locales/screens"
import { TRACKER_TEXT } from "@/lib/locales/tracker"

/** Une recherche : le profil, puis les villes de son alliance quand il en a une. */
interface Search {
  id: string
  profile: Loaded<PlayerProfile>
  /** Null quand la carte ne peut pas être consultée (pas d'alliance, royaume inconnu). */
  cities: Loaded<CityPosition[]> | null
}

export function TrackerScreen() {
  const { lang, locale } = useSettings()
  const token = useToken()
  const now = useNow()
  const [input, setInput] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState<Search | null>(null)
  const T = TRACKER_TEXT[lang]
  const E = SCREEN_TEXT[lang].home.errors

  const errorText = (kind: ApiErrorKind): string => (kind === "not_found" ? T.notFound : E[kind])

  const run = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!token || busy) return
    const id = cleanPlayerId(input)
    if (id === null) {
      setError(T.invalidId)
      return
    }
    setError(null)
    setBusy(true)
    const profile = await loadResource(`player:${id}`, TTL.player, () => fetchPlayerProfile(id, token))
    const p = profile.value
    let cities: Loaded<CityPosition[]> | null = null
    if (p && p.alliance && p.kingdom !== null) {
      const kid = p.kingdom
      const aid = p.alliance.id
      cities = await loadResource(`cities:${kid}:${aid}`, TTL.cities, () => fetchAllianceCities(kid, aid, token))
    }
    setSearch({ id, profile, cities })
    setBusy(false)
  }

  const p = search?.profile.value ?? null
  const position = search && search.cities?.value ? findPosition(search.cities.value, search.id) : null
  const when = (ms: number) =>
    new Date(ms).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })

  return (
    <div className="space-y-4">
      <ScreenHeader title={T.title} subtitle={T.subtitle} />

      <Card className="gap-3 border-border/50 bg-card py-4">
        <CardContent className="space-y-3 px-4">
          <p className="text-sm leading-relaxed text-muted-foreground">{T.intro}</p>
          <form onSubmit={run} className="flex gap-2">
            <label htmlFor="tracker-id" className="sr-only">
              {T.idLabel}
            </label>
            <Input
              id="tracker-id"
              inputMode="numeric"
              autoComplete="off"
              placeholder={T.idHint}
              value={input}
              disabled={!token}
              onChange={(e) => setInput(e.target.value.replace(/\D/g, "").slice(0, 15))}
              className="h-11 flex-1"
            />
            <Button type="submit" disabled={!token || busy || input === ""} className="h-11 shrink-0 px-5">
              {busy ? T.searching : T.search}
            </Button>
          </form>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {token === null && <p className="text-sm text-muted-foreground">{T.needToken}</p>}
        </CardContent>
      </Card>

      {search && (
        <Card className="gap-3 border-border/50 bg-card py-4">
          <CardContent className="space-y-4 px-4">
            {p ? (
              <>
                <div className="space-y-1">
                  <p className="text-xl font-black leading-tight">{p.name || search.id}</p>
                  <p className="text-sm text-muted-foreground">
                    {T.kingdom} {p.kingdom ?? "—"} · ID {search.id}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {p.alliance ? `[${p.alliance.abbr}] ${p.alliance.name}` : T.noAlliance}
                  </p>
                  {p.power !== null && (
                    <p className="text-sm text-muted-foreground">
                      {T.power} {fmt(p.power, locale)}
                    </p>
                  )}
                  {search.profile.error && <p className="text-xs text-destructive">{errorText(search.profile.error)}</p>}
                </div>

                <div className="space-y-2 border-t border-border/50 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.position}</p>
                  {!search.cities ? (
                    <p className="text-sm leading-relaxed">{p.alliance ? T.noKingdom : T.noAllianceNote}</p>
                  ) : search.cities.value === null ? (
                    <p className="text-sm leading-relaxed">{errorText(search.cities.error ?? "http")}</p>
                  ) : (
                    <>
                      {position ? (
                        <>
                          <div className="flex items-baseline gap-6">
                            <p className="text-xs text-muted-foreground">
                              X <span className="text-3xl font-black tabular-nums text-foreground">{fmt(position.x, locale)}</span>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Y <span className="text-3xl font-black tabular-nums text-foreground">{fmt(position.y, locale)}</span>
                            </p>
                          </div>
                          {position.seenAt !== null && (
                            <p className="text-sm text-muted-foreground">
                              {when(position.seenAt)}
                              {now !== 0 ? ` · ${relativeTime(position.seenAt, now, locale)}` : ""}
                            </p>
                          )}
                          {position.unconfirmed && <p className="text-sm leading-relaxed">{T.unconfirmed}</p>}
                        </>
                      ) : (
                        <p className="text-sm leading-relaxed text-muted-foreground">{T.notOnMap}</p>
                      )}
                      {search.cities.error && <p className="text-xs text-destructive">{errorText(search.cities.error)}</p>}
                    </>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm leading-relaxed">{errorText(search.profile.error ?? "http")}</p>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">{T.source}</p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
