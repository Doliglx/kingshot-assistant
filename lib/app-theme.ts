// Le thème du téléphone, et les barres système d'Android accordées à celui de l'application.

import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core"
import { THEME_BACKGROUND, type Theme } from "./theme"

// Plugin natif Android (android/app/src/main/java/.../AppThemePlugin.java)
interface AppThemePlugin {
  /** Icônes des barres système et couleur derrière elles. Gardé pour le prochain lancement. */
  apply(options: { dark: boolean; background: string }): Promise<void>
  system(): Promise<{ dark: boolean }>
  addListener(event: "systemThemeChange", fn: (e: { dark: boolean }) => void): Promise<PluginListenerHandle>
}

const AppTheme = registerPlugin<AppThemePlugin>("AppTheme")
const native = () => Capacitor.getPlatform() === "android"
const QUERY = "(prefers-color-scheme: dark)"

/** Ce que la page sait du thème du téléphone, sans attendre. */
export const systemDarkNow = (): boolean => window.matchMedia(QUERY).matches

/** Suit le thème du téléphone : appelle `onChange` tout de suite, puis à chaque changement. */
export function watchSystemTheme(onChange: (dark: boolean) => void): () => void {
  let live = true
  const media = window.matchMedia(QUERY)
  const read = () => live && onChange(media.matches)
  read()
  if (!native()) {
    media.addEventListener("change", read)
    return () => {
      live = false
      media.removeEventListener("change", read)
    }
  }
  // Dans l'application, le réglage du téléphone est lu directement : la réponse de la page web dépend de la version du WebView.
  const tell = (e: { dark: boolean }) => live && onChange(e.dark)
  void AppTheme.system().then(tell).catch(() => undefined)
  const sub = AppTheme.addListener("systemThemeChange", tell)
  return () => {
    live = false
    void sub.then((s) => s.remove()).catch(() => undefined)
  }
}

/** Accorde ce qui entoure la page : barres système d'Android, ou barre du navigateur. */
export function applyThemeAround(theme: Theme): void {
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_BACKGROUND[theme])
  if (native()) void AppTheme.apply({ dark: theme === "dark", background: THEME_BACKGROUND[theme] }).catch(() => undefined)
}
