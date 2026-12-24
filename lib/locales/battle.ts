// Textes du module « Simulateur de combat », dans les deux langues de l'application.
// Une clé absente dans une langue est une erreur de compilation.

import type { Lang } from "@/lib/messages"
import type { Camp, Side, TroopType } from "@/lib/battle-logic"

export interface BattleText {
  reportTitle: string
  intro: string
  mailLabel: string
  mailHint: string
  simulate: string
  simulating: string
  invalidMail: string
  needToken: string
  notFound: string
  noArmy: string
  side: Record<Side, string>
  troop: Record<TroopType, string>
  realFight: string
  simFight: (runs: number) => string
  lossesDealt: string
  lossesTaken: string
  manualTitle: string
  manualHint: string
  sum: (n: number) => string
  simulateMix: string
  optTitle: string
  optIntro: (n: number) => string
  optStart: string
  optStop: string
  optStopped: string
  optPhase: Record<1 | 2 | 3 | 4, string>
  optProgress: (done: number, total: number) => string
  optBest: string
  optVsReal: (gain: string) => string
  optSame: string
  optApply: string
  optConfirmed: string
  rallyTitle: string
  rallyIntro: (counted: number) => string
  rallyStart: string
  rallyPhase: { heroes: string; solo: string; team: string; confirm: string }
  rallyHeroes: string
  rallyJoiners: (counted: number) => string
  rallyNow: string
  rallyBest: string
  rallyVsReal: (gain: string) => string
  rallySame: string
  rallyFree: (n: number) => string
  rallyGen: string
  rallyGenOption: (g: number) => string
  rallyStar: string
  rallyWidget: string
  rallyJoinerLv: string
  rallySame2: string
  rallyLevelsBad: (maxStar: number, maxWidget: number) => string
  rallyOwned: string
  rallyJoinersOwned: string
  rallyCaveat: string
  caveat: string
  bestTitle: string
  bestIntro: (calls: number) => string
  bestPhase: { stats: string; heroes: string; joiners: string; team: string; mix: string; confirm: string }
  bestRatio: string
  bestCached: (when: string) => string
  bestVsReal: (gain: string, taken: boolean) => string
  bestSame: string
  bestCaveat: Record<Camp, string>
  bestCaveatNoStats: string
  optionsTitle: string
  optionsShow: string
  optionsHide: string
  rerun: string
  restart: string
  catalogNeeded: string
  duelTitle: string
  duelIntro: string
  duelFirst: string
  duelSecond: string
  duelHero: (label: string, gen: number) => string
  duelJoiners: string
  duelJoinersReport: string
  duelJoinersBest: string
  duelLevels: string
  duelLevelsSame: string
  duelLevelsMine: string
  duelStart: string
  duelWait: string
  duelCost: (calls: number, minutes: number) => string
  duelStopped: string
  duelPhase: { stats: string; joiners: string; balance: string; fights: string }
  duelAll: (name: string) => string
  duelAllTie: string
  duelDepends: (type: string) => string
  duelTie: string
  duelBetter: (name: string) => string
  duelRows: (type: string) => string
  duelRowsHint: (player: string) => string
  duelNotClose: string
  duelReport: string
  duelWith: (name: string) => string
  duelDouble: (name: string, skills: string) => string
  duelCaveat: string
  duelCaveatNoStats: string
}

/** « de cavalerie », « d'infanterie », « d'archers ». */
const ofType = (type: string) => (/^[aeiou]/.test(type) ? `d'${type}` : `de ${type}`)

