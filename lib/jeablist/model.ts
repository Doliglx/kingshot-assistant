// Formes des réponses de l'API jeablist utilisées par l'application, et leur lecture.
// Logique pure (sans réseau ni stockage) : une réponse inattendue donne une valeur
// vide ou absente, jamais une exception. Voir la documentation de l'API (v1).

export interface StatRow {
  key: string
  label: string
  total: number | null
  rank: number | null
  outOf: number | null
}

export interface AllianceRow {
  id: number
  abbr: string
  name: string
  power: number | null
  memberCount: number | null
}

export interface KingdomSummary {
  tracked: number | null
  grade: string | null
  gradeScore: number | null
  stats: StatRow[]
  /** Strongest first, as the API sends them. */
  alliances: AllianceRow[]
}

export interface MysticRow {
  rank: number
  /** Empty when the entry is not linked to a tracked player yet. */
  name: string
  alliance: string
  score: number | null
}

export interface CalActivity {
  id: number
  /** Absent when the API cannot name the activity yet. */
  name: string | null
  section: string
  /** Unix seconds, UTC. */
  beginTs: number
  /** Unix seconds, UTC. */
  endTs: number
}

export interface CalSection {
  key: string
  name: string
}

export interface CalendarData {
  activities: CalActivity[]
  sections: CalSection[]
  capturedAt: number | null
  refreshing: boolean
}

export interface TransferGroup {
  group: number
  min: number
  max: number
  label: string
}

export interface ParsedTransfer {
  /** Current event number, when given. */
  event: number | null
  /** Current event day, "AAAA-MM-JJ". */
  eventDate: string | null
  announced: boolean
  predicted: boolean
  /** Every event the API lists, with its day. */
  events: Array<{ event: number | null; date: string }>
  groups: TransferGroup[]
}

type Rec = Record<string, unknown>

const obj = (x: unknown): Rec => (x && typeof x === "object" && !Array.isArray(x) ? (x as Rec) : {})
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null)
const str = (x: unknown): string | null => (typeof x === "string" && x.trim() !== "" ? x : null)
const DAY = /^\d{4}-\d{2}-\d{2}$/
/** "AAAA-MM-JJ" when it is a real calendar day (the round trip through Date rejects 2026-13-40). */
const day = (x: unknown): string | null => {
  if (typeof x !== "string" || !DAY.test(x)) return null
  const t = Date.parse(`${x}T00:00:00Z`)
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === x ? x : null
}

/** GET /kingdoms/{kid} */
export function parseSummary(raw: unknown): KingdomSummary {
  const o = obj(raw)
  const stats = arr(o.stats).flatMap((s): StatRow[] => {
    const r = obj(s)
    const key = str(r.key)
    if (!key) return []
    return [{ key, label: str(r.label) ?? key, total: num(r.total), rank: num(r.rank), outOf: num(r.out_of) }]
  })
  const alliances = arr(o.alliances).flatMap((a): AllianceRow[] => {
    const r = obj(a)
    const name = str(r.name) ?? str(r.abbr)
    if (!name) return []
    return [{ id: num(r.id) ?? 0, abbr: str(r.abbr) ?? "", name, power: num(r.power), memberCount: num(r.member_count) }]
  })
  return {
    tracked: num(o.tracked_players),
    grade: str(o.grade),
    gradeScore: num(o.grade_score),
    stats,
    alliances,
  }
}

/** GET /kingdoms/{kid}/leaderboards/20 (Mystic Trial): the best `limit` rows, by rank. */
export function parseMysticTop(raw: unknown, limit = 10): MysticRow[] {
  return arr(obj(raw).entries)
    .flatMap((e): MysticRow[] => {
      const r = obj(e)
      const rank = num(r.rank)
      if (rank === null) return []
      return [{ rank, name: str(r.name) ?? "", alliance: str(r.alliance) ?? "", score: num(r.score) }]
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
}

/** GET /kingdoms/{kid}/calendar */
export function parseCalendar(raw: unknown): CalendarData {
  const o = obj(raw)
  const sections = arr(o.sections).flatMap((s): CalSection[] => {
    const r = obj(s)
    const key = str(r.key)
    return key ? [{ key, name: str(r.name) ?? key }] : []
  })
  const activities = arr(o.activities).flatMap((a): CalActivity[] => {
    const r = obj(a)
    const id = num(r.id)
    const beginTs = num(r.begin_ts)
    const endTs = num(r.end_ts)
    if (id === null || beginTs === null || endTs === null || endTs <= beginTs) return []
    return [{ id, name: str(r.name), section: str(r.section) ?? "", beginTs, endTs }]
  })
  return {
    activities,
    sections,
    capturedAt: num(o.captured_at),
    refreshing: o.refreshing === true,
  }
}

/** GET /players/{id} : profil d'un joueur (Governor ID). */
export interface PlayerProfile {
  id: string
  name: string
  kingdom: number | null
  alliance: { id: number; abbr: string; name: string } | null
  power: number | null
}

export function parsePlayerProfile(raw: unknown): PlayerProfile {
  const o = obj(raw)
  const a = obj(o.alliance)
  const allianceId = num(a.id)
  return {
    id: str(o.id) ?? "",
    name: str(o.name) ?? "",
    kingdom: num(o.kingdom),
    alliance:
      allianceId === null ? null : { id: allianceId, abbr: str(a.abbr) ?? "", name: str(a.name) ?? str(a.abbr) ?? "" },
    power: num(o.power),
  }
}

/** Une ville vue sur la carte, position en tuiles. */
export interface CityPosition {
  playerId: string
  name: string | null
  x: number
  y: number
  /** Dernière observation (ms, UTC), ou null. */
  seenAt: number | null
  /** Vrai quand le dernier passage sur la carte ne l'a pas revue. */
  unconfirmed: boolean
}

/** GET /kingdoms/{kid}/map?alliance_id=…&kinds=city : les villes déjà vues de l'alliance. */
export function parseAllianceCities(raw: unknown): CityPosition[] {
  return arr(obj(raw).entities).flatMap((e): CityPosition[] => {
    const r = obj(e)
    const playerId = str(r.player_id)
    const x = num(r.x)
    const y = num(r.y)
    if (r.type !== "city" || !playerId || x === null || y === null) return []
    const seen = str(r.seen_at)
    const t = seen ? Date.parse(seen) : Number.NaN
    return [{ playerId, name: str(r.name), x, y, seenAt: Number.isFinite(t) ? t : null, unconfirmed: r.unconfirmed === true }]
  })
}

/** GET /transfers/groups */
export function parseTransfer(raw: unknown): ParsedTransfer {
  const o = obj(raw)
  const events = arr(o.events).flatMap((e): Array<{ event: number | null; date: string }> => {
    const r = obj(e)
    const date = day(r.event_date)
    return date ? [{ event: num(r.event_number), date }] : []
  })
  const groups = arr(o.groups).flatMap((g): TransferGroup[] => {
    const r = obj(g)
    const min = num(r.min_kingdom)
    const max = num(r.max_kingdom)
    if (min === null || max === null) return []
    return [{ group: num(r.group) ?? 0, min, max, label: str(r.label) ?? `K${min}-K${max}` }]
  })
  return {
    event: num(o.event),
    eventDate: day(o.event_date),
    announced: o.announced === true,
    predicted: o.predicted === true,
    events,
    groups,
  }
}
