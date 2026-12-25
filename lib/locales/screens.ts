// Textes des écrans ajoutés : accueil, calendrier, réglages et barre d'onglets.
// Anglais et français, au même format (une erreur de clé est une erreur de compilation).

import type { Lang } from "@/lib/messages"
import type { ApiErrorKind } from "@/lib/jeablist/api"
import type { OffsetUnit } from "@/lib/reminder-logic"

export interface ScreenText {
  nav: { home: string; calendar: string; modules: string; tracker: string; settings: string }
  common: {
    loading: string
    retry: string
    save: string
    cancel: string
    remove: string
    unknown: string
    ongoing: string
    finished: string
    today: string
    updatedAgo: (rel: string) => string
    startsIn: (rel: string) => string
    eventCount: (n: number) => string
  }
  home: {
    kingdomLine: (kid: number) => string
    noKingdomLine: string
    welcome: string
    modulesTitle: string
    refresh: string
    upToDate: string
    setupTitle: string
    setupText: string
    setupButton: string
    needToken: string
    healthTitle: string
    gradeScore: (score: string) => string
    tracked: (n: string) => string
    rankOf: (rank: string, of: string) => string
    rankingsTitle: string
    transferTitle: string
    transferPredicted: string
    transferAnnounced: string
    transferUnknown: string
    transferUnknownHint: string
    transferGroup: (label: string) => string
    mysticTitle: string
    mysticPremium: string
    mysticEmpty: string
    untracked: string
    alliancesTitle: string
    eventsTitle: string
    eventsEmpty: string
    seeCalendar: string
    errors: Record<ApiErrorKind, string>
  }
  calendar: {
    title: string
    subtitle: string
    noKingdom: string
    thisWeek: string
    nextWeeks: string
    weekOf: (from: string) => string
    emptyWeek: string
    unnamed: string
    weekdays: string[]
    reminderFor: (name: string) => string
    reminderTitle: string
    whenLabel: string
    presets: { start: string; m5: string; m15: string; h1: string; h3: string; d1: string; d3: string; custom: string }
    customValue: string
    unit: Record<OffsetUnit, string>
    invalidDelay: string
    pastTime: string
    noReminder: string
    beforeValue: (value: string) => string
    unitLabel: string
    noteLabel: string
    notePlaceholder: string
    addReminder: string
    scheduled: string
    nativeOnly: string
    denied: string
    channelName: string
    channelDescription: string
    notifStartNow: string
    notifStartsIn: (rel: string) => string
    updatedAgo: (rel: string) => string
  }
  settings: {
    kingdomTitle: string
    kingdomLabel: string
    kingdomHelp: string
    kingdomSaved: string
    kingdomInvalid: string
    tokenTitle: string
    tokenLabel: string
    tokenHelp: string
    tokenSave: string
    tokenSaved: string
    tokenClear: string
    tokenCleared: string
    tokenCheck: string
    tokenValid: string
    tokenShow: string
    tokenHide: string
    tokenStored: string
    tokenNone: string
    tokenFailed: string
    quota: (remaining: string, limit: string) => string
    tier: (tier: string) => string
    animationTitle: string
    animationLabel: string
    animationAll: string
    animationNone: string
    animationHelp: string
    notificationsTitle: string
    notificationsGranted: string
    notificationsDenied: string
    notificationsAsk: string
    notificationsWeb: string
    appVersion: (v: string) => string
  }
}

