"use client"

// Module « Simulateur de combat » : rejoue un rapport partagé dans le chat avec le simulateur
// jeablist (Premium), teste une répartition de troupes, et cherche la meilleure.

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useSettings } from "@/components/app-settings"
import { fmt } from "@/components/screens/parts"
import { useToken } from "@/lib/jeablist/hooks"
import { loadResource } from "@/lib/jeablist/cache"
import { ApiError, type ApiErrorKind } from "@/lib/jeablist/api"
import { fetchSimCatalog, simulateBattle, simulateReport } from "@/lib/jeablist/service"
import {
  TROOP_TYPES,
  applyMix,
  better,
  cleanMailId,
  extractRequest,
  gridMixes,
  attackWidgets,
  availableHeroes,
  heroCandidates,
  levelInput,
  reportGeneration,
  heroName,
  isRally,
  joinerCandidates,
  joinersOf,
  leaderHeroes,
  parseCatalog,
  swapHero,
  withHeroes,
  withJoiners,
  mixFromPercents,
  mixOf,
  nearMixes,
  parseSimResult,
  sameMix,
  totalOf,
  typeTotals,
  typesIn,
  troopRows,
  sideTotals,
  type Mix,
  type SimResult,
  type SimCatalog,
  type TroopType,
} from "@/lib/battle-logic"
import { SCREEN_TEXT } from "@/lib/locales/screens"
import { BATTLE_TEXT } from "@/lib/locales/battle"
import { HEROES_TEXT } from "@/lib/locales/heroes"
import { HeroAvatar, HeroStrip } from "@/components/hero-avatar"
import { TroopIcon } from "@/components/troop-icon"
import { useRoster } from "@/components/hero-roster-panel"
import { ownedCount, rosterGeneration } from "@/lib/hero-roster"
import { openSettingsSection } from "@/lib/nav-intent"

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY
/** Joiners gardés après le test un par un, pour composer l'équipe. */
const JOINER_SHORTLIST = 6
/** Répartitions vérifiées sur 1 000 combats à la fin de la recherche. */
const FINALISTS = 2
/** Estimation des étapes après la grille (affinages et vérification), pour la barre de progression. */
const OPT_EXTRA = 12 + FINALISTS + 1
/** Espacement des départs : 60 / min jusqu'à 100 combats, 12 / min au-delà (limites de l'API), avec une petite marge. */
const GAP_MS = 1020
const DEEP_GAP_MS = 5100
const QUICK_RUNS = 100
const DEEP_RUNS = 1000

interface Base {
  mailId: string
  request: Record<string, unknown>
  result: SimResult
  totals: Mix
}

interface Tried {
  mix: Mix
  result: SimResult
}

type Joiner = { hero: string; level: number }

interface RallyOptimum {
  heroes: string[]
  joiners: Joiner[]
  best: SimResult
  real: SimResult
  realHeroes: string[]
  realJoiners: Joiner[]
  counted: number
}

