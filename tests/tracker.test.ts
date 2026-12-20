import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { parseAllianceCities, parsePlayerProfile, type CityPosition } from "../lib/jeablist/model"
import { cleanPlayerId, findPosition } from "../lib/tracker-logic"

describe("Localiser : ID du joueur", () => {
  it("accepts digits only, trimmed, up to 15 of them", () => {
    assert.equal(cleanPlayerId(" 123456789 "), "123456789")
    assert.equal(cleanPlayerId("1234567890123456"), null)
    assert.equal(cleanPlayerId("12a"), null)
    assert.equal(cleanPlayerId(""), null)
  })
})

describe("Localiser : lecture des réponses", () => {
  it("reads the profile, with or without an alliance", () => {
    const p = parsePlayerProfile({
      id: "123456789",
      name: "Gov",
      kingdom: 1167,
      power: 42,
      alliance: { id: 9876, abbr: "ABC", name: "Alliance" },
    })
    assert.deepEqual(p, {
      id: "123456789",
      name: "Gov",
      kingdom: 1167,
      power: 42,
      alliance: { id: 9876, abbr: "ABC", name: "Alliance" },
    })
    const q = parsePlayerProfile({ id: "1", name: "", kingdom: null, alliance: null })
    assert.equal(q.alliance, null)
    assert.equal(q.kingdom, null)
  })

  it("keeps only the cities that have a player and a position", () => {
    const cities = parseAllianceCities({
      entities: [
        { type: "city", x: 643, y: 750, seen_at: "2026-11-27T12:00:00Z", player_id: "123456789", name: "Gov", unconfirmed: true },
        { type: "alliance_trap", x: 640, y: 750, seen_at: "2026-11-27T12:00:00Z" },
        { type: "city", x: 10, y: 20, seen_at: "2026-11-27T12:00:00Z" },
        { type: "city", x: 11, y: 21, player_id: "555", seen_at: "pas une date" },
      ],
    })
    assert.equal(cities.length, 2)
    assert.deepEqual(cities[0], {
      playerId: "123456789",
      name: "Gov",
      x: 643,
      y: 750,
      seenAt: Date.parse("2026-11-27T12:00:00Z"),
      unconfirmed: true,
    })
    assert.equal(cities[1].seenAt, null)
    assert.equal(cities[1].unconfirmed, false)
  })
})

describe("Localiser : ville retenue", () => {
  const city = (playerId: string, x: number, seenAt: number | null): CityPosition => ({
    playerId,
    name: null,
    x,
    y: 1,
    seenAt,
    unconfirmed: false,
  })

  it("takes the most recent sighting of that player only", () => {
    const list = [city("1", 10, 100), city("2", 99, 500), city("1", 20, 300), city("1", 30, null)]
    assert.equal(findPosition(list, "1")?.x, 20)
    assert.equal(findPosition(list, "3"), null)
  })
})