const EN: ScreenText = {
  nav: { home: "Home", calendar: "Calendar", modules: "Modules", tracker: "Tracker", settings: "Settings" },
  common: {
    loading: "Loading…",
    retry: "Retry",
    save: "Save",
    cancel: "Cancel",
    remove: "Remove",
    unknown: "Unknown",
    ongoing: "Ongoing",
    finished: "Finished",
    today: "Today",
    updatedAgo: (rel) => `Updated ${rel}`,
    startsIn: (rel) => `Starts ${rel}`,
    eventCount: (n) => (n === 1 ? "1 event" : `${n} events`),
  },
  home: {
    kingdomLine: (kid) => `Kingdom ${kid}`,
    noKingdomLine: "No kingdom set",
    welcome: "Welcome",
    modulesTitle: "Tools",
    refresh: "Refresh",
    upToDate: "Up to date",
    setupTitle: "Set up your kingdom",
    setupText: "Enter your kingdom number and your jeablist token in Settings to see the data.",
    setupButton: "Open Settings",
    needToken: "Add your jeablist token in Settings to show the kingdom data.",
    healthTitle: "Kingdom health",
    gradeScore: (score) => `Score ${score} / 100`,
    tracked: (n) => `${n} players tracked`,
    rankOf: (rank, of) => `Rank ${rank} / ${of}`,
    rankingsTitle: "Rankings",
    transferTitle: "Next transfer",
    transferPredicted: "Estimated date",
    transferAnnounced: "Announced by the game",
    transferUnknown: "Unknown",
    transferUnknownHint: "No new date was found.",
    transferGroup: (label) => `Group ${label}`,
    mysticTitle: "Mystic Trial top 10",
    mysticPremium: "Premium accounts only.",
    mysticEmpty: "No ranking yet.",
    untracked: "Untracked player",
    alliancesTitle: "Strongest alliances",
    eventsTitle: "Upcoming events",
    eventsEmpty: "No upcoming event.",
    seeCalendar: "See the calendar",
    errors: {
      network: "No connection: showing saved data.",
      invalid_token: "Token refused. Check it in Settings.",
      premium_required: "This data needs a Premium account.",
      subscription: "Subscription lapsed.",
      not_found: "Kingdom not found.",
      rate_limited: "Too many requests. Try again later.",
      busy: "Service busy. Try again later.",
      http: "Service error.",
    },
  },
  calendar: {
    title: "Calendar",
    subtitle: "Kingdom events, in your local time",
    noKingdom: "Set your kingdom number in Settings to see its calendar.",
    thisWeek: "This week",
    nextWeeks: "Following weeks",
    weekOf: (from) => `Week of ${from}`,
    emptyWeek: "No event this week.",
    unnamed: "Unnamed activity",
    weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    reminderFor: (name) => `Reminder for ${name}`,
    reminderTitle: "Reminder",
    whenLabel: "When?",
    presets: {
      start: "At the start",
      m5: "5 min before",
      m15: "15 min before",
      h1: "1 hour before",
      h3: "3 hours before",
      d1: "1 day before",
      d3: "3 days before",
      custom: "Custom",
    },
    customValue: "Value",
    unit: { min: "minutes", h: "hours", d: "days" },
    invalidDelay: "Enter a whole number, up to 30 days.",
    pastTime: "That time has already passed.",
    noReminder: "No reminder for this event.",
    beforeValue: (value) => `${value} before`,
    unitLabel: "Unit",
    noteLabel: "Note (optional)",
    notePlaceholder: "e.g. prepare the troops",
    addReminder: "Add reminder",
    scheduled: "Scheduled reminders",
    nativeOnly: "Reminders are sent by the Android app.",
    denied: "Allow notifications to receive reminders.",
    channelName: "Kingdom events",
    channelDescription: "Event start reminders",
    notifStartNow: "Starting now",
    notifStartsIn: (rel) => `Starts ${rel}`,
    updatedAgo: (rel) => `Updated ${rel}`,
  },
  settings: {
    kingdomTitle: "Kingdom",
    kingdomLabel: "Kingdom number",
    kingdomHelp: "The number shown in the game, for example 1167.",
    kingdomSaved: "Kingdom saved.",
    kingdomInvalid: "Enter a number from 1 to 99999.",
    tokenTitle: "jeablist account",
    tokenLabel: "API token",
    tokenHelp:
      "Your personal token. It stays on this device, is not included in backups and is never displayed.",
    tokenSave: "Save token",
    tokenSaved: "Token saved.",
    tokenClear: "Clear",
    tokenCleared: "Token cleared.",
    tokenCheck: "Check",
    tokenValid: "Token valid.",
    tokenShow: "Show",
    tokenHide: "Hide",
    tokenStored: "A token is saved on this device.",
    tokenNone: "No token saved yet.",
    tokenFailed: "The token could not be saved on this device.",
    quota: (remaining, limit) => `Requests left today: ${remaining} / ${limit}`,
    tier: (tier) => `Plan: ${tier}`,
    animationTitle: "Animation",
    animationLabel: "Animated modules",
    animationAll: "All",
    animationNone: "None",
    animationHelp:
      "Tap the modules whose tile should have the animated glow. The BETA TEST and NEW badges keep their animation.",
    notificationsTitle: "Notifications",
    notificationsGranted: "Allowed",
    notificationsDenied: "Denied",
    notificationsAsk: "Allow notifications",
    notificationsWeb: "Available in the Android app.",
    appVersion: (v) => `KingShot Assistant ${v}`,
  },
}

