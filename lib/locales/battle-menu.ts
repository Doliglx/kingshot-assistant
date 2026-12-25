// Textes du menu du simulateur : choix du combat, liste des fonctions et retour.
// Une clé absente dans une langue est une erreur de compilation.

import type { Lang } from "@/lib/messages"

/** Les fonctions du simulateur, une page chacune. */
export const SIM_FUNCTIONS = ["fight", "best", "allround", "stats", "duel", "mix", "frak"] as const
export type SimFunction = (typeof SIM_FUNCTIONS)[number]

/** Le menu, rangé par usage. */
export const SIM_GROUPS = [
  { id: "read", items: ["fight"] },
  { id: "improve", items: ["best", "allround", "stats"] },
  { id: "test", items: ["duel", "mix", "frak"] },
] as const satisfies readonly { id: string; items: readonly SimFunction[] }[]

/** Les façons de donner un combat au simulateur. */
export const FIGHT_SOURCES = ["id", "captures", "manual"] as const
export type FightSource = (typeof FIGHT_SOURCES)[number]

export interface BattleMenuText {
  sources: Record<FightSource, string>
  idHint: string
  keepFight: string
  loaded: (id: string) => string
  change: string
  groups: Record<(typeof SIM_GROUPS)[number]["id"], string>
  items: Record<SimFunction, { name: string; desc: string }>
  back: string
  running: string
  runningIs: (name: string) => string
  see: string
  wasted: (n: number) => string
}

export const BATTLE_MENU_TEXT: Record<Lang, BattleMenuText> = {
  en: {
    sources: { id: "Mail ID", captures: "Screenshots", manual: "By hand" },
    idHint: "The most exact way: troops, heroes and joiners are all loaded. The report must have been shared in the game chat.",
    keepFight: "Back to the current fight",
    loaded: (id) => `Report ${id}`,
    change: "Change fight",
    groups: { read: "This fight", improve: "Improve the army", test: "Compare and test" },
    items: {
      fight: { name: "Result and armies", desc: "Win chance, losses and troops of both players" },
      best: { name: "Best setup", desc: "Heroes, joiners and ratio against this enemy" },
      allround: { name: "All-round setup", desc: "What holds up best against five enemies" },
      stats: { name: "Stats to raise first", desc: "The 12 stats, from the most useful to the least" },
      duel: { name: "Compare two heroes", desc: "Same slot, same gear, same troops" },
      mix: { name: "Try a troop mix", desc: "Your own infantry / cavalry / archer ratio" },
      frak: { name: "Frakinator", desc: "Export the fight to Frak's simulator" },
    },
    back: "All functions",
    running: "Running",
    runningIs: (name) => `Running: ${name}`,
    see: "See",
    wasted: (n) => (n === 1 ? "1 wasted joiner" : `${n} wasted joiners`),
  },
  fr: {
    sources: { id: "ID de mail", captures: "Captures", manual: "À la main" },
    idHint: "Le plus exact : troupes, héros et joiners sont tous chargés. Le rapport doit avoir été partagé dans le chat du jeu.",
    keepFight: "Revenir au combat en cours",
    loaded: (id) => `Rapport ${id}`,
    change: "Changer de combat",
    groups: { read: "Ce combat", improve: "Améliorer l'armée", test: "Comparer et tester" },
    items: {
      fight: { name: "Résultat et armées", desc: "Chances de victoire, pertes et troupes des deux joueurs" },
      best: { name: "Meilleure configuration", desc: "Héros, joiners et répartition contre cet ennemi" },
      allround: { name: "Composition passe-partout", desc: "Ce qui tient le mieux contre cinq ennemis" },
      stats: { name: "Stats à monter en priorité", desc: "Les 12 stats, de la plus utile à la moins utile" },
      duel: { name: "Comparer deux héros", desc: "Même place, même équipement, mêmes troupes" },
      mix: { name: "Tester une répartition", desc: "Ton propre ratio infanterie / cavalerie / archers" },
      frak: { name: "Frakinator", desc: "Exporter le combat vers le simulateur de Frak" },
    },
    back: "Toutes les fonctions",
    running: "En cours",
    runningIs: (name) => `En cours : ${name}`,
    see: "Voir",
    wasted: (n) => (n === 1 ? "1 joiner inutile" : `${n} joiners inutiles`),
  },
}
