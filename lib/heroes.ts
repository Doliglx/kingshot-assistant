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
  /** Compétences de combat (icônes : public/skills/{id}.webp, pack « hero_skills » de jeablist). */
  skills: readonly HeroSkill[]
}

export interface HeroSkill {
  id: number
  name: string
  slot: number
  /** Vraie pour la compétence qui agit quand le héros rejoint un rallye. */
  joiner: boolean
}

export const HEROES: readonly HeroInfo[] = [
  { id: 50000, name: "Forrest", troop: "infantry", rarity: "rare", generation: 1, widget: null, joinerSkill: null, skills: [] },
  { id: 50001, name: "Seth", troop: "infantry", rarity: "rare", generation: 1, widget: null, joinerSkill: null, skills: [] },
  { id: 50002, name: "Edwin", troop: "cavalry", rarity: "rare", generation: 1, widget: null, joinerSkill: null, skills: [] },
  { id: 50003, name: "Olive", troop: "archer", rarity: "rare", generation: 1, widget: null, joinerSkill: null, skills: [] },
  { id: 50004, name: "Howard", troop: "infantry", rarity: "epic", generation: 1, widget: null, joinerSkill: "Defenders' Edge", skills: [{ id: 500044, name: "Defenders' Edge", slot: 4, joiner: true }, { id: 500045, name: "Weaken", slot: 5, joiner: false }] },
  { id: 50005, name: "Gordon", troop: "cavalry", rarity: "epic", generation: 1, widget: null, joinerSkill: "Super Nutrients", skills: [{ id: 500054, name: "Super Nutrients", slot: 4, joiner: true }, { id: 500055, name: "Trash Talk", slot: 5, joiner: false }] },
  { id: 50006, name: "Quinn", troop: "archer", rarity: "epic", generation: 1, widget: null, joinerSkill: "Sixth Sense", skills: [{ id: 500064, name: "Sixth Sense", slot: 4, joiner: true }, { id: 500065, name: "Precision Shot", slot: 5, joiner: false }] },
  { id: 50007, name: "Chenko", troop: "cavalry", rarity: "epic", generation: 1, widget: null, joinerSkill: "Stand of Arms", skills: [{ id: 500074, name: "Stand of Arms", slot: 4, joiner: true }, { id: 500075, name: "Shield Wall", slot: 5, joiner: false }] },
  { id: 50008, name: "Diana", troop: "archer", rarity: "epic", generation: 1, widget: null, joinerSkill: null, skills: [] },
  { id: 50009, name: "Helga", troop: "infantry", rarity: "mythic", generation: 1, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Oath of Guardian", skills: [{ id: 500094, name: "Oath of Guardian", slot: 4, joiner: true }, { id: 500095, name: "Echoes of Valhalla", slot: 5, joiner: false }, { id: 500096, name: "Nature's Balance", slot: 6, joiner: false }] },
  { id: 50010, name: "Eric", troop: "infantry", rarity: "mythic", generation: 3, widget: { scope: "defender", stat: "defense" }, joinerSkill: "Holy Warrior", skills: [{ id: 500104, name: "Holy Warrior", slot: 4, joiner: true }, { id: 500105, name: "Conviction", slot: 5, joiner: false }, { id: 500106, name: "Exhortation", slot: 6, joiner: false }] },
  { id: 50011, name: "Amadeus", troop: "infantry", rarity: "mythic", generation: 1, widget: { scope: "rally", stat: "attack" }, joinerSkill: "Battle Ready", skills: [{ id: 500114, name: "Battle Ready", slot: 4, joiner: true }, { id: 500115, name: "Way of the Blade", slot: 5, joiner: false }, { id: 500116, name: "Unrighteous Strike", slot: 6, joiner: false }] },
  { id: 50012, name: "Jabel", troop: "cavalry", rarity: "mythic", generation: 1, widget: { scope: "defender", stat: "lethality" }, joinerSkill: "Rally Flag", skills: [{ id: 500124, name: "Rally Flag", slot: 4, joiner: true }, { id: 500125, name: "Hero's Domain", slot: 5, joiner: false }, { id: 500126, name: "Youthful Rage", slot: 6, joiner: false }] },
  { id: 50013, name: "Hilde", troop: "cavalry", rarity: "mythic", generation: 2, widget: { scope: "defender", stat: "health" }, joinerSkill: "Noble Path", skills: [{ id: 500134, name: "Noble Path", slot: 4, joiner: true }, { id: 500135, name: "Elixir of Strength", slot: 5, joiner: false }, { id: 500136, name: "Trial by Fire", slot: 6, joiner: false }] },
  { id: 50014, name: "Margot", troop: "cavalry", rarity: "mythic", generation: 4, widget: { scope: "defender", stat: "lethality" }, joinerSkill: "Warbringer", skills: [{ id: 500144, name: "Warbringer", slot: 4, joiner: true }, { id: 500145, name: "Subterfuge", slot: 5, joiner: false }, { id: 500146, name: "Sleight Hand", slot: 6, joiner: false }] },
  { id: 50015, name: "Ava", troop: "cavalry", rarity: "mythic", generation: 7, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Dissolution", skills: [{ id: 500154, name: "Dissolution", slot: 4, joiner: true }, { id: 500155, name: "Chiaroscuro", slot: 5, joiner: false }, { id: 500156, name: "Light and Cold", slot: 6, joiner: false }] },
  { id: 50016, name: "Petra", troop: "cavalry", rarity: "mythic", generation: 3, widget: { scope: "rally", stat: "attack" }, joinerSkill: "Evil Eye", skills: [{ id: 500164, name: "Evil Eye", slot: 4, joiner: true }, { id: 500165, name: "The Favor", slot: 5, joiner: false }, { id: 500166, name: "The Shield", slot: 6, joiner: false }] },
  { id: 50017, name: "Saul", troop: "archer", rarity: "mythic", generation: 1, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Taskforce Training", skills: [{ id: 500174, name: "Taskforce Training", slot: 4, joiner: true }, { id: 500176, name: "Positional Battler", slot: 6, joiner: false }] },
  { id: 50018, name: "Marlin", troop: "archer", rarity: "mythic", generation: 2, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Wild Card", skills: [{ id: 500184, name: "Wild Card", slot: 4, joiner: true }, { id: 500185, name: "Rumhead", slot: 5, joiner: false }, { id: 500186, name: "Dynamo", slot: 6, joiner: false }] },
  { id: 50019, name: "Triton", troop: "infantry", rarity: "mythic", generation: 6, widget: { scope: "defender", stat: "defense" }, joinerSkill: "Command of Power", skills: [{ id: 500194, name: "Command of Power", slot: 4, joiner: true }, { id: 500195, name: "Warfare of Power", slot: 5, joiner: false }, { id: 500196, name: "Oath of Power", slot: 6, joiner: false }] },
  { id: 50020, name: "Jaeger", troop: "archer", rarity: "mythic", generation: 3, widget: { scope: "defender", stat: "health" }, joinerSkill: "The Tempest", skills: [{ id: 500204, name: "The Tempest", slot: 4, joiner: true }, { id: 500205, name: "The Resistance", slot: 5, joiner: false }, { id: 500206, name: "The Celebration", slot: 6, joiner: false }] },
  { id: 50021, name: "Zoe", troop: "infantry", rarity: "mythic", generation: 2, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Sundering Wound", skills: [{ id: 500214, name: "Sundering Wound", slot: 4, joiner: true }, { id: 500215, name: "Charisma", slot: 5, joiner: false }, { id: 500216, name: "Infinite Arsenal", slot: 6, joiner: false }] },
  { id: 50022, name: "Rosa", troop: "archer", rarity: "mythic", generation: 4, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Chaos Gambit", skills: [{ id: 500224, name: "Chaos Gambit", slot: 4, joiner: true }, { id: 500225, name: "Enchanting Dance", slot: 5, joiner: false }, { id: 500226, name: "Golden Rhythm", slot: 6, joiner: false }] },
  { id: 50023, name: "Alcar", troop: "infantry", rarity: "mythic", generation: 4, widget: { scope: "defender", stat: "health" }, joinerSkill: "Rescuing Hands", skills: [{ id: 500234, name: "Rescuing Hands", slot: 4, joiner: true }, { id: 500235, name: "Praetorian Will", slot: 5, joiner: false }, { id: 500236, name: "Carpe Diem", slot: 6, joiner: false }] },
  { id: 50024, name: "Long Fei", troop: "infantry", rarity: "mythic", generation: 5, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Mighty Paragon", skills: [{ id: 500244, name: "Mighty Paragon", slot: 4, joiner: true }, { id: 500245, name: "Celestial Sustenance", slot: 5, joiner: false }, { id: 500246, name: "Art of War", slot: 6, joiner: false }] },
  { id: 50025, name: "Thrud", troop: "cavalry", rarity: "mythic", generation: 5, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Battle Hunger", skills: [{ id: 500255, name: "Battle Hunger", slot: 4, joiner: true }, { id: 500254, name: "Reckless Charge", slot: 5, joiner: false }, { id: 500256, name: "Ancestral Guidance", slot: 6, joiner: false }] },
  { id: 50026, name: "Vivian", troop: "archer", rarity: "mythic", generation: 5, widget: { scope: "defender", stat: "defense" }, joinerSkill: "Crouching Tiger", skills: [{ id: 500264, name: "Crouching Tiger", slot: 4, joiner: true }, { id: 500265, name: "Focus Fire", slot: 5, joiner: false }, { id: 500266, name: "Trap of Greed", slot: 6, joiner: false }] },
  { id: 50027, name: "Amane", troop: "archer", rarity: "epic", generation: 1, widget: null, joinerSkill: "Tri-Phalanx", skills: [{ id: 500274, name: "Tri-Phalanx", slot: 4, joiner: true }] },
  { id: 50028, name: "Yeonwoo", troop: "archer", rarity: "epic", generation: 1, widget: null, joinerSkill: "On Guard", skills: [{ id: 500284, name: "On Guard", slot: 4, joiner: true }] },
  { id: 50029, name: "Fahd", troop: "cavalry", rarity: "epic", generation: 1, widget: null, joinerSkill: "Desert Eclipse", skills: [{ id: 500294, name: "Desert Eclipse", slot: 4, joiner: true }] },
  { id: 50030, name: "Sophia", troop: "cavalry", rarity: "mythic", generation: 6, widget: { scope: "defender", stat: "lethality" }, joinerSkill: "Arcane Pact", skills: [{ id: 500304, name: "Arcane Pact", slot: 4, joiner: true }, { id: 500305, name: "Terror - Deathblow", slot: 5, joiner: false }, { id: 500306, name: "Terror - Annihilation", slot: 6, joiner: false }] },
  { id: 50031, name: "Yang", troop: "archer", rarity: "mythic", generation: 6, widget: { scope: "rally", stat: "lethality" }, joinerSkill: "Avalanche", skills: [{ id: 500314, name: "Avalanche", slot: 4, joiner: true }, { id: 500315, name: "Ice Zone", slot: 5, joiner: false }, { id: 500316, name: "Ambush", slot: 6, joiner: false }] },
  { id: 50032, name: "Charles", troop: "infantry", rarity: "mythic", generation: 7, widget: { scope: "defender", stat: "health" }, joinerSkill: "Intimidation", skills: [{ id: 500324, name: "Intimidation", slot: 4, joiner: true }, { id: 500325, name: "Iron Bodies", slot: 5, joiner: false }, { id: 500326, name: "Great Justice", slot: 6, joiner: false }] },
  { id: 50033, name: "Wee & Woo", troop: "archer", rarity: "mythic", generation: 7, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Artillerymen", skills: [{ id: 500334, name: "Artillerymen", slot: 4, joiner: true }, { id: 500335, name: "Chain Shelling", slot: 5, joiner: false }, { id: 500336, name: "Boom Boom", slot: 6, joiner: false }] },
  { id: 50034, name: "Diego", troop: "infantry", rarity: "mythic", generation: 8, widget: { scope: "defender", stat: "defense" }, joinerSkill: "Defensive Guidance", skills: [{ id: 500344, name: "Defensive Guidance", slot: 4, joiner: true }, { id: 500345, name: "Piercing Aura", slot: 5, joiner: false }, { id: 500346, name: "Cold Frost", slot: 6, joiner: false }] },
  { id: 50035, name: "Liz", troop: "cavalry", rarity: "mythic", generation: 8, widget: { scope: "defender", stat: "lethality" }, joinerSkill: "Alloyed Agent", skills: [{ id: 500354, name: "Alloyed Agent", slot: 4, joiner: true }, { id: 500355, name: "Vitalis Potion", slot: 5, joiner: false }, { id: 500356, name: "Horsemaster", slot: 6, joiner: false }] },
  { id: 50036, name: "Luna", troop: "archer", rarity: "mythic", generation: 8, widget: { scope: "rally", stat: "attack" }, joinerSkill: "Driving Light", skills: [{ id: 500364, name: "Driving Light", slot: 4, joiner: true }, { id: 500365, name: "Woodland Vengeance", slot: 5, joiner: false }, { id: 500366, name: "Arrowflash", slot: 6, joiner: false }] },
  { id: 50038, name: "Lotte", troop: "infantry", rarity: "mythic", generation: 9, widget: { scope: "defender", stat: "health" }, joinerSkill: "Indefatigable", skills: [{ id: 500384, name: "Indefatigable", slot: 4, joiner: true }, { id: 500385, name: "Way of the Blades", slot: 5, joiner: false }, { id: 500386, name: "Martial Inspiration", slot: 6, joiner: false }] },
  { id: 50039, name: "Bayar", troop: "cavalry", rarity: "mythic", generation: 9, widget: { scope: "rally", stat: "attack" }, joinerSkill: "Verdict of Sin", skills: [{ id: 500394, name: "Verdict of Sin", slot: 4, joiner: true }, { id: 500395, name: "Rallying Cry", slot: 5, joiner: false }, { id: 500396, name: "Breaker Flail", slot: 6, joiner: false }] },
  { id: 50040, name: "Theia", troop: "archer", rarity: "mythic", generation: 9, widget: { scope: "defender", stat: "attack" }, joinerSkill: "Forest Snare", skills: [{ id: 500404, name: "Forest Snare", slot: 4, joiner: true }, { id: 500405, name: "Warding Wood", slot: 5, joiner: false }, { id: 500406, name: "Green Rage", slot: 6, joiner: false }] },
]

/** Bonus spécial d'une arme exclusive selon son niveau (1 à 10), en %, le même pour tous les héros (catalogue jeablist). */
export const WIDGET_PCT = [0, 5, 5, 7.5, 7.5, 10, 10, 12.5, 12.5, 15] as const

export const heroByName = (name: string): HeroInfo | undefined => HEROES.find((h) => h.name === name)

/** Chemin du portrait d'un héros (null si le héros est inconnu). */
export function heroImage(name: string): string | null {
  const h = heroByName(name)
  return h ? `/heroes/${h.id}.webp` : null
}

/** Chemin de l'icône d'une compétence. */
export const skillImage = (id: number): string => `/skills/${id}.webp`

/** La compétence de joiner d'un héros (celle qui agit quand il rejoint un rallye). */
export const joinerSkillOf = (name: string): HeroSkill | undefined => heroByName(name)?.skills.find((s) => s.joiner)
