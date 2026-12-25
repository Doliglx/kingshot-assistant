"use client"

// Module « Simulateur de combat » : rejoue avec le simulateur jeablist (Premium) un rapport partagé
// dans le chat, lu sur des captures ou saisi à la main, et cherche aussitôt la meilleure configuration
// (héros du leader, joiners, répartition). Un menu mène à chaque fonction, sur sa propre page ;
// le joueur testé (1 ou 2) est choisi une fois pour toutes.

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useSettings } from "@/components/app-settings"
import { fmt } from "@/components/screens/parts"
import { useToken } from "@/lib/jeablist/hooks"
import { loadResource, peekResource } from "@/lib/jeablist/cache"
import { ApiError, type ApiErrorKind } from "@/lib/jeablist/api"
import { fetchSimCatalog, simulateBattle, simulateReport } from "@/lib/jeablist/service"
import {
  TROOP_TYPES,
  applyMix,
  availableHeroes,
  cleanMailId,
  extractRequest,
  hashText,
  heroName,
  leaderHeroes,
  levelInput,
  mixFromPercents,
  mixOf,
  otherCamp,
  outcome,
  parseCatalog,
  parseSimResult,
  reportGeneration,
  sideTotals,
  troopRows,
  usesJoiners,
  type Camp,
  type Mix,
  type SimCatalog,
  type SimResult,
  type TroopType,
} from "@/lib/battle-logic"
import { QUICK_RUNS, estimateCalls, findBest, mixCounts, type BestConfig, type SearchOptions, type SearchPhase } from "@/lib/battle-search"
import { release, reserve, type Pacer } from "@/lib/battle-pacer"
import { joinerAlerts } from "@/lib/battle-alerts"
import { SCREEN_TEXT } from "@/lib/locales/screens"
import { BATTLE_TEXT } from "@/lib/locales/battle"
import { BATTLE_LAB_TEXT } from "@/lib/locales/battle-lab"
import { BATTLE_REPORT_TEXT } from "@/lib/locales/battle-report"
import { BATTLE_MENU_TEXT, FIGHT_SOURCES, type FightSource, type SimFunction } from "@/lib/locales/battle-menu"
import { HEROES_TEXT } from "@/lib/locales/heroes"
import { AlertsCard, FightCard, Row } from "@/components/battle-fight"
import { BackLink, FightSummary, RunningBar, SimMenu } from "@/components/battle-menu"
import { HeroAvatar, HeroStrip } from "@/components/hero-avatar"
import { HeroDuel } from "@/components/hero-duel"
import { StatPrioritiesCard } from "@/components/stat-priorities"
import { AllRoundCard } from "@/components/all-round"
import { ManualFightForm } from "@/components/manual-fight"
import { CaptureButton, type Captured } from "@/components/report-capture"
import { FrakExport } from "@/components/frak-export"
import { Choice, PlayerChoice, playerNumber, type BattleRunner, type PlayerPick } from "@/components/battle-run"
import { TroopIcon } from "@/components/troop-icon"
import { useRoster } from "@/components/hero-roster-panel"
import type { ManualFight } from "@/lib/battle-manual"
import { sidesFromFight, sidesFromManual } from "@/lib/frak-json"
import { ownedCount, rosterGeneration } from "@/lib/hero-roster"
import { openSettingsSection } from "@/lib/nav-intent"
import { onBack } from "@/lib/back-stack"

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

interface Base {
  /** ID de mail du rapport, ou « manual:… » pour un combat saisi à la main. */
  mailId: string
  request: Record<string, unknown>
  result: SimResult
  /** Le camp du joueur 1. */
  first: Camp
  /** La saisie d'origine, si le combat ne vient pas d'un ID. */
  entry: ManualFight | null
}

