// Demande d'ouvrir une section des Réglages depuis un module (ex. le simulateur → « Mes héros »).

export type SettingsSection = "heroes"

export const OPEN_SETTINGS_EVENT = "ks-assist-open-settings"
let pending: SettingsSection | null = null

export function openSettingsSection(section: SettingsSection): void {
  pending = section
  window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT))
}

/** La section demandée, une seule fois. */
export function takeSettingsSection(): SettingsSection | null {
  const s = pending
  pending = null
  return s
}
