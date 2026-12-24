// Textes du simulateur : joueurs 1 et 2, lecture des captures d'un rapport, vérification des
// valeurs lues et fichier pour Frakinator. Une clé absente dans une langue est une erreur de compilation.

import type { Lang } from "@/lib/messages"
import type { Camp } from "@/lib/battle-logic"
import type { BonusField } from "@/lib/battle-manual"
import type { CaptureWarning } from "@/lib/report-fight"

export interface BattleReportText {
  /** « Joueur 1 · Attaquant » */
  player: (n: 1 | 2, camp: Camp) => string
  playerShort: (n: 1 | 2) => string
  tested: string
  wins: (n: 1 | 2) => string
  troopsOf: (player: string) => string
  heroSource: string
  heroMine: string
  heroAll: string
  startFor: (n: 1 | 2) => string
  noHero: string
  noStats: string

  readOpen: string
  readHint: string
  readTooMany: (max: number) => string
  reading: (i: number, n: number) => string
  readFailed: string
  readNoTable: string
  readDone: string
  readBonuses: string
  readNoBonuses: string
  warning: Record<CaptureWarning, string>
  idFound: (id: string) => string
  idHint: string
  idUse: string
  typesAsk: (player: string) => string
  roleLabel: string
  role: Record<Camp, string>
  roleCheck: string

  heroesTitle: string
  heroesHint: string
  checkShow: (doubts: number) => string
  checkHide: string
  checkHint: string
  toCheck: string
  allChecked: string
  doubtsLeft: (n: number) => string
  troopsTitle: string
  bonus: Record<BonusField, string>
  bonusHint: string
  widgetsRead: (list: string) => string
  widgetGap: (stat: string, seen: string, chosen: string) => string
  needTokenToSimulate: string

  frakTitle: string
  frakIntro: string
  frakOpen: string
  frakClose: string
  frakSwap: string
  frakSwapHint: (one: string, two: string) => string
  frakName: string
  frakSave: string
  frakSaved: string
  frakCopy: string
  frakCopied: string
  frakShow: string
  frakHide: string
  frakTry: string
  frakTryHint: string
  frakRound: string
  frakUnknown: (names: string) => string
  frakFailed: string
  frakUnavailable: string
}

/** « l'attaquant », « le défenseur ». */
const theCamp = (camp: string) => (/^[aeiou]/i.test(camp) ? `l'${camp.toLowerCase()}` : `le ${camp.toLowerCase()}`)

