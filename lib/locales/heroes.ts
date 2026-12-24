// Textes du panneau « Mes héros » (Réglages) et du lien depuis le simulateur.

import type { Lang } from "@/lib/messages"

export interface HeroesText {
  title: string
  note: string
  count: (n: number) => string
  edit: string
  close: string
  generation: (g: number) => string
  troop: Record<"infantry" | "cavalry" | "archer", string>
  owned: string
  notOwned: string
  stars: string
  starLess: string
  starMore: string
  starValue: (full: number, petals: number) => string
  widget: string
  widgetScope: (scope: string, stat: string) => string
  noWidget: string
  clear: string
  clearConfirm: string
  /** Simulateur */
  simButton: string
  simUsing: (n: number) => string
  simEmpty: string
}

const STAT_FR: Record<string, string> = { attack: "attaque", defense: "défense", lethality: "létalité", health: "santé" }

export const HEROES_TEXT: Record<Lang, HeroesText> = {
  en: {
    title: "My heroes",
    note: "Tick the heroes you own, tap their stars as shown in the game (6 points per star; the centre fills the whole star, − and + adjust by one point) and enter their widget level (0 to 10). The battle simulator uses them to suggest leader heroes. Saved on this phone and in backups.",
    count: (n) => (n === 0 ? "No hero entered yet" : `${n} hero${n === 1 ? "" : "es"} entered`),
    edit: "Edit",
    close: "Close",
    generation: (g) => `Generation ${g}`,
    troop: { infantry: "Infantry", cavalry: "Cavalry", archer: "Archer" },
    owned: "Owned",
    notOwned: "Not owned",
    stars: "Stars",
    starLess: "one point less",
    starMore: "one point more",
    starValue: (full, petals) => `${full} star${full === 1 ? "" : "s"}${petals > 0 ? ` + ${petals}/6` : ""}`,
    widget: "Widget",
    widgetScope: (scope, stat) => `Widget: ${stat}, ${scope === "rally" ? "when attacking / rallying" : scope === "defender" ? "when defending only" : scope}`,
    noWidget: "No widget",
    clear: "Clear my heroes",
    clearConfirm: "Clear every hero entered?",
    simButton: "Enter my heroes and widgets",
    simUsing: (n) => `Leader heroes: your ${n} hero${n === 1 ? "" : "es"} from Settings, with their stars and widgets.`,
    simEmpty: "Enter your heroes in Settings to get suggestions at your own levels.",
  },
  fr: {
    title: "Mes héros",
    note: "Coche les héros que tu possèdes, touche leurs étoiles comme dans le jeu (6 branches par étoile ; le centre remplit toute l'étoile, − et + ajustent d'une branche) et indique le niveau de leur widget (0 à 10). Le simulateur de combat s'en sert pour proposer les héros du leader. Gardé sur ce téléphone et dans les sauvegardes.",
    count: (n) => (n === 0 ? "Aucun héros renseigné" : `${n} héros renseigné${n === 1 ? "" : "s"}`),
    edit: "Modifier",
    close: "Fermer",
    generation: (g) => `Génération ${g}`,
    troop: { infantry: "Infanterie", cavalry: "Cavalerie", archer: "Archers" },
    owned: "Possédé",
    notOwned: "Non possédé",
    stars: "Étoiles",
    starLess: "une branche de moins",
    starMore: "une branche de plus",
    starValue: (full, petals) => `${full} étoile${full > 1 ? "s" : ""}${petals > 0 ? ` + ${petals}/6` : ""}`,
    widget: "Widget",
    widgetScope: (scope, stat) =>
      `Widget : ${STAT_FR[stat] ?? stat}, ${scope === "rally" ? "en attaque / rally" : scope === "defender" ? "en défense seulement" : scope}`,
    noWidget: "Pas de widget",
    clear: "Effacer mes héros",
    clearConfirm: "Effacer tous les héros renseignés ?",
    simButton: "Renseigner mes héros et widgets",
    simUsing: (n) => `Héros du leader : tes ${n} héros des Réglages, avec leurs étoiles et leurs widgets.`,
    simEmpty: "Renseigne tes héros dans les Réglages pour des propositions à ton niveau.",
  },
}
