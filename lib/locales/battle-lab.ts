// Textes des analyses du simulateur : saisie à la main, joiners inutiles, stats à monter en
// priorité et composition passe-partout. Une clé absente dans une langue est une erreur de compilation.

import type { Lang } from "@/lib/messages"
import type { Camp, StatName, TroopType } from "@/lib/battle-logic"
import type { AllRoundPhase } from "@/lib/battle-allround"
import type { ManualBattle } from "@/lib/battle-manual"

export interface BattleLabText {
  camp: Record<Camp, string>
  stat: Record<StatName, string>
  /** « létalité des archers » */
  statOf: (stat: string, troop: TroopType) => string
  cost: (calls: number, minutes: number) => string
  wait: string
  stopped: string
  restart: string

  manualOpen: string
  manualClose: string
  manualTitle: string
  manualIntro: string
  manualBattle: string
  manualBattles: Record<ManualBattle, string>
  manualCopy: (camp: string) => string
  manualCount: string
  manualTier: string
  manualTg: string
  manualHero: string
  manualNone: string
  manualWidget: string
  manualStats: string
  manualJoiners: string
  manualJoiner: (n: number) => string
  manualBare: string
  manualBareHint: string
  manualSpecial: string
  manualSpecialHint: string
  manualSubmit: string
  manualMissing: string
  manualProblem: {
    no_troops: string
    count: (troop: string) => string
    tier: (troop: string, maxTier: number, maxTg: number) => string
    widget: (troop: string) => string
    stat: (stat: string) => string
    special: string
  }
  manualLoaded: string

  alertTitle: string
  alertLost: (n: number) => string
  alertDuplicate: (hero: string, skill: string) => string
  alertLeader: (hero: string, skill: string) => string
  alertUseless: (hero: string, skill: string) => string
  alertNote: string

  statsTitle: string
  statsIntro: (points: number) => string
  statsCamp: string
  statsStart: string
  statsProgress: string
  statsUnit: (value: string) => string
  statsTop: (a: string, b: string) => string
  statsHint: (points: number) => string
  statsNotClose: string

  allTitle: string
  allIntro: string
  allCamp: Record<Camp, string>
  allStart: string
  allPhase: Record<AllRoundPhase, string>
  allAverage: string
  allWorst: string
  allVersus: (now: string) => string
  allTroops: (pct: string) => string
  allSame: string
  allEnemies: Record<Camp, string>
  allEnemiesHint: string
  allNow: string
  allNotClose: string
  allCaveat: string
  allUnavailable: string
}