const FR: ScreenText = {
  nav: { home: "Accueil", calendar: "Calendrier", modules: "Modules", tracker: "Localiser", settings: "Réglages" },
  common: {
    loading: "Chargement…",
    retry: "Réessayer",
    save: "Enregistrer",
    cancel: "Annuler",
    remove: "Supprimer",
    unknown: "Non connu",
    ongoing: "En cours",
    finished: "Terminé",
    today: "Aujourd'hui",
    updatedAgo: (rel) => `Mis à jour ${rel}`,
    startsIn: (rel) => `Commence ${rel}`,
    eventCount: (n) => (n === 1 ? "1 événement" : `${n} événements`),
  },
  home: {
    kingdomLine: (kid) => `Royaume ${kid}`,
    noKingdomLine: "Royaume non défini",
    welcome: "Bienvenue",
    modulesTitle: "Outils",
    refresh: "Actualiser",
    upToDate: "À jour",
    setupTitle: "Configure ton royaume",
    setupText:
      "Indique ton numéro de royaume et ton jeton jeablist dans les réglages pour voir les données.",
    setupButton: "Ouvrir les réglages",
    needToken: "Ajoute ton jeton jeablist dans les réglages pour afficher les données du royaume.",
    healthTitle: "Santé du royaume",
    gradeScore: (score) => `Score ${score} / 100`,
    tracked: (n) => `${n} joueurs suivis`,
    rankOf: (rank, of) => `Rang ${rank} / ${of}`,
    rankingsTitle: "Classements",
    transferTitle: "Prochain transfert",
    transferPredicted: "Date estimée",
    transferAnnounced: "Annoncé par le jeu",
    transferUnknown: "Non connu",
    transferUnknownHint: "Aucune nouvelle date n'a été trouvée.",
    transferGroup: (label) => `Groupe ${label}`,
    mysticTitle: "Top 10 Mystic Trial",
    mysticPremium: "Réservé aux comptes Premium.",
    mysticEmpty: "Pas encore de classement.",
    untracked: "Joueur non suivi",
    alliancesTitle: "Alliances les plus fortes",
    eventsTitle: "Prochains événements",
    eventsEmpty: "Aucun événement à venir.",
    seeCalendar: "Voir le calendrier",
    errors: {
      network: "Pas de connexion : données enregistrées affichées.",
      invalid_token: "Jeton refusé. Vérifie-le dans les réglages.",
      premium_required: "Cette donnée demande un compte Premium.",
      subscription: "Abonnement expiré.",
      not_found: "Royaume introuvable.",
      rate_limited: "Trop de requêtes. Réessaie plus tard.",
      busy: "Service occupé. Réessaie plus tard.",
      http: "Erreur du service.",
    },
  },
  calendar: {
    title: "Calendrier",
    subtitle: "Événements du royaume, à l'heure locale",
    noKingdom: "Indique ton numéro de royaume dans les réglages pour voir son calendrier.",
    thisWeek: "Cette semaine",
    nextWeeks: "Semaines suivantes",
    weekOf: (from) => `Semaine du ${from}`,
    emptyWeek: "Aucun événement cette semaine.",
    unnamed: "Activité sans nom",
    weekdays: ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"],
    reminderFor: (name) => `Rappel pour ${name}`,
    reminderTitle: "Rappel",
    whenLabel: "Quand ?",
    presets: {
      start: "Au début",
      m5: "5 min avant",
      m15: "15 min avant",
      h1: "1 h avant",
      h3: "3 h avant",
      d1: "1 jour avant",
      d3: "3 jours avant",
      custom: "Personnalisé",
    },
    customValue: "Valeur",
    unit: { min: "minutes", h: "heures", d: "jours" },
    invalidDelay: "Entre un nombre entier, jusqu'à 30 jours.",
    pastTime: "Ce moment est déjà passé.",
    noReminder: "Aucun rappel pour cet événement.",
    beforeValue: (value) => `${value} avant`,
    unitLabel: "Unité",
    noteLabel: "Note (facultative)",
    notePlaceholder: "Ex. préparer les troupes",
    addReminder: "Ajouter le rappel",
    scheduled: "Rappels prévus",
    nativeOnly: "Les rappels sont envoyés par l'application Android.",
    denied: "Autorise les notifications pour recevoir les rappels.",
    channelName: "Événements du royaume",
    channelDescription: "Rappels de début d'événement",
    notifStartNow: "Commence maintenant",
    notifStartsIn: (rel) => `Commence ${rel}`,
    updatedAgo: (rel) => `Mis à jour ${rel}`,
  },
  settings: {
    kingdomTitle: "Royaume",
    kingdomLabel: "Numéro de royaume",
    kingdomHelp: "Le numéro affiché dans le jeu, par exemple 1167.",
    kingdomSaved: "Royaume enregistré.",
    kingdomInvalid: "Entre un nombre de 1 à 99999.",
    tokenTitle: "Compte jeablist",
    tokenLabel: "Jeton API",
    tokenHelp:
      "Ton jeton personnel. Il reste sur cet appareil, n'est pas inclus dans les sauvegardes et n'est jamais affiché.",
    tokenSave: "Enregistrer le jeton",
    tokenSaved: "Jeton enregistré.",
    tokenClear: "Effacer",
    tokenCleared: "Jeton effacé.",
    tokenCheck: "Vérifier",
    tokenValid: "Jeton valide.",
    tokenShow: "Afficher",
    tokenHide: "Masquer",
    tokenStored: "Un jeton est enregistré sur cet appareil.",
    tokenNone: "Aucun jeton enregistré pour l'instant.",
    tokenFailed: "Le jeton n'a pas pu être enregistré sur cet appareil.",
    quota: (remaining, limit) => `Requêtes restantes aujourd'hui : ${remaining} / ${limit}`,
    tier: (tier) => `Plan : ${tier}`,
    animationTitle: "Animation",
    animationLabel: "Modules animés",
    animationAll: "Tous",
    animationNone: "Aucun",
    animationHelp:
      "Touche les modules dont la tuile doit avoir le halo animé. Les badges BETA TEST et NEW gardent leur animation.",
    notificationsTitle: "Notifications",
    notificationsGranted: "Autorisées",
    notificationsDenied: "Refusées",
    notificationsAsk: "Autoriser les notifications",
    notificationsWeb: "Disponible dans l'application Android.",
    appVersion: (v) => `KingShot Assistant ${v}`,
  },
}

export const SCREEN_TEXT: Record<Lang, ScreenText> = { en: EN, fr: FR }

/** Relative time ("in 2 hours", "il y a 5 minutes") in the language of the app. */
export function relativeTime(ms: number, nowMs: number, locale: string): string {
  const diff = Math.round((ms - nowMs) / 1000)
  const abs = Math.abs(diff)
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
  if (abs < 60) return rtf.format(0, "second") // « maintenant » / « now »
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute")
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour")
  return rtf.format(Math.round(diff / 86400), "day")
}
