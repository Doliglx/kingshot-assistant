import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { existsSync } from "node:fs"
import { HEROES, heroImage } from "../lib/heroes"
import { MAX_STAR, MAX_WIDGET, SORTED_HEROES, ownedCount, rosterGeneration, sanitizeRoster } from "../lib/hero-roster"
import { sanitizeBackupData, summarize } from "../lib/backup"

describe("heroes list and portraits", () => {
  it("has 40 heroes with unique ids and names", () => {
    assert.equal(HEROES.length, 40)
    assert.equal(new Set(HEROES.map((h) => h.id)).size, 40)
    assert.equal(new Set(HEROES.map((h) => h.name)).size, 40)
  })
  it("has a portrait file for every hero", () => {
    for (const h of HEROES) assert.ok(existsSync(`public/heroes/${h.id}.webp`), h.name)
    assert.equal(heroImage("Triton"), "/heroes/50019.webp")
    assert.equal(heroImage("Nobody"), null)
  })
  it("lists heroes to enter without the rare ones, by generation", () => {
    assert.ok(SORTED_HEROES.every((h) => h.rarity !== "rare"))
    for (let i = 1; i < SORTED_HEROES.length; i++) assert.ok(SORTED_HEROES[i - 1].generation <= SORTED_HEROES[i].generation)
  })
})

describe("hero roster", () => {
  it("keeps known heroes with bounded levels", () => {
    const r = sanitizeRoster({
      Triton: { star: 30, widget: 10 },
      Lotte: { star: 99, widget: -3 },
      Chenko: { star: 12.6, widget: 7 },
      Nobody: { star: 5, widget: 5 },
      Yang: "bad",
      Petra: { star: "x" },
    })
    assert.deepEqual(r, {
      Triton: { star: 30, widget: 10 },
      Lotte: { star: MAX_STAR, widget: 0 },
      Chenko: { star: 13, widget: 0 },
      Petra: { star: 0, widget: 0 },
    })
    assert.equal(MAX_WIDGET, 10)
    assert.deepEqual(sanitizeRoster(null), {})
    assert.deepEqual(sanitizeRoster([1, 2]), {})
  })
  it("counts heroes and finds the highest generation", () => {
    const r = sanitizeRoster({ Chenko: { star: 30 }, Triton: { star: 30, widget: 3 } })
    assert.equal(ownedCount(r), 2)
    assert.equal(rosterGeneration(r), 6)
    assert.equal(rosterGeneration({}), 0)
  })
  it("goes through backups, cleaned", () => {
    const d = sanitizeBackupData({ heroes: { Triton: { star: 40, widget: 10 }, Fake: { star: 1 } } })
    assert.deepEqual(d.heroes, { Triton: { star: 30, widget: 10 } })
    assert.equal(summarize(d).heroes, 1)
    assert.equal(sanitizeBackupData({ heroes: { Fake: {} } }).heroes, undefined)
    assert.equal(sanitizeBackupData({ heroes: "x" }).heroes, undefined)
  })
})