export const BATTLE_REPORT_TEXT: Record<Lang, BattleReportText> = {
  en: {
    player: (n, camp) => `Player ${n} · ${camp === "attacker" ? "Attacker" : "Defender"}`,
    playerShort: (n) => `Player ${n}`,
    tested: "Player to test",
    wins: (n) => `Player ${n} wins`,
    troopsOf: (p) => `Troops · ${p}`,
    heroSource: "Heroes this player can use",
    heroMine: "My heroes",
    heroAll: "All heroes",
    startFor: (n) => `Search for player ${n}`,
    noHero: "This player has no leader hero in this fight: there is nothing to compare.",
    noStats: "This player's raw stats are not in the fight: they cannot be ranked.",

    readOpen: "Read screenshots of the report",
    readHint:
      "Choose the screenshot with the troops and the Stat Bonuses table. Add the one of the special bonuses, and the overview, for a more exact fight. The pictures are read on your phone and are not sent anywhere.",
    readTooMany: (max) => `Only the first ${max} pictures are read.`,
    reading: (i, n) => `Reading picture ${i} of ${n}`,
    readFailed: "The pictures could not be read. Try again, or enter the fight by hand.",
    readNoTable: "No Stat Bonuses table was found. Use a full screenshot, not cropped or resized, with the 12 lines of stats visible.",
    readDone: "Screenshots read",
    readBonuses: "Special bonuses read.",
    readNoBonuses: "Special bonuses not provided: the stats shown stay exact, but the effect of changing a hero or a widget is a little less so.",
    warning: {
      icons: "The troops are not on this screenshot: fill in the numbers, levels and TG.",
      small: "Small picture: check every value. A full screenshot reads better.",
      several: "Several stat tables were chosen: only one was used.",
      unknown: "One of the pictures was not recognised and was left out.",
      unread: "A special bonus was not recognised and was left out.",
    },
    idFound: (id) => `Mail ID read: ${id}`,
    idHint: "If this report was shared in the game chat recently, its exact data (heroes and joiners included) can be loaded instead.",
    idUse: "Load the exact report",
    typesAsk: (p) => `${p}: which troop types are these?`,
    roleLabel: "Player 1 (left side of the report)",
    role: { attacker: "Attacks", defender: "Defends" },
    roleCheck: "Nothing in the screenshots says who attacks: check this choice.",

    heroesTitle: "Heroes and joiners",
    heroesHint: "They are not read on the screenshots: choose them here.",
    checkShow: (n) => (n === 0 ? "Check the stats" : `Check the stats (${n} in doubt)`),
    checkHide: "Hide the stats",
    checkHint: "The values in yellow were read with a doubt: compare them with the report.",
    toCheck: "to check",
    allChecked: "Everything is right for this player",
    doubtsLeft: (n) => `${n === 1 ? "1 value" : `${n} values`} still in doubt.`,
    troopsTitle: "Troops and stats",
    bonus: { special: "City and pet bonuses", malus: "Penalties on the enemy", crystal: "Crystal skill" },
    bonusHint: "Optional, from the Special Bonuses screen, in %. Hero widgets are not entered here.",
    widgetsRead: (list) => `Widgets read on the screenshot: ${list}.`,
    widgetGap: (stat, seen, chosen) => `${stat}: the screenshot shows ${seen} % of widgets, the heroes chosen give ${chosen} %. Check the heroes and their widget level.`,
    needTokenToSimulate: "The simulation needs a jeablist token (Settings). Reading screenshots and the Frakinator file work without it.",

    frakTitle: "Test on Frakinator",
    frakIntro: "Another simulator, made by Frak. Save this fight as a file, then load it on the site, in “PvP Battles”.",
    frakOpen: "Export for Frakinator",
    frakClose: "Close the export",
    frakSwap: "Exchange players 1 and 2",
    frakSwapHint: (one, two) => `In the file, player 1 is the ${one.toLowerCase()} and player 2 the ${two.toLowerCase()}.`,
    frakName: "File name (optional)",
    frakSave: "Save the JSON",
    frakSaved: "File ready.",
    frakCopy: "Copy",
    frakCopied: "Copied.",
    frakShow: "Show the JSON",
    frakHide: "Hide the JSON",
    frakTry: "Test on Frakinator",
    frakTryHint: "Opens Frak's site. The file is not sent automatically: you load it there.",
    frakRound: "Frakinator takes one level per type: a level in between is rounded up (10.6 becomes 11).",
    frakUnknown: (names) => `Not seen in Frakinator's menus: ${names}. If the site refuses the file, replace them.`,
    frakFailed: "The file could not be created.",
    frakUnavailable: "The final stats of this fight cannot be read: the file cannot be created.",
  },
  fr: {
    player: (n, camp) => `Joueur ${n} · ${camp === "attacker" ? "Attaquant" : "Défenseur"}`,
    playerShort: (n) => `Joueur ${n}`,
    tested: "Joueur testé",
    wins: (n) => `Victoire du joueur ${n}`,
    troopsOf: (p) => `Troupes · ${p}`,
    heroSource: "Héros que ce joueur peut utiliser",
    heroMine: "Mes héros",
    heroAll: "Tous les héros",
    startFor: (n) => `Chercher pour le joueur ${n}`,
    noHero: "Ce joueur n'a pas de héros leader dans ce combat : rien à comparer.",
    noStats: "Les stats brutes de ce joueur ne sont pas dans le combat : elles ne peuvent pas être classées.",

    readOpen: "Lire des captures du rapport",
    readHint:
      "Choisis la capture qui montre les troupes et le tableau « Stat Bonuses ». Ajoute celle des bonus spéciaux et celle du résumé pour un combat plus exact. Les images sont lues sur ton téléphone et ne sont envoyées nulle part.",
    readTooMany: (max) => `Seules les ${max} premières images sont lues.`,
    reading: (i, n) => `Lecture de l'image ${i} sur ${n}`,
    readFailed: "Les images n'ont pas pu être lues. Réessaie, ou saisis le combat à la main.",
    readNoTable: "Aucun tableau de stats trouvé. Utilise une capture entière, ni recadrée ni réduite, avec les 12 lignes de stats visibles.",
    readDone: "Captures lues",
    readBonuses: "Bonus spéciaux lus.",
    readNoBonuses: "Bonus spéciaux non fournis : les stats affichées restent exactes, mais l'effet d'un changement de héros ou de widget l'est un peu moins.",
    warning: {
      icons: "Les troupes ne sont pas sur cette capture : remplis les effectifs, les niveaux et les TG.",
      small: "Image petite : vérifie toutes les valeurs. Une capture entière se lit mieux.",
      several: "Plusieurs tableaux de stats choisis : un seul a été utilisé.",
      unknown: "Une des images n'a pas été reconnue et a été laissée de côté.",
      unread: "Un bonus spécial n'a pas été reconnu et a été laissé de côté.",
    },
    idFound: (id) => `ID de mail lu : ${id}`,
    idHint: "Si ce rapport a été partagé récemment dans le chat du jeu, ses données exactes (héros et joiners compris) peuvent être chargées à la place.",
    idUse: "Charger le rapport exact",
    typesAsk: (p) => `${p} : quels sont ces types de troupes ?`,
    roleLabel: "Joueur 1 (côté gauche du rapport)",
    role: { attacker: "Attaque", defender: "Défend" },
    roleCheck: "Rien dans les captures ne dit qui attaque : vérifie ce choix.",

    heroesTitle: "Héros et joiners",
    heroesHint: "Ils ne sont pas lus sur les captures : choisis-les ici.",
    checkShow: (n) => (n === 0 ? "Vérifier les stats" : `Vérifier les stats (${n} en doute)`),
    checkHide: "Masquer les stats",
    checkHint: "Les valeurs en jaune ont été lues avec un doute : compare-les au rapport.",
    toCheck: "à vérifier",
    allChecked: "Tout est juste pour ce joueur",
    doubtsLeft: (n) => `Encore ${n === 1 ? "1 valeur" : `${n} valeurs`} en doute.`,
    troopsTitle: "Troupes et stats",
    bonus: { special: "Bonus de ville et de familier", malus: "Malus infligés à l'ennemi", crystal: "Compétence de cristal" },
    bonusHint: "Facultatif, d'après l'écran des bonus spéciaux, en %. Les widgets des héros ne se mettent pas ici.",
    widgetsRead: (list) => `Widgets lus sur la capture : ${list}.`,
    widgetGap: (stat, seen, chosen) => `${stat} : la capture montre ${seen} % de widgets, les héros choisis en donnent ${chosen} %. Vérifie les héros et leur niveau de widget.`,
    needTokenToSimulate: "La simulation demande un jeton jeablist (Réglages). La lecture des captures et le fichier Frakinator marchent sans lui.",

    frakTitle: "Tester sur Frakinator",
    frakIntro: "Un autre simulateur, celui de Frak. Enregistre ce combat dans un fichier, puis charge-le sur le site, dans « PvP Battles ».",
    frakOpen: "Exporter pour Frakinator",
    frakClose: "Fermer l'export",
    frakSwap: "Échanger les joueurs 1 et 2",
    frakSwapHint: (one, two) => `Dans le fichier, le joueur 1 est ${theCamp(one)} et le joueur 2 ${theCamp(two)}.`,
    frakName: "Nom du fichier (facultatif)",
    frakSave: "Enregistrer le JSON",
    frakSaved: "Fichier prêt.",
    frakCopy: "Copier",
    frakCopied: "Copié.",
    frakShow: "Voir le JSON",
    frakHide: "Masquer le JSON",
    frakTry: "Tester sur Frakinator",
    frakTryHint: "Ouvre le site de Frak. Le fichier n'est pas envoyé tout seul : c'est à toi de le charger là-bas.",
    frakRound: "Frakinator prend un seul niveau par type : un niveau intermédiaire est arrondi au-dessus (10,6 devient 11).",
    frakUnknown: (names) => `Pas vus dans les menus de Frakinator : ${names}. Si le site refuse le fichier, remplace-les.`,
    frakFailed: "Le fichier n'a pas pu être créé.",
    frakUnavailable: "Les stats finales de ce combat sont illisibles : le fichier ne peut pas être créé.",
  },
}
