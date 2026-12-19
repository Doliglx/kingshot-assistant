import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseCalendar, parseMysticTop, parseSummary, parseTransfer, type CalActivity } from "../lib/jeablist/model"
import {
  TRANSFER_RETRY_MS,
  applyTransfer,
  recordTransferFailure,
  shouldFetchTransfer,
  transferView,
  utcDay,
  type TransferStore,
} from "../lib/transfer-logic"
import { addDays, buildWeeks, startOfWeek, upcoming } from "../lib/calendar-logic"
import {
  customOffset,
  fireAtMs,
  newReminder,
  reconcileReminders,
  syncPlan,
  type Reminder,
} from "../lib/reminder-logic"

// Local-time helpers, so the calendar tests do not depend on the machine's time zone.
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime()
const secs = (ms: number) => Math.floor(ms / 1000)
const NOW = Date.UTC(2026, 11, 19, 12, 0) // 19 Dec 2026, 12:00 UTC

const store = (over: Partial<TransferStore> = {}): TransferStore => ({
  eventDate: "2026-12-30",
  event: 10,
  certainty: "predicted",
  groups: [],
  fetchedAt: NOW,
  attemptAt: NOW,
  ...over,
})

describe("jeablist response reading", () => {
  it("keeps the best 10 Mystic Trial rows, by rank, and marks unlinked names as empty", () => {
    const entries = [12, 3, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11].map((rank) => ({
      rank,
      name: rank === 1 ? "" : `Gov ${rank}`,
      alliance: "ABC",
      score: rank * 100,
    }))
    const rows = parseMysticTop({ entries }, 10)
    assert.equal(rows.length, 10)
    assert.deepEqual(rows.map((r) => r.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    assert.equal(rows[0].name, "")
  })

  it("ignores Mystic Trial rows without a rank", () => {
    assert.deepEqual(parseMysticTop({ entries: [{ name: "x", score: 1 }] }), [])
    assert.deepEqual(parseMysticTop(null), [])
  })

  it("reads the kingdom summary and skips stats without a key", () => {
    const s = parseSummary({
      tracked_players: 1289,
      grade: "B+",
      grade_score: 61.5,
      stats: [{ key: "transfer100", label: "Transfer Score (Top 100)", total: 420, rank: 12, out_of: 1800 }, { label: "no key" }],
      alliances: [{ id: 1, abbr: "ABC", name: "Alliance", power: 9, member_count: 95 }, { id: 2 }],
    })
    assert.equal(s.tracked, 1289)
    assert.equal(s.grade, "B+")
    assert.equal(s.stats.length, 1)
    assert.equal(s.stats[0].outOf, 1800)
    assert.equal(s.alliances.length, 1)
  })

  it("drops calendar activities with a missing or empty time range", () => {
    const c = parseCalendar({
      sections: [{ key: "deals", name: "Deals" }],
      activities: [
        { id: 1, section: "deals", begin_ts: 100, end_ts: 200 },
        { id: 2, section: "deals", begin_ts: 300, end_ts: 300 },
        { id: 3, begin_ts: 100 },
      ],
      captured_at: 50,
      refreshing: true,
    })
    assert.deepEqual(c.activities.map((a) => a.id), [1])
    assert.equal(c.sections[0].name, "Deals")
    assert.equal(c.refreshing, true)
  })

  it("reads transfer days only when they are real calendar days, and labels groups", () => {
    const p = parseTransfer({
      event: 8,
      event_date: "2026-13-40",
      predicted: true,
      events: [{ event_number: 9, event_date: "2026-12-30" }, { event_number: 10, event_date: "soon" }],
      groups: [{ group: 1, min_kingdom: 1, max_kingdom: 25 }, { group: 2, min_kingdom: 26 }],
    })
    assert.equal(p.eventDate, null)
    assert.deepEqual(p.events, [{ event: 9, date: "2026-12-30" }])
    assert.equal(p.predicted, true)
    assert.deepEqual(p.groups, [{ group: 1, min: 1, max: 25, label: "K1-K25" }])
  })
})

describe("transfer date", () => {
  it("asks the API when nothing is stored yet", () => {
    assert.equal(shouldFetchTransfer(null, NOW), true)
  })

  it("keeps a date that is still ahead, without calling the API", () => {
    assert.equal(shouldFetchTransfer(store({ eventDate: "2026-12-30" }), NOW), false)
    assert.equal(shouldFetchTransfer(store({ eventDate: utcDay(NOW) }), NOW), false, "today still counts as ahead")
  })

  it("asks again at most every 6 hours once the date has passed", () => {
    const passed = store({ eventDate: "2026-12-10", attemptAt: NOW - 60 * 60 * 1000 })
    assert.equal(shouldFetchTransfer(passed, NOW), false)
    assert.equal(shouldFetchTransfer({ ...passed, attemptAt: NOW - TRANSFER_RETRY_MS }, NOW), true)
  })

  it("takes the next day from the event list when the current event is past", () => {
    const p = parseTransfer({
      event: 8,
      event_date: "2026-12-10",
      announced: true,
      events: [{ event_number: 9, event_date: "2026-12-25" }, { event_number: 10, event_date: "2026-12-22" }],
    })
    const next = applyTransfer(null, p, NOW)
    assert.equal(next.eventDate, "2026-12-22")
    assert.equal(next.event, 10)
    assert.equal(next.certainty, null, "the list does not say whether the date is announced")
    const view = transferView(next, NOW, null)
    assert.equal(view.known, true)
  })

  it("shows the date as known only while it is ahead, and as unknown once it has passed", () => {
    const ahead = applyTransfer(null, parseTransfer({ event: 10, event_date: "2026-12-30", announced: true }), NOW)
    assert.deepEqual(transferView(ahead, NOW, null), {
      known: true,
      eventDate: "2026-12-30",
      event: 10,
      certainty: "announced",
      group: null,
    })
    const later = NOW + 12 * 24 * 60 * 60 * 1000
    assert.equal(transferView(ahead, later, null).known, false)
  })

  it("is unknown when the API gives no date ahead, and keeps trying later", () => {
    const none = applyTransfer(null, parseTransfer({ event: 8, event_date: "2026-12-10" }), NOW)
    assert.equal(transferView(none, NOW, null).known, false)
    const failed = recordTransferFailure(store({ eventDate: "2026-12-10" }), NOW + 1000)
    assert.equal(transferView(failed, NOW + 1000, null).known, false)
    assert.equal(shouldFetchTransfer(failed, NOW + 1000), false, "no new call straight after a failure")
  })

  it("finds the transfer group that contains the kingdom", () => {
    const s = applyTransfer(
      null,
      parseTransfer({
        event: 10,
        event_date: "2026-12-30",
        groups: [
          { group: 1, min_kingdom: 1, max_kingdom: 25 },
          { group: 2, min_kingdom: 26, max_kingdom: 99999, label: "K26+" },
        ],
      }),
      NOW
    )
    const inside = transferView(s, NOW, 1167)
    const low = transferView(s, NOW, 10)
    const none = transferView(s, NOW, null)
    if (!inside.known || !low.known || !none.known) assert.fail("the date should be known")
    assert.equal(inside.group?.label, "K26+")
    assert.equal(low.group?.label, "K1-K25")
    assert.equal(none.group, null)
  })
})

describe("calendar weeks", () => {
  it("starts the week on Monday", () => {
    // 19 Dec 2026 is a Saturday: its week starts on Monday 14 Dec.
    assert.equal(startOfWeek(local(2026, 12, 19, 12)), local(2026, 12, 14))
    assert.equal(startOfWeek(local(2026, 12, 14, 0, 5)), local(2026, 12, 14))
  })

  it("puts each activity on the day it begins, and keeps later weeks apart", () => {
    const now = local(2026, 12, 19, 12)
    const acts: CalActivity[] = [
      { id: 1, name: "Wed", section: "a", beginTs: secs(local(2026, 12, 16, 10)), endTs: secs(local(2026, 12, 16, 11)) },
      { id: 2, name: "Fri next week", section: "a", beginTs: secs(local(2026, 12, 25, 18)), endTs: secs(local(2026, 12, 25, 19)) },
    ]
    const weeks = buildWeeks(acts, now, 3)
    assert.equal(weeks.length, 3)
    assert.deepEqual(weeks[0].days[2].activities.map((a) => a.id), [1])
    assert.deepEqual(weeks[1].days[4].activities.map((a) => a.id), [2])
    assert.equal(weeks[1].start, addDays(startOfWeek(now), 7))
  })

  it("shows an event that started earlier and is still running on today", () => {
    const now = local(2026, 12, 19, 12)
    const running: CalActivity = {
      id: 3,
      name: "Long",
      section: "a",
      beginTs: secs(local(2026, 12, 18, 20)),
      endTs: secs(local(2026, 12, 19, 23)),
    }
    const weeks = buildWeeks([running], now, 1)
    assert.deepEqual(weeks[0].days[5].activities.map((a) => a.id), [3])
  })

  it("lists only events not yet over, soonest first", () => {
    const now = local(2026, 12, 19, 12)
    const mk = (id: number, h: number, dur: number): CalActivity => ({
      id,
      name: null,
      section: "a",
      beginTs: secs(local(2026, 12, 19, h)),
      endTs: secs(local(2026, 12, 19, h)) + dur,
    })
    const list = upcoming([mk(1, 20, 3600), mk(2, 8, 3600), mk(3, 9, 60 * 60 * 24)], now, 2)
    assert.deepEqual(list.map((a) => a.id), [3, 1])
  })
})

describe("reminders", () => {
  const rand = () => 0.5
  const act = (id: number, begin: number): CalActivity => ({
    id,
    name: `Event ${id}`,
    section: "a",
    beginTs: begin,
    endTs: begin + 3600,
  })

  it("turns a custom delay into seconds and refuses bad values", () => {
    assert.equal(customOffset(3, "d"), 259200)
    assert.equal(customOffset(0, "min"), 0)
    assert.equal(customOffset(-1, "h"), null)
    assert.equal(customOffset(1.5, "h"), null)
    assert.equal(customOffset(400, "d"), null, "more than 30 days is refused")
  })

  it("fires the alert offset seconds before the start", () => {
    assert.equal(fireAtMs({ startTs: 1000, offsetSec: 60 }), 940_000)
  })

  it("keeps the note short and trimmed", () => {
    const r = newReminder(act(1, 1000), 0, "  " + "x".repeat(200) + "  ", rand)
    assert.equal(r.note.length, 120)
    assert.equal(r.note.startsWith("x"), true)
  })

  it("moves a reminder with its event, and drops the ones already past", () => {
    const soon: Reminder = newReminder(act(1, 20_000), 0, "", rand)
    const late: Reminder = newReminder(act(2, 5_000), 0, "", rand)
    const moved = reconcileReminders([soon, late], [act(1, 30_000)], 1000)
    assert.equal(moved.find((r) => r.activityId === 1)?.startTs, 30_000)
    const gone = reconcileReminders([late], [act(2, 5_000)], 6_000_000)
    assert.equal(gone.length, 0, "the alarm time has passed")
  })

  it("keeps a reminder whose event is no longer in the calendar, until its alarm time", () => {
    const r = newReminder(act(9, 50_000), 0, "", rand)
    assert.equal(reconcileReminders([r], [], 1_000_000).length, 1)
  })

  it("cancels and reschedules only what changed", () => {
    const a = newReminder(act(1, 20_000), 0, "", rand)
    const b = newReminder(act(2, 30_000), 0, "", () => 0.9)
    const same = syncPlan([a, b], [a, b])
    assert.deepEqual(same, { cancel: [], schedule: [] })
    const moved = { ...b, startTs: 31_000 }
    const plan = syncPlan([a, b], [a, moved])
    assert.deepEqual(plan.cancel, [b.notifId])
    assert.deepEqual(plan.schedule.map((r) => r.id), [moved.id])
    const removed = syncPlan([a, b], [a])
    assert.deepEqual(removed.cancel, [b.notifId])
  })
})

describe("transfer store defaults", () => {
  it("never keeps a date for a store without one", () => {
    const f = recordTransferFailure(null, NOW)
    assert.equal(f.eventDate, "")
    assert.equal(shouldFetchTransfer(f, NOW), false)
  })
})
