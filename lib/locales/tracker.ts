// Textes de l'onglet « Localiser » (Tracker), dans les deux langues de l'application.
// Une clé absente dans une langue est une erreur de compilation.

import type { Lang } from "@/lib/messages"

export interface TrackerText {
  title: string
  subtitle: string
  idLabel: string
  intro: string
  idHint: string
  search: string
  searching: string
  invalidId: string
  needToken: string
  notFound: string
  kingdom: string
  noAlliance: string
  power: string
  position: string
  unconfirmed: string
  notOnMap: string
  noAllianceNote: string
  noKingdom: string
  source: string
}

export const TRACKER_TEXT: Record<Lang, TrackerText> = {
  en: {
    title: "Tracker",
    subtitle: "Find a player by their ID",
    idLabel: "Player ID",
    intro: "Enter a player's Governor ID to see the last city stored for them on the map.",
    idHint: "Governor ID, digits only",
    search: "Search",
    searching: "Searching…",
    invalidId: "An ID only contains digits.",
    needToken: "Add your jeablist token in Settings to use Tracker.",
    notFound: "Player not found.",
    kingdom: "Kingdom",
    noAlliance: "No alliance",
    power: "Power",
    position: "Last city seen",
    unconfirmed: "Not seen again in the latest map scan: the city may have moved.",
    notOnMap:
      "No city of this player is stored in its alliance's map data. The site only keeps cities it has already seen, so this does not prove the player has no city.",
    noAllianceNote: "This player has no alliance, so the API cannot find their city.",
    noKingdom: "The player's kingdom is unknown, so the map cannot be searched.",
    source: "Source: jeablist map data (last city seen), not the live position in game.",
  },
  fr: {
    title: "Localiser",
    subtitle: "Trouver un joueur par son ID",
    idLabel: "ID du joueur",
    intro: "Entre l'ID de gouverneur d'un joueur pour voir la dernière ville enregistrée à son nom sur la carte.",
    idHint: "ID de gouverneur, chiffres seulement",
    search: "Rechercher",
    searching: "Recherche…",
    invalidId: "Un ID ne contient que des chiffres.",
    needToken: "Ajoute ton jeton jeablist dans les réglages pour utiliser Localiser.",
    notFound: "Joueur introuvable.",
    kingdom: "Royaume",
    noAlliance: "Sans alliance",
    power: "Puissance",
    position: "Dernière ville vue",
    unconfirmed: "Pas revue au dernier passage sur la carte : la ville a peut-être bougé.",
    notOnMap:
      "Aucune ville de ce joueur n'est enregistrée dans les données de son alliance. Le site ne garde que les villes déjà vues : cela ne prouve pas qu'il n'en a pas.",
    noAllianceNote: "Ce joueur n'a pas d'alliance : l'API ne permet pas de retrouver sa ville.",
    noKingdom: "Le royaume de ce joueur est inconnu : la carte ne peut pas être consultée.",
    source: "Source : données de la carte jeablist (dernière ville vue), pas la position en direct du jeu.",
  },
}