interface Tried {
  camp: Camp
  mix: Mix
  result: SimResult
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const pct = (x: number) => Math.round(x * 100)
const kindOf = (e: unknown): ApiErrorKind => (e instanceof ApiError ? e.kind : "network")

export function BattleSimModule() {
  const { lang, locale } = useSettings()
  const token = useToken()
  const T = BATTLE_TEXT[lang]
  const L = BATTLE_LAB_TEXT[lang]
  const R = BATTLE_REPORT_TEXT[lang]
  const HT = HEROES_TEXT[lang]
  const M = BATTLE_MENU_TEXT[lang]
  const E = SCREEN_TEXT[lang].home.errors
  const roster = useRoster()
  /** Ce qui est à l'écran : le choix du combat, le menu, ou une fonction. */
  const [view, setView] = useState<"source" | "menu" | SimFunction>("source")
  const [source, setSource] = useState<FightSource>("id")
  const rootRef = useRef<HTMLDivElement>(null)
  const [mailInput, setMailInput] = useState("")
  const [inputError, setInputError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [reportError, setReportError] = useState<string | null>(null)
  const [base, setBase] = useState<Base | null>(null)
  /** Le joueur testé, commun à toutes les cartes. */
  const [camp, setCamp] = useState<Camp>("attacker")
  const first = base?.first ?? "attacker"
  /** Héros du leader pris dans « Mes héros » : par défaut pour le joueur 1 seulement. */
  const [mineFor, setMineFor] = useState<Partial<Record<Camp, boolean>>>({})
  const hasRoster = ownedCount(roster) > 0
  const useMine = hasRoster && (mineFor[camp] ?? camp === first)

  const [percents, setPercents] = useState<Record<TroopType, string>>({ infantry: "", cavalry: "", archer: "" })
  const [manual, setManual] = useState<Tried | null>(null)
  const [manualBusy, setManualBusy] = useState(false)
  const [manualError, setManualError] = useState<string | null>(null)

  const [catalog, setCatalog] = useState<SimCatalog | null>(null)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [genInputs, setGenInputs] = useState<Partial<Record<Camp, number>>>({})
  const [excludedBy, setExcludedBy] = useState<Partial<Record<Camp, string[]>>>({})
  const excluded = excludedBy[camp] ?? []
  const [starIn, setStarIn] = useState("")
  const [widgetIn, setWidgetIn] = useState("")
  const [joinerLvIn, setJoinerLvIn] = useState("5")
  const [showOptions, setShowOptions] = useState(false)

  const [running, setRunning] = useState(false)
  /** L'analyse en cours (comparaison, stats, passe-partout). Une seule série de simulations à la fois. */
  const [active, setActive] = useState<"duel" | "stats" | "allround" | null>(null)
  const locked = running || active !== null
  /** Le combat lu sur les dernières captures, et le numéro de cette lecture (une nouvelle remplace le formulaire). */
  const [captured, setCaptured] = useState<{ n: number; read: Captured } | null>(null)
  const [phase, setPhase] = useState<SearchPhase>("stats")
  const [done, setDone] = useState(0)
  const [total, setTotal] = useState(0)
  const [bests, setBests] = useState<Partial<Record<Camp, { config: BestConfig; at: number; cached: boolean }>>>({})
  const best = bests[camp] ?? null
  const [bestMessage, setBestMessage] = useState<string | null>(null)

  /** Faux une fois le module quitté. */
  const aliveRef = useRef(true)
  /** Numéro de la recherche en cours : l'arrêter le change, et ses appels encore en attente ne partent plus. */
  const runRef = useRef(0)
  const pacerRef = useRef<Pacer>({ next: 0, nextDeep: 0 })
  const memoRef = useRef(new Map<string, SimResult>())
  const autoRef = useRef<string | null>(null)

  const errorText = (kind: ApiErrorKind): string => (kind === "not_found" ? T.notFound : E[kind])

  // Le catalogue (héros, générations, limites) est lu une fois par semaine, dès qu'un rapport est ouvert.
  useEffect(() => {
    if (!base || !token || catalog) return
    let live = true
    void loadResource("sim-catalog", WEEK, async () => parseCatalog(await fetchSimCatalog(token))).then((loaded) => {
      if (!live) return
      if (loaded.value) setCatalog(loaded.value)
      else setCatalogError(`${T.catalogNeeded} ${errorText(loaded.error ?? "http")}`)
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, token, catalog])

  // Une page s'ouvre toujours par le haut.
  useLayoutEffect(() => {
    let box: HTMLElement | null = rootRef.current
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement
    if (box) box.scrollTop = 0
  }, [view])

  // Retour (bouton Android, flèche du haut ou Échap) : d'une page vers le menu, avant de quitter le module.
  const nested = view !== "menu" && base !== null
  useEffect(() => (nested ? onBack(() => setView("menu")) : undefined), [nested])

  // Quitter le module arrête une recherche en cours.
  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const rally = base !== null && usesJoiners(base.request, camp)
  const totals = base ? sideTotals(base.request, camp) : { infantry: 0, cavalry: 0, archer: 0 }
  const maxGen = catalog ? Math.max(1, ...catalog.heroes.map((h) => h.generation)) : 1
  const gen =
    genInputs[camp] ??
    (catalog && base ? Math.min(maxGen, Math.max(reportGeneration(base.request, catalog, camp), useMine ? rosterGeneration(roster) : 1)) : maxGen)
  const starLv = catalog ? levelInput(starIn, 1, catalog.maxStar) : undefined
  const widgetLv = catalog ? levelInput(widgetIn, 0, catalog.maxWidget) : undefined
  const joinerLv = levelInput(joinerLvIn, 1, 5)
  const levelsOk =
    joinerLv !== undefined &&
    (useMine || ((starIn.trim() === "" || starLv !== undefined) && (widgetIn.trim() === "" || widgetLv !== undefined)))

  const searchOptions = (): SearchOptions | null => {
    if (!catalog || joinerLv === undefined || !levelsOk) return null
    const usable = availableHeroes(catalog, gen, excluded)
    const generic = { star: starLv, widget: widgetLv }
    return {
      // Leader : les héros renseignés (à leurs niveaux), sinon les héros disponibles aux niveaux choisis ici.
      leaders: useMine ? catalog.heroes.filter((h) => roster[h.name]) : usable,
      joinerPool: usable,
      levelsOf: (name) => (useMine && roster[name] ? roster[name] : generic),
      joinerLevel: joinerLv,
      camp,
    }
  }

  /** Clé du résultat gardé : le rapport et toutes les options qui changent la recherche. */
  const bestKey = (mailId: string) =>
    `sim-best3:${mailId}:${camp}:${hashText(
      JSON.stringify({ gen, excluded: [...excluded].sort(), joinerLv, starLv, widgetLv, roster: useMine ? roster : null })
    )}`

  const setMixInputs = (m: Mix) =>
    setPercents({ infantry: String(pct(m.infantry)), cavalry: String(pct(m.cavalry)), archer: String(pct(m.archer)) })

  /** Une simulation ; sur 429 ou 503, attend le délai demandé puis recommence. */
  const simulate = async (body: unknown, tk: string, stopped: () => boolean): Promise<SimResult> => {
    for (;;) {
      try {
        return parseSimResult(await simulateBattle(body, tk))
      } catch (e) {
        if (e instanceof ApiError && (e.kind === "rate_limited" || e.kind === "busy") && !stopped()) {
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
  const paced = async (body: Record<string, unknown>, tk: string, run?: number): Promise<SimResult> => {
    const stopped = () => !aliveRef.current || (run !== undefined && run !== runRef.current)
    const key = JSON.stringify(body)
    const hit = memoRef.current.get(key)
    if (hit) return hit
    const deep = typeof body.runs === "number" && body.runs > QUICK_RUNS
    const now = Date.now()
    const at = reserve(pacerRef.current, deep, now)
    // Attente par petits pas : un arrêt répond tout de suite, même pour un appel prévu plus tard.
    for (let left = at - now; left > 0 && !stopped(); left = at - Date.now()) await sleep(Math.min(left, 200))
    if (stopped()) throw new Error("stopped")
    const r = await simulate(body, tk, stopped)
    memoRef.current.set(key, r)
    return r
  }

  /** Arrête la recherche ; les créneaux réservés par les appels jamais envoyés sont libérés. */
  const stopSearch = () => {
    runRef.current += 1
    release(pacerRef.current, Date.now())
  }

  /** Le joueur ne change pas pendant une recherche : le résultat est bien le sien. */
  const keepBest = (b: (typeof bests)[Camp]) => setBests((x) => ({ ...x, [camp]: b }))

  /** Meilleure configuration : celle gardée pour ces options si elle existe, sinon une nouvelle recherche. */
  const runBest = async (force: boolean) => {
    if (!token || !base || !catalog || locked) return
    const opts = searchOptions()
    if (!opts) return
    const key = bestKey(base.mailId)
    setBestMessage(null)
    const kept = peekResource<BestConfig>(key)
    if (!force && kept && Date.now() - kept.at < DAY) {
      keepBest({ config: kept.value, at: kept.at, cached: true })
      return
    }
    const run = ++runRef.current
    setRunning(true)
    keepBest(undefined)
    setDone(0)
    setTotal(estimateCalls(base.request, catalog, opts))
    try {
      const config = await findBest(base.request, catalog, opts, {
        sim: (b) => paced(b, token, run),
        progress: (p, d, t) => {
          setPhase(p)
          setDone(d)
          setTotal(t)
        },
      })
      const saved = await loadResource(key, DAY, async () => config, true)
      keepBest({ config, at: saved.at ?? Date.now(), cached: false })
    } catch (e) {
      setBestMessage(e instanceof Error && e.message === "stopped" ? T.optStopped : errorText(kindOf(e)))
    }
    setRunning(false)
  }

  // Dès qu'un combat et le catalogue sont là, la recherche part toute seule pour le joueur 1 (une fois par
  // combat). Pour l'autre joueur, elle attend un clic : chaque recherche compte dans le quota.
  useEffect(() => {
    if (!base || !catalog || !token || autoRef.current === base.mailId) return
    autoRef.current = base.mailId
    void runBest(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, catalog, token])

  const loadReport = async (raw: string) => {
    if (!token || busy || locked) return
    const id = cleanMailId(raw)
    if (id === null) {
      setInputError(T.invalidMail)
      return
    }
    setInputError(null)
    setReportError(null)
    setBusy(true)
    const loaded = await loadResource(`sim-report2:${id}`, DAY, async () => {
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
    openFight({ mailId: id, request: loaded.value.request, result: loaded.value.result, first: "attacker", entry: null })
  }

  /** Une autre façon de donner le combat : le formulaire reprendra le brouillon, corrections comprises, et non la lecture brute. */
  const pickSource = (next: FightSource) => {
    if (next === source) return
    setSource(next)
    setCaptured(null)
    setInputError(null)
    setReportError(null)
  }

  /** Ouvre un combat (rapport ou saisie) : tout ce qui concernait le précédent est effacé. */
  const openFight = (next: Base) => {
    memoRef.current.clear()
    autoRef.current = null
    setBase(next)
    setView("menu")
    // Rouvert plus tard, le formulaire reprend le brouillon corrigé, et non la lecture brute des captures.
    setCaptured(null)
    setSource((x) => (x === "captures" ? "manual" : x))
    setCamp(next.first)
    setMixInputs(mixOf(sideTotals(next.request, next.first)))
    setManual(null)
    setManualError(null)
    setBests({})
    setBestMessage(null)
    // Un autre combat repart de ses propres options ; le même garde celles choisies.
    if (next.mailId !== base?.mailId) {
      setGenInputs({})
      setMineFor({})
    }
  }

  /** Change le joueur testé, dans toutes les cartes à la fois. */
  const pickPlayer = (c: Camp) => {
    if (!base || c === camp || locked || manualBusy) return
    setCamp(c)
    setMixInputs(mixOf(sideTotals(base.request, c)))
    setManual(null)
    setManualError(null)
    setBestMessage(null)
  }

  /** Combat lu sur des captures ou saisi à la main : simulé une fois, puis traité comme un rapport. */
  const loadManual = async (request: Record<string, unknown>, entry: ManualFight) => {
    if (!token || busy || locked) return
    setInputError(null)
    setReportError(null)
    setBusy(true)
    try {
      const result = await paced({ ...request, runs: QUICK_RUNS }, token)
      openFight({ mailId: `manual:${hashText(JSON.stringify([request, entry.first]))}`, request, result, first: entry.first, entry })
    } catch (e) {
      setReportError(errorText(kindOf(e)))
    }
    setBusy(false)
  }

  /** Reprend une répartition trouvée dans la page « Tester une répartition ». */
  const tryMix = (m: Mix) => {
    setMixInputs(m)
    setView("mix")
  }

  const typedMix = mixFromPercents({
    infantry: Number(percents.infantry || 0),
    cavalry: Number(percents.cavalry || 0),
    archer: Number(percents.archer || 0),
  })
  const typedSum = TROOP_TYPES.reduce((s, k) => s + Number(percents[k] || 0), 0)
  // Un type absent du rapport ne peut pas être créé.
  const typedOk = !!typedMix && !!base && TROOP_TYPES.every((k) => typedMix[k] === 0 || totals[k] > 0)

  const runManual = async () => {
    if (!token || !base || !typedMix || manualBusy || locked) return
    setManualBusy(true)
    setManualError(null)
    try {
      const result = await paced(applyMix(base.request, typedMix, QUICK_RUNS, camp), token)
      setManual({ camp, mix: typedMix, result })
    } catch (e) {
      setManualError(errorText(kindOf(e)))
    }
    setManualBusy(false)
  }

  /** Le plus haut tier d'un type dans l'armée du joueur testé (pour son icône). */
  const topTier = (k: TroopType): number => (base ? troopRows(base.request, camp, k)[0]?.tier ?? 10 : 10)
  const opts = searchOptions()
  const estimate = base && catalog && opts ? estimateCalls(base.request, catalog, opts) : 0

  /** Ce que reçoit chaque carte d'analyse. */
  const runnerFor = (id: "duel" | "stats" | "allround", tk: string): BattleRunner => ({
    locked: locked || manualBusy || busy,
    running: active === id,
    onRunning: (on) => setActive(on ? id : null),
    startRun: () => {
      const run = ++runRef.current
      return (body) => paced(body, tk, run)
    },
    onStop: stopSearch,
    errorOf: (e) => errorText(kindOf(e)),
  })
  /** Ce qui tourne en ce moment, et la fonction concernée. */
  const runningId: SimFunction | null = running ? "best" : active
  const alerts = base ? joinerAlerts(base.request, base.result, catalog?.joinersCounted) : []

  const nameOf = (c: Camp) => R.player(playerNumber(c, first), c)
  const pick: PlayerPick = { camp, first, onChange: pickPlayer }
  /** Le résultat vu par le joueur testé. */
  const resultRows = (r: SimResult, title: string): ReactNode => {
    const o = outcome(r, camp)
    return (
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">{title}</p>
        <Row label={R.wins(playerNumber(camp, first))} value={`${fmt(o.win, locale, 1)} %`} />
        {o.dealt !== null && <Row label={T.lossesDealt} value={fmt(Math.round(o.dealt), locale)} />}
        {o.taken !== null && <Row label={T.lossesTaken} value={fmt(Math.round(o.taken), locale)} />}
      </div>
    )
  }
  const actual = base?.result.actual
  const [actualDealt, actualTaken] = actual ? (camp === "attacker" ? [actual.defenderLost, actual.attackerLost] : [actual.attackerLost, actual.defenderLost]) : [null, null]
  const entrySides = base?.entry ? sidesFromManual(base.entry) : null
  const frakSides = entrySides && "sides" in entrySides ? entrySides.sides : base ? sidesFromFight(base.request, base.result, first) : null

  const sectionTitle = (text: string) => <p className="text-xs font-semibold uppercase tracking-wider text-primary">{text}</p>
  const smallLabel = (text: string) => <p className="text-xs text-muted-foreground">{text}</p>

  const optionsPanel = catalog && (
    <div className="space-y-3 rounded-lg border border-border/50 p-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{T.optionsTitle}</p>
      <div className="space-y-2">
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
          !hasRoster && <p className="text-xs leading-relaxed text-muted-foreground">{HT.simEmpty}</p>
        )}
        <Button type="button" variant="outline" onClick={() => openSettingsSection("heroes")} disabled={locked} className="h-10 w-full">
          {HT.simButton}
        </Button>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{T.rallyGen}</span>
        <select
          id="rally-gen"
          value={gen}
          onChange={(e) => setGenInputs((x) => ({ ...x, [camp]: Number(e.target.value) }))}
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
        {(
          [
            ...(useMine
              ? []
              : [
                  ["rally-star", T.rallyStar, starIn, setStarIn, "="],
                  ["rally-widget", T.rallyWidget, widgetIn, setWidgetIn, "="],
                ]),
            ...(rally ? [["rally-joiner-lv", T.rallyJoinerLv, joinerLvIn, setJoinerLvIn, "1–5"]] : []),
          ] as [string, string, string, (v: string) => void, string][]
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
                  onClick={() => setExcludedBy((x) => ({ ...x, [camp]: off ? excluded.filter((n) => n !== h.name) : [...excluded, h.name] }))}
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
      <Button type="button" onClick={() => void runBest(true)} disabled={!token || !levelsOk || locked || manualBusy} className="h-11 w-full">
        {T.rerun}
      </Button>
    </div>
  )

  const player = (c: Camp) => ({ name: nameOf(c), heroes: base ? leaderHeroes(base.request, c).map(heroName) : [] })
  const wasted = alerts.reduce((n, a) => n + a.lost, 0)
  const bestMix = best && `${pct(best.config.mix.infantry)} / ${pct(best.config.mix.cavalry)} / ${pct(best.config.mix.archer)}`
  /** Ce que montre une page qui a besoin de la liste des héros tant qu'elle n'est pas là. */
  const waiting = <p className="px-1 text-sm text-muted-foreground">{!token ? T.needToken : (catalogError ?? SCREEN_TEXT[lang].common.loading)}</p>
  /** Une page reste en place quand on la quitte : son résultat ou sa recherche en cours n'est pas perdu. */
  const page = (id: SimFunction, content: ReactNode) => (
    <div key={id} hidden={view !== id} className="space-y-4" data-page={id}>
      {content}
    </div>
  )

  return (
    <div ref={rootRef} className="space-y-4" data-view={view}>
      {base && view !== "menu" && <BackLink text={view === "source" ? M.keepFight : M.back} onClick={() => setView("menu")} />}

      <div hidden={view !== "source"} data-page="source">
        <Card className="gap-3 border-border/50 bg-card py-4">
          <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{T.reportTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 px-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{T.intro}</p>
            <Choice options={FIGHT_SOURCES.map((k) => ({ key: k, text: M.sources[k] }))} value={source} disabled={busy} onChange={pickSource} />
            {token === null && <p className="text-sm text-muted-foreground">{T.needToken}</p>}
            {source === "id" && (
              <div className="space-y-2">
                <form
                  onSubmit={(e: FormEvent<HTMLFormElement>) => {
                    e.preventDefault()
                    void loadReport(mailInput)
                  }}
                  className="flex gap-2"
                >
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
                  <Button type="submit" disabled={!token || busy || locked || mailInput === ""} className="h-11 shrink-0 px-5">
                    {busy ? T.simulating : T.simulate}
                  </Button>
                </form>
                {inputError && <p className="text-sm text-destructive">{inputError}</p>}
                <p className="text-xs leading-relaxed text-muted-foreground">{M.idHint}</p>
              </div>
            )}
            {/* Gardé en place : une lecture en cours continue si l'on regarde un autre onglet. */}
            <div hidden={source !== "captures"}>
              <CaptureButton
                disabled={busy || locked || manualBusy}
                onRead={(read) => {
                  setReportError(null)
                  setSource("captures")
                  setCaptured((c) => ({ n: (c?.n ?? 0) + 1, read }))
                }}
                R={R}
              />
            </div>
            {(source === "manual" || (source === "captures" && captured)) && (
              <ManualFightForm
                key={captured?.n ?? 0}
                captured={captured?.read ?? null}
                roster={roster}
                canSimulate={!!token}
                disabled={busy || locked || manualBusy}
                busy={busy}
                onSubmit={(q, entry) => void loadManual(q, entry)}
                onUseId={(id) => {
                  setMailInput(id)
                  void loadReport(id)
                }}
                T={T}
                L={L}
                R={R}
                HT={HT}
              />
            )}
            {reportError && <p className="text-sm text-destructive">{reportError}</p>}
          </CardContent>
        </Card>
      </div>

      {runningId && view !== runningId && (
        <RunningBar
          name={M.items[runningId].name}
          count={running && total > 0 ? T.optProgress(done, total) : null}
          onSee={() => setView(runningId)}
          onStop={stopSearch}
          stop={T.optStop}
          M={M}
        />
      )}

      {base && (
        <>
          {view === "menu" && (
            <FightSummary
              title={base.entry ? L.manualLoaded : M.loaded(base.mailId)}
              players={[player(first), player(otherCamp(first))]}
              result={`${R.wins(playerNumber(camp, first))} : ${fmt(outcome(base.result, camp).win, locale, 1)} %`}
              onChange={() => setView("source")}
              M={M}
            />
          )}
          {/* Le joueur testé vaut pour toutes les fonctions. Le fichier Frakinator contient toujours les deux. */}
          {view !== "source" && view !== "frak" && <PlayerChoice pick={pick} disabled={locked || manualBusy || busy} label={R.tested} text={R.player} />}
          {view === "menu" && (
            <SimMenu
              running={runningId}
              notes={{
                ...(wasted > 0 ? { fight: { text: M.wasted(wasted), bad: true } } : {}),
                ...(bestMix ? { best: { text: bestMix } } : {}),
              }}
              onOpen={setView}
              M={M}
            />
          )}

          {page(
            "fight",
            <>
              {alerts.length > 0 && <AlertsCard alerts={alerts} nameOf={nameOf} L={L} />}
              <FightCard title={M.items.fight.name} request={base.request} first={first} troopsTitle={(c) => R.troopsOf(nameOf(c))} labels={T.troop} locale={locale}>
                {actual && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">{T.realFight}</p>
                    {actual.winner && <Row label="" value={actual.winner === "draw" ? T.side.draw : nameOf(actual.winner)} strong />}
                    {actualDealt !== null && <Row label={T.lossesDealt.replace(/ \(.*\)$/, "")} value={fmt(actualDealt, locale)} />}
                    {actualTaken !== null && <Row label={T.lossesTaken.replace(/ \(.*\)$/, "")} value={fmt(actualTaken, locale)} />}
                  </div>
                )}
                {base.mailId.startsWith("manual:") && <p className="text-sm font-semibold">{L.manualLoaded}</p>}
                {resultRows(base.result, T.simFight(base.result.runs ?? QUICK_RUNS))}
              </FightCard>
            </>
          )}

          {page(
            "best",
            <Card className="gap-3 border-border/50 bg-card py-4" data-card="best">
              <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{T.bestTitle}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-4">
                {hasRoster && (
                  <Choice
                    label={R.heroSource}
                    options={[
                      { key: "mine", text: R.heroMine },
                      { key: "all", text: R.heroAll },
                    ]}
                    value={useMine ? "mine" : "all"}
                    disabled={locked || manualBusy}
                    onChange={(k) => {
                      setMineFor((x) => ({ ...x, [camp]: k === "mine" }))
                      setBests((x) => ({ ...x, [camp]: undefined }))
                    }}
                  />
                )}
                <p className="text-sm leading-relaxed text-muted-foreground">{T.bestIntro(estimate || 60)}</p>
                {catalogError && <p className="text-sm text-destructive">{catalogError}</p>}

                {running && (
                  <div className="space-y-2">
                    <p className="text-sm">
                      {T.bestPhase[phase]} · {T.optProgress(done, total)}
                    </p>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-300"
                        style={{ width: `${total > 0 ? Math.min(100, (done / total) * 100) : 0}%` }}
                      />
                    </div>
                    <Button type="button" variant="outline" onClick={stopSearch} className="h-11 w-full">
                      {T.optStop}
                    </Button>
                  </div>
                )}

                {bestMessage && (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">{bestMessage}</p>
                    <Button type="button" onClick={() => void runBest(true)} disabled={!token || locked} className="h-11 w-full">
                      {T.restart}
                    </Button>
                  </div>
                )}

                {!best && !running && !bestMessage && catalog && token && (
                  <Button type="button" onClick={() => void runBest(false)} disabled={!levelsOk || locked || manualBusy} className="h-auto min-h-11 w-full whitespace-normal" data-best="start">
                    {R.startFor(playerNumber(camp, first))}
                  </Button>
                )}

                {best && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      {sectionTitle(T.bestRatio)}
                      <p className="text-3xl font-black tabular-nums">
                        {pct(best.config.mix.infantry)} / {pct(best.config.mix.cavalry)} / {pct(best.config.mix.archer)}
                      </p>
                      {TROOP_TYPES.filter((k) => totals[k] > 0).map((k) => (
                        <div key={k} className="flex items-center gap-2 text-sm">
                          <TroopIcon type={k} tier={topTier(k)} size={28} />
                          <span className="flex-1 text-muted-foreground">{T.troop[k]}</span>
                          <span className="font-semibold tabular-nums">{fmt(mixCounts(base.request, best.config.mix, camp)[k], locale)}</span>
                        </div>
                      ))}
                      <Button type="button" variant="outline" onClick={() => tryMix(best.config.mix)} className="h-10 w-full">
                        {T.optApply}
                      </Button>
                    </div>

                    <div className="space-y-2 border-t border-border/50 pt-3">
                      {sectionTitle(T.rallyHeroes)}
                      {smallLabel(T.rallyBest)}
                      <HeroStrip names={best.config.heroes} skills="all" />
                      {smallLabel(T.rallyNow)}
                      <HeroStrip names={best.config.realHeroes} size={32} />
                    </div>

                    {best.config.rally && (
                      <div className="space-y-2 border-t border-border/50 pt-3">
                        {sectionTitle(T.rallyJoiners(best.config.counted))}
                        {smallLabel(T.rallyBest)}
                        <HeroStrip names={best.config.joiners.map((j) => j.hero)} skills="joiner" />
                        {best.config.joiners.length < best.config.counted && !best.config.same && (
                          <p className="text-xs text-muted-foreground">{T.rallyFree(best.config.counted - best.config.joiners.length)}</p>
                        )}
                        {smallLabel(T.rallyNow)}
                        <HeroStrip names={best.config.realJoiners.map((j) => j.hero)} size={32} />
                      </div>
                    )}

                    <div className="space-y-2 border-t border-border/50 pt-3">
                      {resultRows(best.config.best, T.optConfirmed)}
                      <p className="text-sm leading-relaxed">
                        {best.config.same ? T.bestSame : T.bestVsReal(...gainText(best.config.best, best.config.real, camp, locale))}
                      </p>
                      {best.cached && (
                        <p className="text-xs text-muted-foreground">
                          {T.bestCached(new Date(best.at).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" }))}
                        </p>
                      )}
                      <p className="text-xs leading-relaxed text-muted-foreground">{best.config.ownStats ? T.bestCaveat[camp] : T.bestCaveatNoStats}</p>
                    </div>
                  </div>
                )}

                {catalog && !running && (
                  <Button type="button" variant="ghost" onClick={() => setShowOptions((v) => !v)} aria-expanded={showOptions} className="h-10 w-full">
                    {showOptions ? T.optionsHide : T.optionsShow}
                  </Button>
                )}
                {showOptions && !running && optionsPanel}
              </CardContent>
            </Card>
          )}

          {page(
            "duel",
            catalog && token ? (
              <HeroDuel
                key={`${base.mailId}-${camp}`}
                mailId={base.mailId}
                request={base.request}
                pick={pick}
                catalog={catalog}
                roster={roster}
                joinerPool={availableHeroes(catalog, gen, excluded)}
                joinerLevel={joinerLv ?? 5}
                T={T}
                R={R}
                locale={locale}
                {...runnerFor("duel", token)}
              />
            ) : (
              waiting
            )
          )}

          {page(
            "stats",
            token ? (
              <StatPrioritiesCard key={`stats-${base.mailId}-${camp}`} mailId={base.mailId} request={base.request} camp={camp} runner={runnerFor("stats", token)} T={T} L={L} R={R} locale={locale} />
            ) : (
              waiting
            )
          )}

          {page(
            "allround",
            catalog && token ? (
              <AllRoundCard
                key={`all-${base.mailId}-${camp}`}
                mailId={base.mailId}
                request={base.request}
                camp={camp}
                catalog={catalog}
                options={opts && { ...opts, generation: gen }}
                optionsKey={bestKey(base.mailId)}
                runner={runnerFor("allround", token)}
                T={T}
                L={L}
                locale={locale}
              />
            ) : (
              waiting
            )
          )}

          {page(
            "mix",
            <Card className="gap-3 border-border/50 bg-card py-4" data-card="mix">
              <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{T.manualTitle}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 px-4">
                <p className="text-sm leading-relaxed text-muted-foreground">{T.manualHint}</p>
                <div className="grid grid-cols-3 gap-2">
                  {TROOP_TYPES.map((k) => (
                    <label key={k} className="space-y-1">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <TroopIcon type={k} tier={topTier(k)} size={22} className={totals[k] <= 0 ? "opacity-40 grayscale" : ""} />
                        {T.troop[k]} %
                      </span>
                      <Input
                        inputMode="numeric"
                        value={percents[k]}
                        disabled={totals[k] <= 0}
                        onChange={(e) => setPercents((p) => ({ ...p, [k]: e.target.value.replace(/\D/g, "").slice(0, 3) }))}
                        className="h-11"
                      />
                    </label>
                  ))}
                </div>
                <p className={typedSum === 100 ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>{T.sum(typedSum)}</p>
                <Button type="button" onClick={runManual} disabled={!token || !typedOk || manualBusy || locked} className="h-11 w-full">
                  {manualBusy ? T.simulating : T.simulateMix}
                </Button>
                {manualError && <p className="text-sm text-destructive">{manualError}</p>}
                {manual?.camp === camp &&
                  resultRows(
                    manual.result,
                    `${pct(manual.mix.infantry)} / ${pct(manual.mix.cavalry)} / ${pct(manual.mix.archer)} · ${T.simFight(manual.result.runs ?? QUICK_RUNS)}`
                  )}
              </CardContent>
            </Card>
          )}

          {page(
            "frak",
            <Card className="gap-3 border-border/50 bg-card py-4" data-card="frak">
              <CardHeader className="border-b border-border/50 px-4 [.border-b]:pb-3">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">{R.frakTitle}</CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                {frakSides ? <FrakExport sides={frakSides} roles={[L.camp[first], L.camp[otherCamp(first)]]} R={R} /> : <p className="text-sm text-muted-foreground">{R.frakUnavailable}</p>}
              </CardContent>
            </Card>
          )}

          {view !== "source" && <p className="px-1 text-xs leading-relaxed text-muted-foreground">{T.caveat}</p>}
        </>
      )}
    </div>
  )
}

/** L'écart en pertes infligées ; s'il est nul (l'ennemi est déjà anéanti), l'écart en pertes subies. */
function gainText(best: SimResult, real: SimResult, camp: Camp, locale: string): [gain: string, taken: boolean] {
  const b = outcome(best, camp)
  const r = outcome(real, camp)
  const change = (x: number | null, y: number | null): number | null => (x !== null && y !== null && y > 0 ? ((x - y) / y) * 100 : null)
  const dealt = change(b.dealt, r.dealt)
  const taken = change(b.taken, r.taken)
  const useTaken = taken !== null && (dealt === null || Math.abs(dealt) < 0.05)
  const g = useTaken ? taken : dealt
  if (g === null) return ["—", useTaken]
  // Un écart arrondi à zéro s'écrit « 0 % », sans signe.
  return [Math.abs(g) < 0.05 ? "0 %" : `${g > 0 ? "+" : ""}${fmt(g, locale, 1)} %`, useTaken]
}
