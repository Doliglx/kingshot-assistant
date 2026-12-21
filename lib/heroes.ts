// Les héros du jeu, d'après le catalogue du simulateur jeablist (GET /battle-sim/catalog, lu le 2026-12-20).
// Sert hors ligne : réglages des héros et portraits. Le simulateur relit le catalogue en ligne.
// Portraits : public/heroes/{id}.webp, tirés du pack d'images « heroes » de jeablist (2026-12-02).

export type HeroTroop = "infantry" | "cavalry" | "archer"

export interface HeroInfo {
  id: number
  name: string
  troop: HeroTroop
  rarity: "rare" | "epic" | "mythic"
  generation: number
  /** Arme exclusive : quand elle agit ("rally", "defender") et la stat qu'elle donne. */
  widget: { scope: string; stat: string } | null
  /** Compétence active quand le héros rejoint un rallye (si le simulateur la modélise). */
  joinerSkill: string | null
}

export const HEROES: readonly HeroInfo[] = [
  { id: 50000, name: "Forrest", troop: "infantry", rarity: "rare", generation: 1, widget: null, joinerSkill: null },
  { id: 50001, name: "Seth", troop: "infantry", rarity: "rare", generation: 1, widget: null, joinerSkill: null },
  { id: 50002, name: "Edwin", troop: "cavalry", rarity: "rare", generation: 1, widget: null, joinerSkill: null },
  { id: 50003, name: "Olive", troop: "archer", rarity: "rare", generation: 1, widget: null, joinerSkill: null },
  { id: 50004, name: "Howard", troop: "infantry", rarity: "epic", generation: 1, widget: null, joinerSkill: "Defenders' Edge" },
  { id: 50005, name: "Gordon", troop: "cavalry", rarity: "epic", generation: 1, widget: null, joinerSkill: "Super Nutrients" },
  { id: 50006, name: "Quinn", troop: "archer", rarity: "epic", generation: 1, widget: null, joinerSkill: "Sixth Sense" },
  { id: 50007, name: "Chenko", troop: "cavalry", rarity: "epic", generation: 1, widget: null, joinerSkill: "Stand of Arms" },
  { id: 50008, name: "Diana", troop: "archer", rarity: "epic", generation: 1, widget: null, joinerSkill: null },
  { id: 50009, name: "Helga", troop: "infantry", rarity: "mythic", generation: 1, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Oath of Guardian" },
  { id: 50010, name: "Eric", troop: "infantry", rarity: "mythic", generation: 3, widget: { scope: "defender", stat: "defense" }, joinerSkill: "Holy Warrior" },
  { id: 50011, name: "Amadeus", troop: "infantry", rarity: "mythic", generation: 1, widget: { scope: "rally", stat: "attack" }, joinerSkill: "Battle Ready" },
  { id: 50012, name: "Jabel", troop: "cavalry", rarity: "mythic", generation: 1, widget: { scope: "defender", stat: "lethality" }, joinerSkill: "Rally Flag" },
  { id: 50013, name: "Hilde", troop: "cavalry", rarity: "mythic", generation: 2, widget: { scope: "defender", stat: "health" }, joinerSkill: "Noble Path" },
  { id: 50014, name: "Margot", troop: "cavalry", rarity: "mythic", generation: 4, widget: { scope: "defender", stat: "lethality" }, joinerSkill: "Warbringer" },
  { id: 50015, name: "Ava", troop: "cavalry", rarity: "mythic", generation: 7, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Dissolution" },
  { id: 50016, name: "Petra", troop: "cavalry", rarity: "mythic", generation: 3, widget: { scope: "rally", stat: "attack" }, joinerSkill: "Evil Eye" },
  { id: 50017, name: "Saul", troop: "archer", rarity: "mythic", generation: 1, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Taskforce Training" },
  { id: 50018, name: "Marlin", troop: "archer", rarity: "mythic", generation: 2, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Wild Card" },
  { id: 50019, name: "Triton", troop: "infantry", rarity: "mythic", generation: 6, widget: { scope: "defender", stat: "defense" }, joinerSkill: "Command of Power" },
  { id: 50020, name: "Jaeger", troop: "archer", rarity: "mythic", generation: 3, widget: { scope: "defender", stat: "health" }, joinerSkill: "The Tempest" },
  { id: 50021, name: "Zoe", troop: "infantry", rarity: "mythic", generation: 2, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Sundering Wound" },
  { id: 50022, name: "Rosa", troop: "archer", rarity: "mythic", generation: 4, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Chaos Gambit" },
  { id: 50023, name: "Alcar", troop: "infantry", rarity: "mythic", generation: 4, widget: { scope: "defender", stat: "health" }, joinerSkill: "Rescuing Hands" },
  { id: 50024, name: "Long Fei", troop: "infantry", rarity: "mythic", generation: 5, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Mighty Paragon" },
  { id: 50025, name: "Thrud", troop: "cavalry", rarity: "mythic", generation: 5, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Battle Hunger" },
  { id: 50026, name: "Vivian", troop: "archer", rarity: "mythic", generation: 5, widget: { scope: "defender", stat: "defense" }, joinerSkill: "Crouching Tiger" },
  { id: 50027, name: "Amane", troop: "archer", rarity: "epic", generation: 1, widget: null, joinerSkill: "Tri-Phalanx" },
  { id: 50028, name: "Yeonwoo", troop: "archer", rarity: "epic", generation: 1, widget: null, joinerSkill: "On Guard" },
  { id: 50029, name: "Fahd", troop: "cavalry", rarity: "epic", generation: 1, widget: null, joinerSkill: "Desert Eclipse" },
  { id: 50030, name: "Sophia", troop: "cavalry", rarity: "mythic", generation: 6, widget: { scope: "defender", stat: "lethality" }, joinerSkill: "Arcane Pact" },
  { id: 50031, name: "Yang", troop: "archer", rarity: "mythic", generation: 6, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Avalanche" },
  { id: 50032, name: "Charles", troop: "infantry", rarity: "mythic", generation: 7, widget: { scope: "defender", stat: "health" }, joinerSkill: "Intimidation" },
  { id: 50033, name: "Wee & Woo", troop: "archer", rarity: "mythic", generation: 7, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Artillerymen" },
  { id: 50034, name: "Diego", troop: "infantry", rarity: "mythic", generation: 8, widget: { scope: "defender", stat: "defense" }, joinerSkill: "Defensive Guidance" },
  { id: 50035, name: "Liz", troop: "cavalry", rarity: "mythic", generation: 8, widget: { scope: "defender", stat: "lethality" }, joinerSkill: "Alloyed Agent" },
  { id: 50036, name: "Luna", troop: "archer", rarity: "mythic", generation: 8, widget: { scope: "rally", stat: "attack" }, joinerSkill: "Driving Light" },
  { id: 50038, name: "Lotte", troop: "infantry", rarity: "mythic", generation: 9, widget: { scope: "defender", stat: "health" }, joinerSkill: "Indefatigable" },
  { id: 50039, name: "Bayar", troop: "cavalry", rarity: "mythic", generation: 9, widget: { scope: "rally", stat: "attack" }, joinerSkill: "Verdict of Sin" },
  { id: 50040, name: "Theia", troop: "archer", rarity: "mythic", generation: 9, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Forest Snare" },
]

export const heroByName = (name: string): HeroInfo | undefined => HEROES.find((h) => h.name === name)

/** Chemin du portrait d'un héros (null si le héros est inconnu). */
export function heroImage(name: string): string | null {
  const h = heroByName(name)
  return h ? `/heroes/${h.id}.webp` : null
}