interface Optimum {
  best: Tried
  real: SimResult
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const pct = (x: number) => Math.round(x * 100)
const kindOf = (e: unknown): ApiErrorKind => (e instanceof ApiError ? e.kind : "network")

export function BattleSimModule() {
  const { lang, locale } = useSettings()
  const token = useToken()
  const T = BATTLE_TEXT[lang]
  const HT = HEROES_TEXT[lang]
  const roster = useRoster()
  // Héros renseignés dans Réglages : ils remplacent les réglages génériques pour le leader.
  const useMine = ownedCount(roster) > 0
  const E = SCREEN_TEXT[lang].home.errors

  const [mailInput, setMailInput] = useState("")
  const [inputError, setInputError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [reportError, setReportError] = useState<string | null>(null)
  const [base, setBase] = useState<Base | null>(null)

  const [percents, setPercents] = useState<Record<TroopType, string>>({ infantry: "", cavalry: "", archer: "" })
  const [manual, setManual] = useState<Tried | null>(null)
  const [manualBusy, setManualBusy] = useState(false)
  const [manualError, setManualError] = useState<string | null>(null)

  const [optRunning, setOptRunning] = useState(false)
  const [optPhase, setOptPhase] = useState<1 | 2 | 3 | 4>(1)
  const [optDone, setOptDone] = useState(0)
  const [optTotal, setOptTotal] = useState(0)
  const [optResult, setOptResult] = useState<Optimum | null>(null)
  const [optMessage, setOptMessage] = useState<string | null>(null)
  const stopRef = useRef(false)
  const pacerRef = useRef({ next: 0, nextDeep: 0 })
  const memoRef = useRef(new Map<string, SimResult>())

  const [rallyRunning, setRallyRunning] = useState(false)
  const [rallyPhase, setRallyPhase] = useState<"heroes" | "solo" | "team" | "confirm">("heroes")
  const [rallyDone, setRallyDone] = useState(0)
  const [rallyTotal, setRallyTotal] = useState(0)
  const [rallyResult, setRallyResult] = useState<RallyOptimum | null>(null)
  const [rallyMessage, setRallyMessage] = useState<string | null>(null)
  const searching = optRunning || rallyRunning
  const [catalog, setCatalog] = useState<SimCatalog | null>(null)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [genInput, setGenInput] = useState<number | null>(null)
  const [excluded, setExcluded] = useState<string[]>([])
  const [starIn, setStarIn] = useState("")
  const [widgetIn, setWidgetIn] = useState("")
  const [joinerLvIn, setJoinerLvIn] = useState("5")
  const rally = base !== null && isRally(base.request)

  // Le catalogue (héros, générations, limites) est lu une fois par semaine, à l'ouverture d'un rapport de ralliement.
  useEffect(() => {
    if (!rally || !token || catalog) return
    let live = true
    void loadResource("sim-catalog", WEEK, async () => parseCatalog(await fetchSimCatalog(token))).then((loaded) => {
      if (!live) return
      if (loaded.value) setCatalog(loaded.value)
      else setCatalogError(errorText(loaded.error ?? "http"))
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rally, token, catalog])

  const maxGen = catalog ? Math.max(1, ...catalog.heroes.map((h) => h.generation)) : 1
  const gen =
    genInput ??
    (catalog && base ? Math.min(maxGen, Math.max(reportGeneration(base.request, catalog), rosterGeneration(roster))) : maxGen)
  const starLv = catalog ? levelInput(starIn, 1, catalog.maxStar) : undefined
  const widgetLv = catalog ? levelInput(widgetIn, 0, catalog.maxWidget) : undefined
  const joinerLv = levelInput(joinerLvIn, 1, 5)
  const levelsOk =
    joinerLv !== undefined &&
    (useMine || ((starIn.trim() === "" || starLv !== undefined) && (widgetIn.trim() === "" || widgetLv !== undefined)))

  // Quitter le module arrête une recherche en cours.
  useEffect(
    () => () => {
      stopRef.current = true
    },
    []
  )

  const errorText = (kind: ApiErrorKind): string => (kind === "not_found" ? T.notFound : E[kind])

  const setMixInputs = (m: Mix) =>
    setPercents({ infantry: String(pct(m.infantry)), cavalry: String(pct(m.cavalry)), archer: String(pct(m.archer)) })

  /** Une simulation ; sur 429 ou 503, attend le délai demandé puis recommence. */
  const simulate = async (body: unknown, tk: string): Promise<SimResult> => {
    for (;;) {
      try {
        return parseSimResult(await simulateBattle(body, tk))
      } catch (e) {
        if (e instanceof ApiError && (e.kind === "rate_limited" || e.kind === "busy") && !stopRef.current) {
          await sleep((e.retryAfterSec ?? 30) * 1000 + 500)
          continue
        }
        throw e
      }
    }
  }

  /**
   * Une simulation au rythme permis par l'API : les départs sont espacés (60 / min, 12 / min
   * au-delà de 100 combats) sans attendre la réponse précédente en plus. Une requête déjà
   * jouée n'est pas renvoyée : la même requête donne toujours le même résultat.
   */
  const paced = async (body: Record<string, unknown>, tk: string): Promise<SimResult> => {
    const key = JSON.stringify(body)
    const hit = memoRef.current.get(key)
    if (hit) return hit
    const deep = typeof body.runs === "number" && body.runs > QUICK_RUNS
    const now = Date.now()
    const p = pacerRef.current
    let at = Math.max(now, p.next)
    if (deep) at = Math.max(at, p.nextDeep)
    p.next = at + GAP_MS
    if (deep) p.nextDeep = at + DEEP_GAP_MS
    if (at > now) await sleep(at - now)
    if (stopRef.current) throw new Error("stopped")
    const r = await simulate(body, tk)
    memoRef.current.set(key, r)
    return r
  }

  const loadReport = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!token || busy || searching) return
    const id = cleanMailId(mailInput)
    if (id === null) {
      setInputError(T.invalidMail)
      return
    }
    setInputError(null)
    setReportError(null)
    setBusy(true)
    const loaded = await loadResource(`sim-report:${id}`, DAY, async () => {
      const raw = await simulateReport(id, token)
      const request = extractRequest(raw)
      if (!request) throw new ApiError("http", 200)
      return { result: parseSimResult(raw), request }
    })
    setBusy(false)
    if (!loaded.value) {
      setReportError(loaded.error === "http" ? T.noArmy : errorText(loaded.error ?? "http"))
      return
    }
    const totals = typeTotals(loaded.value.request)
    memoRef.current.clear()
    setBase({ mailId: id, request: loaded.value.request, result: loaded.value.result, totals })
    setMixInputs(mixOf(totals))
    setManual(null)
    setManualError(null)
    setOptResult(null)
    setOptMessage(null)
    setRallyResult(null)
    setRallyMessage(null)
    setGenInput(null)
  }

  const typedMix = mixFromPercents({
    infantry: Number(percents.infantry || 0),
    cavalry: Number(percents.cavalry || 0),
    archer: Number(percents.archer || 0),
  })
  const typedSum = TROOP_TYPES.reduce((s, k) => s + Number(percents[k] || 0), 0)
  // Un type absent du rapport ne peut pas être créé.
  const typedOk = !!typedMix && !!base && TROOP_TYPES.every((k) => typedMix[k] === 0 || base.totals[k] > 0)

  const runManual = async () => {
    if (!token || !base || !typedMix || manualBusy || searching) return
    setManualBusy(true)
    setManualError(null)
    try {
      const result = await paced(applyMix(base.request, typedMix, QUICK_RUNS), token)
      setManual({ mix: typedMix, result })
    } catch (e) {
      setManualError(errorText(kindOf(e)))
    }
    setManualBusy(false)
  }

  const runOptimum = async () => {
    if (!token || !base || searching) return
    const types = typesIn(base.totals)
    stopRef.current = false
    setOptRunning(true)
    setOptResult(null)
    setOptMessage(null)
    const tried: Tried[] = []
    let done = 0
    const tick = () => setOptDone(++done)
    const top = (): Tried => tried.reduce((b, t) => (better(t.result, b.result) ? t : b), tried[0])
    const pass = async (mixes: Mix[]) => {
      for (const mix of mixes) {
        if (tried.some((t) => sameMix(t.mix, mix))) continue
        tried.push({ mix, result: await paced(applyMix(base.request, mix, QUICK_RUNS), token) })
        tick()
      }
    }
    // La répartition réelle sur 1 000 combats ne dépend pas de la recherche : elle part tout de suite.
    const realMix = mixOf(base.totals)
    const realP = paced(applyMix(base.request, realMix, DEEP_RUNS), token)
    realP.catch(() => undefined)
    try {
      // 1. Grille à 20 %, puis 2. affinage à 10 % et 3. à 5 % autour du meilleur point.
      const grid = gridMixes(0.2, types)
      setOptPhase(1)
      setOptDone(0)
      setOptTotal(grid.length + OPT_EXTRA)
      await pass(grid)
      setOptPhase(2)
      const near10 = nearMixes(top().mix, 0.1, 0.1, types)
      setOptTotal(done + near10.length + 6 + FINALISTS + 1)
      await pass(near10)
      setOptPhase(3)
      const near5 = nearMixes(top().mix, 0.05, 0.05, types)
      setOptTotal(done + near5.length + FINALISTS + 1)
      await pass(near5)
      // 4. Les meilleures et la répartition réelle, sur 1 000 combats.
      setOptPhase(4)
      const ranked = [...tried].sort((a, b) => (better(a.result, b.result) ? -1 : better(b.result, a.result) ? 1 : 0))
      const finalists = ranked.slice(0, FINALISTS).map((t) => t.mix)
      setOptTotal(done + finalists.length + 1)
      const checked: Tried[] = []
      for (const mix of finalists) {
        checked.push({ mix, result: await paced(applyMix(base.request, mix, DEEP_RUNS), token) })
        tick()
      }
      const real: Tried = { mix: realMix, result: await realP }
      tick()
      const best = checked.reduce<Tried>((b, t) => (better(t.result, b.result) ? t : b), checked[0])
      setOptResult({ best: better(best.result, real.result) ? best : real, real: real.result })
    } catch (e) {
      setOptMessage(e instanceof Error && e.message === "stopped" ? T.optStopped : errorText(kindOf(e)))
    }
    setOptRunning(false)
  }

  const runRally = async () => {
    if (!token || !base || !catalog || searching || !levelsOk || joinerLv === undefined) return
    stopRef.current = false
    setRallyRunning(true)
    setRallyResult(null)
    setRallyMessage(null)
    let done = 0
    const step = async (body: Record<string, unknown>): Promise<SimResult> => {
      const r = await paced(body, token)
      setRallyDone(++done)
      return r
    }
    // Une arme défensive ne joue pas en attaque : elle est mise à 0 pour tous les héros comparés.
    const fix = (hs: Record<string, unknown>[]) => attackWidgets(hs, catalog)
    const req = base.request
    const realHeroes = fix(leaderHeroes(req))
    const realJoiners = joinersOf(req)
    // Le rapport sur 1 000 combats ne dépend pas de la recherche : il part tout de suite.
    const realP = paced(withJoiners(withHeroes(req, realHeroes, DEEP_RUNS), realJoiners, DEEP_RUNS), token)
    realP.catch(() => undefined)
    try {
      // Seuls les héros des générations débloquées et non exclus par le joueur sont essayés.
      const usable = availableHeroes(catalog, gen, excluded)
      const pool = joinerCandidates(catalog, usable)
      const levels = { star: starLv, widget: widgetLv }
      // Leader : les héros renseignés (à leurs niveaux), sinon les héros disponibles aux niveaux choisis ici.
      const leaders = useMine ? catalog.heroes.filter((h) => roster[h.name]) : usable
      const levelsOf = (name: string) => (useMine && roster[name] ? roster[name] : levels)
      const counted = catalog.joinersCounted
      const shortSize = Math.min(JOINER_SHORTLIST, pool.length)
      setRallyDone(0)
      setRallyTotal(
        1 +
          realHeroes.reduce((n, h) => n + heroCandidates(catalog, h, [], leaders).length, 0) +
          1 +
          pool.length +
          shortSize * Math.max(0, counted - 1) +
          2
      )

      // 1. Héros du leader : chaque place à son tour, les autres fixées.
      setRallyPhase("heroes")
      let heroes = realHeroes
      let bestRes = await step(withHeroes(req, heroes, QUICK_RUNS))
      for (let i = 0; i < heroes.length; i++) {
        const taken = heroes.map(heroName)
        for (const cand of heroCandidates(catalog, heroes[i], taken, leaders)) {
          const trial = fix(heroes.map((h, j) => (j === i ? swapHero(h, cand, levelsOf(cand.name)) : h)))
          const r = await step(withHeroes(req, trial, QUICK_RUNS))
          if (better(r, bestRes)) {
            bestRes = r
            heroes = trial
          }
        }
      }
      const reqHeroes = withHeroes(req, heroes, QUICK_RUNS)

      // 2. Sans joiner, puis chaque joiner seul : c'est aussi le premier tour de l'équipe.
      setRallyPhase("solo")
      const none = await step(withJoiners(reqHeroes, [], QUICK_RUNS))
      const solo: { hero: string; result: SimResult }[] = []
      for (const cand of pool) {
        solo.push({ hero: cand.name, result: await step(withJoiners(reqHeroes, [{ hero: cand.name, level: joinerLv }], QUICK_RUNS)) })
      }
      solo.sort((a, b) => (better(a.result, b.result) ? -1 : better(b.result, a.result) ? 1 : 0))
      const shortlist = solo.slice(0, shortSize).map((x) => x.hero)

      // 3. Équipe : on ajoute à chaque tour le joiner qui aide le plus (doublons permis).
      // Un joiner n'est gardé que s'il améliore le résultat (un double qui ne se cumule pas est écarté).
      setRallyPhase("team")
      let team: Joiner[] = []
      let teamRes = none
      if (solo.length > 0 && better(solo[0].result, none)) {
        team = [{ hero: solo[0].hero, level: joinerLv }]
        teamRes = solo[0].result
        for (let k = 1; k < counted; k++) {
          let pick: { team: Joiner[]; result: SimResult } | null = null
          for (const hero of shortlist) {
            const trial = [...team, { hero, level: joinerLv }]
            const r = await step(withJoiners(reqHeroes, trial, QUICK_RUNS))
            if (!pick || better(r, pick.result)) pick = { team: trial, result: r }
          }
          if (!pick || !better(pick.result, teamRes)) break
          team = pick.team
          teamRes = pick.result
        }
      }

      // 4. Rapport contre meilleur choix, sur 1 000 combats.
      setRallyPhase("confirm")
      const best = await step(withJoiners(withHeroes(req, heroes, DEEP_RUNS), team, DEEP_RUNS))
      const real = await realP
      setRallyDone(++done)
      const win = better(best, real)
      setRallyResult({
        heroes: (win ? heroes : realHeroes).map(heroName),
        joiners: win ? team : realJoiners,
        best: win ? best : real,
        real,
        realHeroes: realHeroes.map(heroName),
        realJoiners,
        counted,
      })
    } catch (e) {
      setRallyMessage(e instanceof Error && e.message === "stopped" ? T.optStopped : errorText(kindOf(e)))
    }
    setRallyRunning(false)
  }

  const total = base ? totalOf(base.totals) : 0
  /** Le plus haut tier d'un type dans l'armée de l'attaquant (pour son icône). */
  const topTier = (k: TroopType): number => (base ? troopRows(base.request, "attacker", k)[0]?.tier ?? 10 : 10)
  const gridSize = base ? gridMixes(0.2, typesIn(base.totals)).length : 0

  const resultRows = (r: SimResult, title: string): ReactNode => (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">{title}</p>
      <Row label={T.winChance} value={`${fmt(r.win.attacker, locale, 1)} %`} />
      {r.defenderLost !== null && <Row label={T.lossesDealt} value={fmt(Math.round(r.defenderLost), locale)} />}
      {r.attackerLost !== null && <Row label={T.lossesTaken} value={fmt(Math.round(r.attackerLost), locale)} />}
    </div>
  )

  return (
    <div className="space-y-4">
      <Card className="gap-3 border-border/50 bg-card py-4">
        <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{T.reportTitle}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 px-4">
          <p className="text-sm leading-relaxed text-muted-foreground">{T.intro}</p>
          <form onSubmit={loadReport} className="flex gap-2">
            <label htmlFor="battle-mail" className="sr-only">
              {T.mailLabel}
            </label>
            <Input
              id="battle-mail"
              inputMode="numeric"
              autoComplete="off"
              placeholder={T.mailHint}
              value={mailInput}
              disabled={!token}
              onChange={(e) => setMailInput(e.target.value.replace(/\D/g, "").slice(0, 25))}
              className="h-11 flex-1"
            />
            <Button type="submit" disabled={!token || busy || searching || mailInput === ""} className="h-11 shrink-0 px-5">
              {busy ? T.simulating : T.simulate}
            </Button>
          </form>
          {inputError && <p className="text-sm text-destructive">{inputError}</p>}
          {reportError && <p className="text-sm text-destructive">{reportError}</p>}
          {token === null && <p className="text-sm text-muted-foreground">{T.needToken}</p>}
        </CardContent>
      </Card>

      {base && (
        <Card className="gap-3 border-border/50 bg-card py-4">
          <CardContent className="space-y-4 px-4">
            {base.result.actual && (
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.realFight}</p>
                {base.result.actual.winner && <Row label="" value={T.side[base.result.actual.winner]} strong />}
                {base.result.actual.defenderLost !== null && (
                  <Row label={T.lossesDealt.replace(/ \(.*\)$/, "")} value={fmt(base.result.actual.defenderLost, locale)} />
                )}
                {base.result.actual.attackerLost !== null && (
                  <Row label={T.lossesTaken.replace(/ \(.*\)$/, "")} value={fmt(base.result.actual.attackerLost, locale)} />
                )}
              </div>
            )}
            {resultRows(base.result, T.simFight(base.result.runs ?? QUICK_RUNS))}
            <div className="space-y-1 border-t border-border/50 pt-3">
              <ArmyBlock request={base.request} side="attacker" title={T.composition} labels={T.troop} locale={locale} />
            </div>
            <div className="space-y-2 border-t border-border/50 pt-3">
              <ArmyBlock request={base.request} side="defender" title={T.defenderTroops} labels={T.troop} locale={locale} />
            </div>
          </CardContent>
        </Card>
      )}

      {base && (
        <Card className="gap-3 border-border/50 bg-card py-4">
          <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{T.manualTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 px-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{T.manualHint}</p>
            <div className="grid grid-cols-3 gap-2">
              {TROOP_TYPES.map((k) => (
                <label key={k} className="space-y-1">
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <TroopIcon type={k} tier={topTier(k)} size={22} className={base.totals[k] <= 0 ? "opacity-40 grayscale" : ""} />
                    {T.troop[k]} %
                  </span>
                  <Input
                    inputMode="numeric"
                    value={percents[k]}
                    disabled={base.totals[k] <= 0}
                    onChange={(e) => setPercents((p) => ({ ...p, [k]: e.target.value.replace(/\D/g, "").slice(0, 3) }))}
                    className="h-11"
                  />
                </label>
              ))}
            </div>
            <p className={typedSum === 100 ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>{T.sum(typedSum)}</p>
            <Button
              type="button"
              onClick={runManual}
              disabled={!token || !typedOk || manualBusy || searching}
              className="h-11 w-full"
            >
              {manualBusy ? T.simulating : T.simulateMix}
            </Button>
            {manualError && <p className="text-sm text-destructive">{manualError}</p>}
            {manual &&
              resultRows(
                manual.result,
                `${pct(manual.mix.infantry)} / ${pct(manual.mix.cavalry)} / ${pct(manual.mix.archer)} · ${T.simFight(manual.result.runs ?? QUICK_RUNS)}`
              )}
          </CardContent>
        </Card>
      )}

      {base && (
        <Card className="gap-3 border-border/50 bg-card py-4">
          <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{T.optTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 px-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{T.optIntro(gridSize + OPT_EXTRA)}</p>
            {optRunning ? (
              <div className="space-y-2">
                <p className="text-sm">
                  {T.optPhase[optPhase]} · {T.optProgress(optDone, optTotal)}
                </p>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-300"
                    style={{ width: `${optTotal > 0 ? Math.min(100, (optDone / optTotal) * 100) : 0}%` }}
                  />
                </div>
                <Button type="button" variant="outline" onClick={() => (stopRef.current = true)} className="h-11 w-full">
                  {T.optStop}
                </Button>
              </div>
            ) : (
              <Button type="button" onClick={runOptimum} disabled={!token || manualBusy || busy || rallyRunning} className="h-11 w-full">
                {T.optStart}
              </Button>
            )}
            {optMessage && <p className="text-sm text-muted-foreground">{optMessage}</p>}
            {optResult && (
              <div className="space-y-3 border-t border-border/50 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.optBest}</p>
                <p className="text-2xl font-black tabular-nums">
                  {pct(optResult.best.mix.infantry)} / {pct(optResult.best.mix.cavalry)} / {pct(optResult.best.mix.archer)}
                </p>
                {TROOP_TYPES.map((k) => (
                  <div key={k} className="flex items-center gap-2 text-sm">
                    <TroopIcon type={k} tier={topTier(k)} size={28} />
                    <span className="flex-1 text-muted-foreground">{T.troop[k]}</span>
                    <span className="font-semibold tabular-nums">{fmt(Math.round(total * optResult.best.mix[k]), locale)}</span>
                  </div>
                ))}
                {resultRows(optResult.best.result, T.optConfirmed)}
                <p className="text-sm leading-relaxed">
                  {sameMix(optResult.best.mix, mixOf(base.totals)) || optResult.best.result === optResult.real
                    ? T.optSame
                    : T.optVsReal(gainText(optResult.best.result, optResult.real, locale))}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMixInputs(optResult.best.mix)}
                  className="h-11 w-full"
                >
                  {T.optApply}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {rally && (
        <Card className="gap-3 border-border/50 bg-card py-4">
          <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{T.rallyTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 px-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{T.rallyIntro(rallyResult?.counted ?? 4)}</p>
            {catalogError && <p className="text-sm text-muted-foreground">{catalogError}</p>}
            <div className="space-y-2 rounded-lg border border-border/50 p-3">
              {useMine ? (
                <>
                  <div className="flex -space-x-2">
                    {Object.keys(roster)
                      .slice(0, 8)
                      .map((n) => (
                        <HeroAvatar key={n} name={n} size={28} className="ring-2 ring-card" />
                      ))}
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">{HT.simUsing(ownedCount(roster))}</p>
                </>
              ) : (
                <p className="text-xs leading-relaxed text-muted-foreground">{HT.simEmpty}</p>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => openSettingsSection("heroes")}
                disabled={searching}
                className="h-10 w-full"
              >
                {HT.simButton}
              </Button>
            </div>
            {catalog && !rallyRunning && (
              <div className="space-y-3 rounded-lg border border-border/50 p-3">
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">{T.rallyGen}</span>
                  <select
                    id="rally-gen"
                    value={gen}
                    onChange={(e) => setGenInput(Number(e.target.value))}
                    className="h-9 rounded-md border border-border bg-background px-2 text-sm"
                  >
                    {Array.from({ length: maxGen }, (_, i) => i + 1).map((g) => (
                      <option key={g} value={g}>
                        {T.rallyGenOption(g)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(useMine
                    ? ([["rally-joiner-lv", T.rallyJoinerLv, joinerLvIn, setJoinerLvIn, "1–5"]] as const)
                    : ([
                        ["rally-star", T.rallyStar, starIn, setStarIn, "="],
                        ["rally-widget", T.rallyWidget, widgetIn, setWidgetIn, "="],
                        ["rally-joiner-lv", T.rallyJoinerLv, joinerLvIn, setJoinerLvIn, "1–5"],
                      ] as const)
                  ).map(([id, label, value, set, hint]) => (
                    <label key={id} className="space-y-1">
                      <span className="block text-xs text-muted-foreground">{label}</span>
                      <Input
                        id={id}
                        inputMode="numeric"
                        value={value}
                        placeholder={hint}
                        onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 2))}
                        className="h-10 text-center"
                      />
                    </label>
                  ))}
                </div>
                {!useMine && <p className="text-xs text-muted-foreground">{T.rallySame2}</p>}
                {!levelsOk && <p className="text-xs text-destructive">{T.rallyLevelsBad(catalog.maxStar, catalog.maxWidget)}</p>}
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">{useMine ? T.rallyJoinersOwned : T.rallyOwned}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {catalog.heroes
                      .filter((h) => h.generation <= gen && h.rarity !== "rare")
                      .sort((a, b) => a.generation - b.generation || a.name.localeCompare(b.name))
                      .map((h) => {
                        const off = excluded.includes(h.name)
                        return (
                          <button
                            key={h.name}
                            type="button"
                            aria-pressed={!off}
                            onClick={() => setExcluded((x) => (off ? x.filter((n) => n !== h.name) : [...x, h.name]))}
                            className={
                              off
                                ? "flex items-center gap-1.5 rounded-full border border-border/50 py-0.5 pl-0.5 pr-2.5 text-xs text-muted-foreground line-through opacity-60"
                                : "flex items-center gap-1.5 rounded-full border border-primary/60 bg-primary/10 py-0.5 pl-0.5 pr-2.5 text-xs"
                            }
                          >
                            <HeroAvatar name={h.name} size={22} className="rounded-full" />
                            {h.name}
                          </button>
                        )
                      })}
                  </div>
                </div>
              </div>
            )}
            {rallyRunning ? (
              <div className="space-y-2">
                <p className="text-sm">
                  {T.rallyPhase[rallyPhase]} · {T.optProgress(rallyDone, rallyTotal)}
                </p>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-300"
                    style={{ width: `${rallyTotal > 0 ? Math.min(100, (rallyDone / rallyTotal) * 100) : 0}%` }}
                  />
                </div>
                <Button type="button" variant="outline" onClick={() => (stopRef.current = true)} className="h-11 w-full">
                  {T.optStop}
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                onClick={runRally}
                disabled={!token || !catalog || !levelsOk || manualBusy || busy || optRunning}
                className="h-11 w-full"
              >
                {T.rallyStart}
              </Button>
            )}
            {rallyMessage && <p className="text-sm text-muted-foreground">{rallyMessage}</p>}
            {rallyResult && (
              <div className="space-y-3 border-t border-border/50 pt-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.rallyHeroes}</p>
                  <p className="text-xs text-muted-foreground">{T.rallyBest}</p>
                  <HeroStrip names={rallyResult.heroes} />
                  <p className="pt-1 text-xs text-muted-foreground">{T.rallyNow}</p>
                  <HeroStrip names={rallyResult.realHeroes} size={32} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.rallyJoiners(rallyResult.counted)}</p>
                  <p className="text-xs text-muted-foreground">{T.rallyBest}</p>
                  <HeroStrip names={rallyResult.joiners.map((j) => j.hero)} />
                  {rallyResult.joiners.length < rallyResult.counted && rallyResult.best !== rallyResult.real && (
                    <p className="text-xs text-muted-foreground">{T.rallyFree(rallyResult.counted - rallyResult.joiners.length)}</p>
                  )}
                  <p className="pt-1 text-xs text-muted-foreground">{T.rallyNow}</p>
                  <HeroStrip names={rallyResult.realJoiners.map((j) => j.hero)} size={32} />
                </div>
                {resultRows(rallyResult.best, T.optConfirmed)}
                <p className="text-sm leading-relaxed">
                  {rallyResult.best === rallyResult.real
                    ? T.rallySame
                    : T.rallyVsReal(gainText(rallyResult.best, rallyResult.real, locale))}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">{T.rallyCaveat}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {base && <p className="px-1 text-xs leading-relaxed text-muted-foreground">{T.caveat}</p>}
    </div>
  )
}

function gainText(best: SimResult, real: SimResult, locale: string): string {
  if (best.defenderLost === null || real.defenderLost === null || real.defenderLost <= 0) return "—"
  const g = ((best.defenderLost - real.defenderLost) / real.defenderLost) * 100
  return `${g >= 0 ? "+" : ""}${fmt(g, locale, 1)} %`
}

/** Les troupes d'un camp : une icône par type (au plus haut tier), puis le détail tier / TG. */
function ArmyBlock({
  request,
  side,
  title,
  labels,
  locale,
}: {
  request: Record<string, unknown>
  side: "attacker" | "defender"
  title: string
  labels: Record<TroopType, string>
  locale: string
}) {
  const totals = sideTotals(request, side)
  const sum = totalOf(totals)
  const types = TROOP_TYPES.filter((k) => totals[k] > 0)
  if (types.length === 0) return null
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">{title}</p>
      {types.map((k) => {
        const rows = troopRows(request, side, k)
        return (
          <div key={k} className="rounded-lg border border-border/50 p-2" data-army={`${side}-${k}`}>
            <div className="flex items-center gap-2">
              <TroopIcon type={k} tier={rows[0]?.tier ?? 10} size={36} />
              <span className="flex-1 text-sm font-semibold">{labels[k]}</span>
              <span className="text-sm font-semibold tabular-nums">
                {fmt(totals[k], locale)} · {sum > 0 ? pct(totals[k] / sum) : 0} %
              </span>
            </div>
            <div className="mt-1 space-y-0.5 pl-11">
              {rows.map((r, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <TroopIcon type={k} tier={r.tier} size={20} />
                  <span className="flex-1">
                    T{r.tier} · TG{r.tg}
                  </span>
                  <span className="tabular-nums">{fmt(r.count, locale)}</span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={strong ? "text-base font-black" : "font-semibold tabular-nums"}>{value}</span>
    </div>
  )
}
