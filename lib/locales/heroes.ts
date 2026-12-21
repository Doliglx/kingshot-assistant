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
    note: "Tick the heroes you own and enter their stars (0 to 30, the battle simulator's scale; 30 is the maximum) and widget level (0 to 10). The battle simulator uses them to suggest leader heroes. Saved on this phone and in backups.",
    count: (n) => (n === 0 ? "No hero entered yet" : `${n} hero${n === 1 ? "" : "es"} entered`),
    edit: "Edit",
    close: "Close",
    generation: (g) => `Generation ${g}`,
    troop: { infantry: "Infantry", cavalry: "Cavalry", archer: "Archer" },
    owned: "Owned",
    notOwned: "Not owned",
    stars: "Stars",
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
    note: "Coche les héros que tu possèdes et indique leurs étoiles (0 à 30, échelle du simulateur ; 30 est le maximum) et le niveau de leur arme (0 à 10). Le simulateur de combat s'en sert pour proposer les héros du leader. Gardé sur ce téléphone et dans les sauvegardes.",
    count: (n) => (n === 0 ? "Aucun héros renseigné" : `${n} héros renseigné${n === 1 ? "" : "s"}`),
    edit: "Modifier",
    close: "Fermer",
    generation: (g) => `Génération ${g}`,
    troop: { infantry: "Infanterie", cavalry: "Cavalerie", archer: "Archers" },
    owned: "Possédé",
    notOwned: "Non possédé",
    stars: "Étoiles",
    widget: "Arme",
    widgetScope: (scope, stat) =>
      `Arme : ${STAT_FR[stat] ?? stat}, ${scope === "rally" ? "en attaque / rally" : scope === "defender" ? "en défense seulement" : scope}`,
    noWidget: "Pas d'arme",
    clear: "Effacer mes héros",
    clearConfirm: "Effacer tous les héros renseignés ?",
    simButton: "Renseigner mes héros et armes",
    simUsing: (n) => `Héros du leader : tes ${n} héros des Réglages, avec leurs étoiles et leurs armes.`,
    simEmpty: "Renseigne tes héros dans les Réglages pour des propositions à ton niveau.",
  },
}