export const BATTLE_LAB_TEXT: Record<Lang, BattleLabText> = {
  en: {
    camp: { attacker: "Attacker", defender: "Defender" },
    stat: { attack: "Attack", defense: "Defense", lethality: "Lethality", health: "Health" },
    statOf: (stat, troop) => `${{ infantry: "Infantry", cavalry: "Cavalry", archer: "Archer" }[troop]} ${stat.toLowerCase()}`,
    cost: (n, min) => `About ${n} simulations, about ${min} min. Each one counts in your daily request quota.`,
    wait: "A search is already running. Wait for it to end or stop it.",
    stopped: "Analysis stopped.",
    restart: "Run again",

    manualOpen: "No mail ID? Enter the fight by hand",
    manualClose: "Close the manual entry",
    manualTitle: "Fight entered by hand",
    manualIntro:
      "For a report whose ID cannot be read, or a fight that has not happened yet. Copy both armies and the stats from the report's Bonus Details. What you type is kept on this phone.",
    manualBattle: "Type of fight",
    manualBattles: { rally: "Rally", city: "City, solo", camp: "Camp, solo" },
    manualCopy: (camp) => `Copy from the ${camp.toLowerCase()}`,
    manualCount: "Troops",
    manualTier: "Tier",
    manualTg: "TG",
    manualHero: "Leader hero",
    manualNone: "None",
    manualWidget: "Widget",
    manualStats: "Stats shown (%)",
    manualJoiners: "The 4 joiners that count (skill at level 5)",
    manualJoiner: (n) => `Joiner ${n}`,
    manualBare: "These stats come from a fight with no active widget",
    manualBareHint: "Tick this for stats taken from a beast, a camp or a solo attack: the widgets are then added by the simulator.",
    manualSpecial: "Other special bonuses active (%)",
    manualSpecialHint: "Optional: city and pet bonuses added together. Without it, the effect of changing a hero or a widget is a little less exact.",
    manualSubmit: "Simulate this fight",
    manualMissing: "Missing or not valid:",
    manualProblem: {
      no_troops: "no troops entered",
      count: (troop) => `${troop}: number of troops`,
      tier: (troop, t, g) => `${troop}: tier from 1 to ${t}, TG from 0 to ${g}`,
      widget: (troop) => `${troop}: widget from 0 to 10`,
      stat: (stat) => stat,
      special: "other special bonuses",
    },
    manualLoaded: "Fight entered by hand",

    alertTitle: "Wasted joiners",
    alertLost: (n) => (n === 1 ? "1 joiner slot wasted" : `${n} joiner slots wasted`),
    alertDuplicate: (hero, skill) => `Several ${hero} among the joiners that count: ${skill} does not stack, only one counts.`,
    alertLeader: (hero, skill) => `${hero} is already a leader: as a joiner, ${skill} does not stack and adds nothing.`,
    alertUseless: (hero, skill) => `${hero} as a joiner adds nothing: ${skill} has no effect in a real fight.`,
    alertNote: "According to the jeablist simulator. Another joiner in that slot would do better.",

    statsTitle: "Stats to raise first",
    statsIntro: (p) => `Measures what +${p} raw points bring on each stat, one at a time, in a close fight with this army.`,
    statsCamp: "Army to study",
    statsStart: "Rank the stats",
    statsProgress: "Measuring",
    statsUnit: (v) => `${v} % troops`,
    statsTop: (a, b) => `First: ${a}, then ${b}.`,
    statsHint: (p) =>
      `Each value is the share of extra troops that would help as much as +${p} raw points on that stat. Raw points are those from gear, gems or research, before special bonuses. Gaps under about 0.3 % are not significant. The ranking depends on the troop ratio and heroes of this fight.`,
    statsNotClose: "No enemy size tested gives a close fight: this ranking is not reliable.",

    allTitle: "All-round setup",
    allIntro: "Looks for the heroes, joiners and ratio that hold up best against five different enemies, instead of only the one in the report.",
    allCamp: { attacker: "Attack", defender: "Garrison" },
    allStart: "Find the all-round setup",
    allPhase: {
      stats: "Hero stats",
      balance: "Setting up close fights",
      heroes: "Leader heroes",
      joiners: "Joiners",
      mix: "Troop ratio",
      confirm: "Check over 1,000 fights",
    },
    allAverage: "Average win chance",
    allWorst: "Worst enemy",
    allVersus: (now) => `Report's setup against the same enemies: ${now} on average.`,
    allTroops: (p) => `Against these enemies, the change is worth about ${p} % more troops.`,
    allSame: "The report's setup is already the best tested against these five enemies.",
    allEnemies: { attacker: "Against each garrison", defender: "Against each attacker" },
    allEnemiesHint: "Each enemy has the stats of the report's enemy, with other heroes and another ratio. Its size is set halfway between what the report's setup can hold and what the new one can hold.",
    allNow: "report",
    allNotClose: "no close fight found",
    allCaveat:
      "Simulator results, not a guarantee in game. The win chances only compare setups with each other: they depend on the enemy size chosen here. Gear stays that of the report, and a replacement hero has its own stats.",
    allUnavailable: "This report does not let the heroes' stats be swapped: the all-round setup cannot be computed.",
  },
  fr: {
    camp: { attacker: "Attaquant", defender: "Défenseur" },
    stat: { attack: "Attaque", defense: "Défense", lethality: "Létalité", health: "Santé" },
    statOf: (stat, troop) => `${stat} ${{ infantry: "de l'infanterie", cavalry: "de la cavalerie", archer: "des archers" }[troop]}`,
    cost: (n, min) => `Environ ${n} simulations, environ ${min} min. Chacune compte dans ton quota quotidien.`,
    wait: "Une recherche est déjà en cours. Attends sa fin ou arrête-la.",
    stopped: "Analyse arrêtée.",
    restart: "Relancer",

    manualOpen: "Pas d'ID de mail ? Saisir le combat à la main",
    manualClose: "Fermer la saisie à la main",
    manualTitle: "Combat saisi à la main",
    manualIntro:
      "Pour un rapport dont l'ID n'est pas lisible, ou un combat qui n'a pas encore eu lieu. Recopie les deux armées et les stats de « Bonus Details » du rapport. Ta saisie est gardée sur ce téléphone.",
    manualBattle: "Type de combat",
    manualBattles: { rally: "Rally", city: "Ville, solo", camp: "Camp, solo" },
    manualCopy: (camp) => `Copier depuis : ${camp.toLowerCase()}`,
    manualCount: "Troupes",
    manualTier: "Tier",
    manualTg: "TG",
    manualHero: "Héros leader",
    manualNone: "Aucun",
    manualWidget: "Widget",
    manualStats: "Stats affichées (%)",
    manualJoiners: "Les 4 joiners comptés (skill au niveau 5)",
    manualJoiner: (n) => `Joiner ${n}`,
    manualBare: "Ces stats viennent d'un combat sans widget actif",
    manualBareHint: "Coche pour des stats relevées contre une bête, un camp ou en attaque solo : le simulateur ajoute alors les widgets.",
    manualSpecial: "Autres bonus spéciaux actifs (%)",
    manualSpecialHint: "Facultatif : bonus de ville et de familier additionnés. Sans lui, l'effet d'un changement de héros ou de widget est un peu moins exact.",
    manualSubmit: "Simuler ce combat",
    manualMissing: "Manquant ou non valable :",
    manualProblem: {
      no_troops: "aucune troupe saisie",
      count: (troop) => `${troop} : nombre de troupes`,
      tier: (troop, t, g) => `${troop} : tier de 1 à ${t}, TG de 0 à ${g}`,
      widget: (troop) => `${troop} : widget de 0 à 10`,
      stat: (stat) => stat,
      special: "autres bonus spéciaux",
    },
    manualLoaded: "Combat saisi à la main",

    alertTitle: "Joiners inutiles",
    alertLost: (n) => (n === 1 ? "1 place de joiner perdue" : `${n} places de joiner perdues`),
    alertDuplicate: (hero, skill) => `Plusieurs ${hero} parmi les joiners comptés : ${skill} ne se cumule pas, un seul compte.`,
    alertLeader: (hero, skill) => `${hero} est déjà leader : en joiner, ${skill} ne se cumule pas et n'apporte rien.`,
    alertUseless: (hero, skill) => `${hero} en joiner n'apporte rien : ${skill} n'a pas d'effet dans un vrai combat.`,
    alertNote: "D'après le simulateur jeablist. Un autre joiner à cette place ferait mieux.",

    statsTitle: "Stats à monter en priorité",
    statsIntro: (p) => `Mesure ce que rapportent +${p} points bruts sur chaque stat, une par une, dans un combat serré avec cette armée.`,
    statsCamp: "Armée à étudier",
    statsStart: "Classer les stats",
    statsProgress: "Mesure en cours",
    statsUnit: (v) => `${v} % de troupes`,
    statsTop: (a, b) => `D'abord : ${a}, puis ${b}.`,
    statsHint: (p) =>
      `Chaque valeur est la part de troupes en plus qui aiderait autant que +${p} points bruts sur cette stat. Les points bruts sont ceux de l'équipement, des gemmes ou des recherches, avant les bonus spéciaux. Un écart de moins d'environ 0,3 % n'est pas significatif. Le classement dépend de la répartition et des héros de ce combat.`,
    statsNotClose: "Aucun effectif ennemi testé ne donne un combat serré : ce classement n'est pas fiable.",

    allTitle: "Composition passe-partout",
    allIntro: "Cherche les héros, les joiners et la répartition qui tiennent le mieux contre cinq ennemis différents, au lieu du seul ennemi du rapport.",
    allCamp: { attacker: "Attaque", defender: "Garnison" },
    allStart: "Chercher la composition passe-partout",
    allPhase: {
      stats: "Stats des héros",
      balance: "Réglage de combats serrés",
      heroes: "Héros du leader",
      joiners: "Joiners",
      mix: "Répartition des troupes",
      confirm: "Vérification sur 1 000 combats",
    },
    allAverage: "Victoires en moyenne",
    allWorst: "Pire ennemi",
    allVersus: (now) => `Composition du rapport contre les mêmes ennemis : ${now} en moyenne.`,
    allTroops: (p) => `Contre ces ennemis, le changement vaut environ ${p} % de troupes en plus.`,
    allSame: "La composition du rapport est déjà la meilleure testée contre ces cinq ennemis.",
    allEnemies: { attacker: "Contre chaque garnison", defender: "Contre chaque attaquant" },
    allEnemiesHint: "Chaque ennemi a les stats de l'ennemi du rapport, avec d'autres héros et une autre répartition. Son effectif est réglé à mi-chemin entre ce que tient la composition du rapport et ce que tient la nouvelle.",
    allNow: "rapport",
    allNotClose: "aucun combat serré trouvé",
    allCaveat:
      "Résultats du simulateur, pas une garantie en jeu. Les chances de victoire servent seulement à comparer les compositions entre elles : elles dépendent de l'effectif ennemi choisi ici. L'équipement reste celui du rapport, et un héros remplaçant a ses propres stats.",
    allUnavailable: "Ce rapport ne permet pas d'échanger les stats des héros : la composition passe-partout ne peut pas être calculée.",
  },
}