export const BATTLE_TEXT: Record<Lang, BattleText> = {
  en: {
    reportTitle: "Battle report",
    intro: "Enter the mail ID of a battle report shared in chat, or read screenshots of any report. The fight is replayed by the jeablist simulator.",
    mailLabel: "Report mail ID",
    mailHint: "Mail ID, digits only",
    simulate: "Simulate",
    simulating: "Simulating…",
    invalidMail: "A mail ID only contains digits.",
    needToken: "Add your jeablist token in Settings to use the simulator.",
    notFound: "Report not found. Only a report shared in chat can be read.",
    noArmy: "The simulator did not return the attacker's army for this report.",
    side: { attacker: "Attacker", defender: "Defender", draw: "Draw" },
    troop: { infantry: "Infantry", cavalry: "Cavalry", archer: "Archers" },
    realFight: "Real fight",
    simFight: (runs) => `Simulation (${runs} fights)`,
    lossesDealt: "Losses dealt (avg.)",
    lossesTaken: "Losses taken (avg.)",
    manualTitle: "Try a troop mix",
    manualHint: "Same total, same heroes. Inside each type, the report's tiers and TG are kept.",
    sum: (n) => `Total: ${n} %`,
    simulateMix: "Simulate this mix",
    optTitle: "Best troop mix",
    optIntro: (n) =>
      `Tests about ${n} mixes, then checks the best ones over 1,000 fights. It takes under a minute, and each simulation counts in your daily request budget.`,
    optStart: "Find the best mix",
    optStop: "Stop",
    optStopped: "Search stopped.",
    optPhase: { 1: "Grid at 20 %", 2: "Refining at 10 %", 3: "Refining at 5 %", 4: "Check over 1,000 fights" },
    optProgress: (done, total) => `${done} / ${total}`,
    optBest: "Best mix found",
    optVsReal: (gain) => `${gain} losses dealt compared with the real mix (1,000 fights each).`,
    optSame: "The real mix is already the best one tested.",
    optApply: "Use this mix",
    optConfirmed: "Checked over 1,000 fights",
    rallyTitle: "Rally: leader heroes and joiners",
    rallyIntro: (n) =>
      `Tries each hero in the leader's three slots, then looks for the best ${n} joiners (the game counts ${n}). At most one simulation per second (API limit), each counted in your daily request quota.`,
    rallyStart: "Find the best heroes and joiners",
    rallyPhase: { heroes: "Leader heroes", solo: "Joiners one by one", team: "Joiner team", confirm: "Check over 1,000 fights" },
    rallyHeroes: "Leader heroes",
    rallyJoiners: (n) => `Joiners (${n} counted)`,
    rallyNow: "In the report",
    rallyBest: "Best found",
    rallyVsReal: (gain) => `${gain} enemy losses compared with the report's heroes and joiners (1,000 fights each).`,
    rallySame: "The report's heroes and joiners are already the best tested.",
    rallyGen: "Hero generations unlocked",
    rallyGenOption: (g) => `Up to gen ${g}`,
    rallyStar: "Stars",
    rallyWidget: "Widget",
    rallyJoinerLv: "Joiner skill",
    rallySame2: "For replacement heroes. Stars and widget left empty = same as the replaced hero.",
    rallyLevelsBad: (s, w) => `Stars 1 to ${s}, widget 0 to ${w}, joiner skill 1 to 5. Leave stars and widget empty to keep the replaced hero's level.`,
    rallyOwned: "Heroes available (tap to remove one nobody in the rally has):",
    rallyJoinersOwned: "Joiners available in your alliance (tap to remove one nobody has):",
    rallyFree: (n) => `${n === 1 ? "1 slot" : `${n} slots`}: no tested joiner adds anything more in the simulator (for example a duplicate that does not stack).`,
    rallyCaveat:
      "A replacement hero keeps the gear of the hero it replaces, with the stars and widget level chosen above (or the replaced hero's). Joiner skills use the level chosen above. When attacking, a widget that only works on defense counts as 0 for every hero compared. Bonuses already included in the report's stats (probably including the original heroes' active widgets) still count, so a replacement can be slightly overestimated. Check that these heroes are really available.",
    caveat:
      "Indicative results: the site's model estimates stats above TG 5 and runs high on rally losses. The joiners' troops are assumed available.",
    bestTitle: "Best setup",
    bestIntro: (n) =>
      `Worked out for player 1 as soon as a fight is loaded, and for the other player on request: leader heroes, then joiners (rallies), then the troop ratio. About ${n} simulations (about ${Math.ceil((n * 1.05) / 60)} min, the API allows one per second); each one counts in your daily request quota. The result is kept 24 h for this report.`,
    bestPhase: { stats: "Hero stats", heroes: "Leader heroes", joiners: "Joiners one by one", team: "Joiner team", mix: "Troop ratio", confirm: "Check over 1,000 fights" },
    bestRatio: "Troop ratio",
    bestCached: (when) => `Result kept from ${when}, no new request.`,
    bestVsReal: (gain, taken) => `${gain} ${taken ? "losses taken" : "enemy losses"} compared with the report as it was (heroes, joiners and ratio; 1,000 fights each).`,
    bestSame: "The report's setup is already the best tested.",
    bestCaveat: {
      attacker:
        "Indicative: each hero is tested with its own stats (stars, widget) and the gear of the hero it replaces. A defense-only widget still adds its Lethality and Health to the hero, but its special bonus does not count when attacking. Troop counts keep the report's total and its tier / TG mix.",
      defender:
        "Indicative: each hero is tested with its own stats (stars, widget) and the gear of the hero it replaces. A rally-only widget still adds its Lethality and Health to the hero, but its special bonus does not count when defending. Troop counts keep the report's total and its tier / TG mix.",
    },
    bestCaveatNoStats:
      "Indicative: this report does not let the heroes' stats be swapped, so a replacement hero is tested with the stats of the one it replaces and may be over- or underestimated. Troop counts keep the report's total and its tier / TG mix.",
    optionsTitle: "Search options",
    optionsShow: "Options",
    optionsHide: "Hide options",
    rerun: "Search again with these options",
    restart: "Search again",
    catalogNeeded: "The simulator's hero list could not be read.",
    duelTitle: "Compare two heroes",
    duelIntro: "Puts two heroes in the same leader slot of this report, with the same gear and the same troops, to see which one does better.",
    duelFirst: "First hero",
    duelSecond: "Second hero",
    duelHero: (label, gen) => `${label} · gen ${gen}`,
    duelJoiners: "Joiners",
    duelJoinersReport: "From the report",
    duelJoinersBest: "Best for each hero",
    duelLevels: "Hero levels",
    duelLevelsSame: "Same for both",
    duelLevelsMine: "My heroes",
    duelStart: "Compare",
    duelWait: "A search is already running. Wait for it to end or stop it.",
    duelCost: (n, min) => `About ${n} simulations, about ${min} min. Each one counts in your daily request quota.`,
    duelStopped: "Comparison stopped.",
    duelPhase: { stats: "Hero stats", joiners: "Best joiners", balance: "Setting up close fights", fights: "Fights (1,000 each)" },
    duelAll: (name) => `${name} is better at every share tested.`,
    duelAllTie: "No clear difference between these two heroes.",
    duelDepends: (type) => `It depends on the share of ${type}:`,
    duelTie: "Even",
    duelBetter: (name) => `${name} is better`,
    duelRows: (type) => `By share of ${type}`,
    duelRowsHint: (player) =>
      `${player}'s win chance, then average losses dealt, over 1,000 fights. On each row the enemy's size is set so that the fight is close with the first hero: compare the two heroes on the same row, not the rows with each other.`,
    duelNotClose: "No enemy size tested gives a close fight here.",
    duelReport: "With the report's armies",
    duelWith: (name) => `With ${name}`,
    duelDouble: (name, skills) => `${name} as leader: ${skills} is also brought by a joiner and does not stack in the simulator, so one joiner slot is lost.`,
    duelCaveat:
      "Simulator results, not a guarantee in game. Below about 4 points of win chance, a gap can be down to luck and is shown as even. Leader skills are set to their maximum for both heroes. The other troop types keep the report's proportions between them.",
    duelCaveatNoStats:
      "Simulator results, not a guarantee in game. This report does not let the heroes' stats be swapped: both heroes are tested with the stats of the report, so only their skills are compared.",
  },
  fr: {
    reportTitle: "Rapport de combat",
    intro: "Entre l'ID de mail d'un rapport partagé dans le chat, ou lis les captures de n'importe quel rapport. Le combat est rejoué par le simulateur jeablist.",
    mailLabel: "ID de mail du rapport",
    mailHint: "ID de mail, chiffres seulement",
    simulate: "Simuler",
    simulating: "Simulation…",
    invalidMail: "Un ID de mail ne contient que des chiffres.",
    needToken: "Ajoute ton jeton jeablist dans les réglages pour utiliser le simulateur.",
    notFound: "Rapport introuvable. Seul un rapport partagé dans le chat peut être lu.",
    noArmy: "Le simulateur n'a pas renvoyé l'armée de l'attaquant pour ce rapport.",
    side: { attacker: "Attaquant", defender: "Défenseur", draw: "Égalité" },
    troop: { infantry: "Infanterie", cavalry: "Cavalerie", archer: "Archers" },
    realFight: "Combat réel",
    simFight: (runs) => `Simulation (${runs} combats)`,
    lossesDealt: "Pertes infligées (moy.)",
    lossesTaken: "Pertes subies (moy.)",
    manualTitle: "Tester une répartition",
    manualHint: "Même total, mêmes héros. Dans chaque type, les tiers et TG du rapport sont gardés.",
    sum: (n) => `Total : ${n} %`,
    simulateMix: "Simuler cette répartition",
    optTitle: "Meilleure répartition",
    optIntro: (n) =>
      `Teste environ ${n} répartitions, puis vérifie les meilleures sur 1 000 combats. Compte moins d'une minute ; chaque simulation compte dans ton quota quotidien de requêtes.`,
    optStart: "Chercher la meilleure répartition",
    optStop: "Arrêter",
    optStopped: "Recherche arrêtée.",
    optPhase: { 1: "Grille à 20 %", 2: "Affinage à 10 %", 3: "Affinage à 5 %", 4: "Vérification sur 1 000 combats" },
    optProgress: (done, total) => `${done} / ${total}`,
    optBest: "Meilleure répartition trouvée",
    optVsReal: (gain) => `${gain} de pertes infligées par rapport à la répartition réelle (1 000 combats chacune).`,
    optSame: "La répartition réelle est déjà la meilleure testée.",
    optApply: "Utiliser cette répartition",
    optConfirmed: "Vérifié sur 1 000 combats",
    rallyTitle: "Ralliement : héros du leader et joiners",
    rallyIntro: (n) =>
      `Teste chaque héros aux trois places du leader, puis cherche les ${n} meilleurs joiners (le jeu en compte ${n}). Une simulation par seconde au plus (limite de l'API) ; chacune compte dans ton quota quotidien de requêtes.`,
    rallyStart: "Chercher les meilleurs héros et joiners",
    rallyPhase: { heroes: "Héros du leader", solo: "Joiners un par un", team: "Équipe de joiners", confirm: "Vérification sur 1 000 combats" },
    rallyHeroes: "Héros du leader",
    rallyJoiners: (n) => `Joiners (${n} comptés)`,
    rallyNow: "Dans le rapport",
    rallyBest: "Meilleur trouvé",
    rallyVsReal: (gain) => `${gain} de pertes infligées par rapport aux héros et joiners du rapport (1 000 combats chacun).`,
    rallySame: "Les héros et joiners du rapport sont déjà les meilleurs testés.",
    rallyGen: "Générations de héros débloquées",
    rallyGenOption: (g) => `Jusqu'à la gén. ${g}`,
    rallyStar: "Étoiles",
    rallyWidget: "Widget",
    rallyJoinerLv: "Comp. joiner",
    rallySame2: "Pour les héros remplaçants. Étoiles et widget vides = comme le héros remplacé.",
    rallyLevelsBad: (s, w) => `Étoiles de 1 à ${s}, widget de 0 à ${w}, compétence de joiner de 1 à 5. Laisse étoiles et widget vides pour garder le niveau du héros remplacé.`,
    rallyOwned: "Héros disponibles (touche pour retirer un héros que personne du rally n'a) :",
    rallyJoinersOwned: "Joiners disponibles dans ton alliance (touche pour retirer un héros que personne n'a) :",
    rallyFree: (n) => `${n === 1 ? "1 place" : `${n} places`} : aucun joiner testé n'apporte plus dans le simulateur (par exemple un double qui ne se cumule pas).`,
    rallyCaveat:
      "Un héros remplaçant garde l'équipement du héros qu'il remplace, avec les étoiles et le niveau de widget choisis plus haut (ou ceux du héros remplacé). Les compétences de joiner utilisent le niveau choisi plus haut. En attaque, un widget qui n'agit qu'en défense est compté à 0, pour tous les héros comparés. Les bonus déjà inclus dans les stats du rapport (dont, probablement, les widgets actifs des héros d'origine) restent comptés : un remplacement peut être un peu surestimé. Vérifie que ces héros sont bien disponibles.",
    caveat:
      "Résultats indicatifs : le modèle du site estime les stats au-delà de TG 5 et surestime les pertes des rallies. Les troupes des joueurs du rally sont supposées disponibles.",
    bestTitle: "Meilleure configuration",
    bestIntro: (n) =>
      `Calculée pour le joueur 1 dès l'ouverture du combat, et sur demande pour l'autre joueur : héros du leader, puis joiners (ralliement), puis répartition des troupes. Environ ${n} simulations (environ ${Math.ceil((n * 1.05) / 60)} min, l'API en accepte une par seconde) ; chacune compte dans ton quota quotidien. Le résultat est gardé 24 h pour ce rapport.`,
    bestPhase: { stats: "Stats des héros", heroes: "Héros du leader", joiners: "Joiners un par un", team: "Équipe de joiners", mix: "Répartition des troupes", confirm: "Vérification sur 1 000 combats" },
    bestRatio: "Répartition des troupes",
    bestCached: (when) => `Résultat gardé du ${when}, sans nouvelle requête.`,
    bestVsReal: (gain, taken) => `${gain} de pertes ${taken ? "subies" : "infligées"} par rapport au rapport tel quel (héros, joiners et répartition ; 1 000 combats chacun).`,
    bestSame: "La configuration du rapport est déjà la meilleure testée.",
    bestCaveat: {
      attacker:
        "Indicatif : chaque héros est testé avec ses propres stats (étoiles, widget) et l'équipement de celui qu'il remplace. Un widget qui n'agit qu'en défense ajoute quand même sa létalité et sa santé au héros, mais son bonus spécial ne compte pas en attaque. Les effectifs gardent le total du rapport et son mélange de tiers / TG.",
      defender:
        "Indicatif : chaque héros est testé avec ses propres stats (étoiles, widget) et l'équipement de celui qu'il remplace. Un widget qui n'agit qu'en ralliement ajoute quand même sa létalité et sa santé au héros, mais son bonus spécial ne compte pas en défense. Les effectifs gardent le total du rapport et son mélange de tiers / TG.",
    },
    bestCaveatNoStats:
      "Indicatif : ce rapport ne permet pas d'échanger les stats des héros ; un remplaçant est testé avec celles du héros qu'il remplace et peut être sur- ou sous-estimé. Les effectifs gardent le total du rapport et son mélange de tiers / TG.",
    optionsTitle: "Options de la recherche",
    optionsShow: "Options",
    optionsHide: "Masquer les options",
    rerun: "Relancer avec ces options",
    restart: "Relancer",
    catalogNeeded: "La liste des héros du simulateur n'a pas pu être lue.",
    duelTitle: "Comparer deux héros",
    duelIntro: "Met deux héros à la même place de leader dans ce rapport, avec le même équipement et les mêmes troupes, pour voir lequel fait mieux.",
    duelFirst: "Premier héros",
    duelSecond: "Second héros",
    duelHero: (label, gen) => `${label} · gén. ${gen}`,
    duelJoiners: "Joiners",
    duelJoinersReport: "Ceux du rapport",
    duelJoinersBest: "Les meilleurs pour chacun",
    duelLevels: "Niveaux des héros",
    duelLevelsSame: "Identiques",
    duelLevelsMine: "Mes héros",
    duelStart: "Comparer",
    duelWait: "Une recherche est déjà en cours. Attends sa fin ou arrête-la.",
    duelCost: (n, min) => `Environ ${n} simulations, environ ${min} min. Chacune compte dans ton quota quotidien.`,
    duelStopped: "Comparaison arrêtée.",
    duelPhase: { stats: "Stats des héros", joiners: "Meilleurs joiners", balance: "Réglage de combats serrés", fights: "Combats (1 000 chacun)" },
    duelAll: (name) => `${name} fait mieux à toutes les parts testées.`,
    duelAllTie: "Pas de différence nette entre ces deux héros.",
    duelDepends: (type) => `Ça dépend de la part ${ofType(type)} :`,
    duelTie: "Équivalents",
    duelBetter: (name) => `${name} fait mieux`,
    duelRows: (type) => `Selon la part ${ofType(type)}`,
    duelRowsHint: (player) =>
      `Chances de victoire du ${player.toLowerCase()}, puis pertes infligées en moyenne, sur 1 000 combats. À chaque ligne, l'effectif ennemi est réglé pour que le combat soit serré avec le premier héros : compare les deux héros sur une même ligne, pas les lignes entre elles.`,
    duelNotClose: "Aucun effectif ennemi testé ne donne un combat serré ici.",
    duelReport: "Avec les armées du rapport",
    duelWith: (name) => `Avec ${name}`,
    duelDouble: (name, skills) => `${name} en leader : ${skills} est aussi apportée par un joiner et ne se cumule pas dans le simulateur, donc une place de joiner est perdue.`,
    duelCaveat:
      "Résultats du simulateur, pas une garantie en jeu. En dessous d'environ 4 points de victoire, un écart peut venir du hasard et s'affiche comme équivalent. Les compétences de leader sont au maximum pour les deux héros. Les autres types de troupes gardent entre eux les proportions du rapport.",
    duelCaveatNoStats:
      "Résultats du simulateur, pas une garantie en jeu. Ce rapport ne permet pas d'échanger les stats des héros : les deux sont testés avec les stats du rapport, donc seules leurs compétences sont comparées.",
  },
}
