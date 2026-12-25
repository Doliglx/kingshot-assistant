"use client"

// Réglages : royaume, jeton jeablist, mes héros, modules animés, notifications, langue, thème, couleur, sauvegarde.

import { useEffect, useState } from "react"
import { Bell, Check, Crown, Download, Eye, EyeOff, Globe, HardDriveDownload, KeyRound, Moon, Palette, RotateCcw, Smartphone, Sun, SunMoon, Upload, Users } from "lucide-react"
import { cn } from "@/lib/utils"
import { LANGS, LANG_NAMES, isLang } from "@/lib/messages"
import { ACCENT_PRESETS, useSettings } from "@/components/app-settings"
import { BackupDialog } from "@/components/backup-dialog"
import { HeroRosterPanel } from "@/components/hero-roster-panel"
import { StylePicker } from "@/components/style-picker"
import { Panel, ScreenHeader } from "@/components/screens/parts"
import { SCREEN_TEXT } from "@/lib/locales/screens"
import { APP_VERSION } from "@/lib/app-version"
import { ApiError, apiGet, readQuota, type Quota } from "@/lib/jeablist/api"
import { useToken } from "@/lib/jeablist/hooks"
import { saveToken } from "@/lib/jeablist/token"
import { MODULE_IDS } from "@/lib/module-order"
import { THEME_MODES, accentCss, hasOwnHue, styleOf } from "@/lib/theme"
import { canNotify, ensureNotificationPermission, notificationsGranted } from "@/lib/reminder-native"

type Msg = { ok: boolean; text: string } | null

function Feedback({ msg }: { msg: Msg }) {
  if (!msg) return null
  return (
    <p role="status" className={cn("text-sm", msg.ok ? "text-primary" : "text-destructive")}>
      {msg.text}
    </p>
  )
}

const fieldCls =
  "h-11 min-w-0 w-full rounded-lg border border-border/50 bg-input px-3 text-base text-foreground placeholder:text-muted-foreground/70"
const buttonCls =
  "flex h-11 items-center justify-center gap-2 rounded-lg border border-border/50 px-3 text-sm transition hover:border-primary/40 active:scale-95 disabled:opacity-40"
const THEME_ICONS = { light: Sun, dark: Moon, system: Smartphone }
const labelCls = "text-xs font-semibold uppercase tracking-wider text-muted-foreground"

export function SettingsScreen() {
  const { t, lang, hue, defaultHue, theme, shownStyle, kingdom, favorites, setLang, setHue, setTheme, setKingdom, setFavorites, toggleFavorite } = useSettings()
  const X = SCREEN_TEXT[lang]
  const S = X.settings
  const C = X.common
  const native = canNotify()
  const token = useToken()

  const [kDraft, setKDraft] = useState(kingdom !== null ? String(kingdom) : "")
  const [kMsg, setKMsg] = useState<Msg>(null)

  const [tDraft, setTDraft] = useState("")
  const [showToken, setShowToken] = useState(false)
  const [tMsg, setTMsg] = useState<Msg>(null)
  const [checking, setChecking] = useState(false)
  const [quota, setQuota] = useState<Quota | null>(null)

  const [granted, setGranted] = useState<boolean | null>(null)
  const [backup, setBackup] = useState<"export" | "import" | null>(null)

  useEffect(() => {
    setQuota(readQuota())
  }, [token])

  useEffect(() => {
    if (native) void notificationsGranted().then(setGranted)
  }, [native])

  const saveKingdom = () => {
    const raw = kDraft.trim()
    if (raw === "") {
      setKingdom(null)
      setKMsg({ ok: true, text: S.kingdomSaved })
      return
    }
    const n = Number(raw)
    if (!/^\d+$/.test(raw) || !Number.isInteger(n) || n < 1 || n > 99999) {
      setKMsg({ ok: false, text: S.kingdomInvalid })
      return
    }
    setKingdom(n)
    setKMsg({ ok: true, text: S.kingdomSaved })
  }

  const saveTokenDraft = () => {
    if (!tDraft.trim()) return
    const ok = saveToken(tDraft)
    setTMsg(ok ? { ok: true, text: S.tokenSaved } : { ok: false, text: S.tokenFailed })
    if (ok) {
      setTDraft("")
      setShowToken(false)
    }
  }

  const clearToken = () => {
    saveToken(null)
    setTMsg({ ok: true, text: S.tokenCleared })
  }

  const checkToken = async () => {
    if (!token) return
    setChecking(true)
    setTMsg(null)
    try {
      // Un appel à l'API (il compte dans le quota du jour).
      await apiGet("/transfers/groups", token)
      setTMsg({ ok: true, text: S.tokenValid })
    } catch (err) {
      const kind = err instanceof ApiError ? err.kind : "network"
      setTMsg({ ok: false, text: X.home.errors[kind] })
    } finally {
      setChecking(false)
      setQuota(readQuota())
    }
  }

  return (
    <div className="space-y-4">
      <ScreenHeader title={X.nav.settings} />

      <Panel title={S.kingdomTitle} icon={Users} note={S.kingdomHelp}>
        <label className="block space-y-2">
          <span className={labelCls}>{S.kingdomLabel}</span>
          <input
            inputMode="numeric"
            value={kDraft}
            onChange={(e) => setKDraft(e.target.value.replace(/\D/g, "").slice(0, 5))}
            className={fieldCls}
          />
        </label>
        <div className="flex items-center justify-between gap-3">
          <Feedback msg={kMsg} />
          <button type="button" onClick={saveKingdom} className={cn(buttonCls, "ml-auto px-5 font-semibold text-primary")}>
            {C.save}
          </button>
        </div>
      </Panel>

      <Panel title={S.tokenTitle} icon={KeyRound} note={S.tokenHelp}>
        <p className="text-sm text-muted-foreground">{token ? S.tokenStored : S.tokenNone}</p>
        <label className="block space-y-2">
          <span className={labelCls}>{S.tokenLabel}</span>
          <div className="flex gap-2">
            <input
              type={showToken ? "text" : "password"}
              value={tDraft}
              onChange={(e) => setTDraft(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className={fieldCls}
            />
            <button
              type="button"
              onClick={() => setShowToken((v) => !v)}
              aria-label={showToken ? S.tokenHide : S.tokenShow}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border/50 transition active:scale-95"
            >
              {showToken ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            </button>
          </div>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={saveTokenDraft} disabled={!tDraft.trim()} className={cn(buttonCls, "col-span-2 font-semibold text-primary")}>
            {S.tokenSave}
          </button>
          <button type="button" onClick={() => void checkToken()} disabled={!token || checking} className={buttonCls}>
            {S.tokenCheck}
          </button>
          <button type="button" onClick={clearToken} disabled={!token} className={buttonCls}>
            {S.tokenClear}
          </button>
        </div>
        <Feedback msg={tMsg} />
        {quota && quota.remaining !== null && quota.limit !== null && (
          <p className="text-xs text-muted-foreground">{S.quota(String(quota.remaining), String(quota.limit))}</p>
        )}
        {quota?.tier && <p className="text-xs text-muted-foreground">{S.tier(quota.tier)}</p>}
      </Panel>

      <HeroRosterPanel />

      <Panel title={S.animationTitle} icon={Crown} note={S.animationHelp}>
        <div className="flex items-center justify-between gap-3">
          <span className={labelCls}>{S.animationLabel}</span>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => setFavorites(MODULE_IDS)} disabled={favorites.length === MODULE_IDS.length} className={cn(buttonCls, "h-9")}>
              {S.animationAll}
            </button>
            <button type="button" onClick={() => setFavorites([])} disabled={favorites.length === 0} className={cn(buttonCls, "h-9")}>
              {S.animationNone}
            </button>
          </div>
        </div>
        <div role="group" aria-label={S.animationLabel} className="grid grid-cols-2 gap-2">
          {MODULE_IDS.map((id) => {
            const on = favorites.includes(id)
            return (
              <button
                key={id}
                type="button"
                data-glow={id}
                aria-pressed={on}
                onClick={() => toggleFavorite(id)}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm leading-tight transition active:scale-95",
                  on ? "border-primary/60 bg-primary/10 font-semibold" : "border-border/50 text-muted-foreground"
                )}
              >
                <span
                  className={cn("flex size-4 shrink-0 items-center justify-center rounded border", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/60")}
                  aria-hidden
                >
                  {on && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0">{t.home.modules[id].name}</span>
              </button>
            )
          })}
        </div>
      </Panel>

      <Panel title={S.notificationsTitle} icon={Bell}>
        {native ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm">{granted === null ? "" : granted ? S.notificationsGranted : S.notificationsDenied}</p>
            {granted === false && (
              <button
                type="button"
                onClick={() => void ensureNotificationPermission().then(setGranted)}
                className={cn(buttonCls, "font-semibold text-primary")}
              >
                {S.notificationsAsk}
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{S.notificationsWeb}</p>
        )}
      </Panel>

      <Panel title={t.settings.language} icon={Globe}>
        <select
          id="app-lang"
          value={lang}
          onChange={(e) => isLang(e.target.value) && setLang(e.target.value)}
          className={fieldCls}
        >
          {LANGS.map((l) => (
            <option key={l} value={l}>
              {LANG_NAMES[l]}
            </option>
          ))}
        </select>
      </Panel>

      <Panel title={t.settings.theme} icon={SunMoon} note={theme === "system" ? t.settings.themeHint : null}>
        <div role="group" aria-label={t.settings.theme} className="grid grid-cols-3 gap-2">
          {THEME_MODES.map((m) => {
            const Icon = THEME_ICONS[m]
            return (
              <button
                key={m}
                type="button"
                data-theme-mode={m}
                aria-pressed={theme === m}
                onClick={() => setTheme(m)}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg border px-1 py-2 text-sm transition active:scale-95",
                  theme === m ? "border-primary/60 bg-primary/10 font-semibold" : "border-border/50 text-muted-foreground"
                )}
              >
                <Icon className={cn("h-5 w-5", theme === m && "text-primary")} aria-hidden />
                {t.settings.themes[m]}
              </button>
            )
          })}
        </div>
        <StylePicker />
      </Panel>

      <Panel
        title={t.settings.accent}
        icon={Palette}
        note={hasOwnHue(shownStyle) ? t.settings.accentOwn(t.settings.styles[shownStyle]) : shownStyle === "teinte" ? t.settings.accentTint : null}
      >
        <div className="flex flex-wrap gap-3">
          {ACCENT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setHue(p.hue)}
              aria-label={p.id}
              aria-pressed={hue === p.hue}
              style={{ backgroundColor: accentCss(styleOf(shownStyle, p.hue).accent, p.hue) }}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-full transition active:scale-90",
                hue === p.hue ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : "opacity-80"
              )}
            >
              {hue === p.hue && <Check className="h-5 w-5 text-primary-foreground" aria-hidden />}
            </button>
          ))}
        </div>
        <label htmlFor="accent-hue" className="block pt-1 text-xs text-muted-foreground">
          {t.settings.custom}
        </label>
        <input
          id="accent-hue"
          type="range"
          min={0}
          max={360}
          step={1}
          value={hue}
          onChange={(e) => setHue(Number(e.target.value))}
          className="hue-slider"
        />
        <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">{t.settings.autoSaved}</p>
          <button
            type="button"
            onClick={() => setHue(defaultHue)}
            disabled={hue === defaultHue}
            className={cn(buttonCls, "w-full whitespace-nowrap sm:w-auto")}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            {t.settings.reset}
          </button>
        </div>
      </Panel>

      <Panel title={t.backup.title} icon={HardDriveDownload} note={t.backup.intro}>
        <div className="grid grid-cols-1 gap-2">
          <button type="button" onClick={() => setBackup("export")} className={buttonCls}>
            <Upload className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            <span>{t.backup.export}</span>
          </button>
          <button type="button" onClick={() => setBackup("import")} className={buttonCls}>
            <Download className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            <span>{t.backup.import}</span>
          </button>
        </div>
      </Panel>

      <p className="pb-4 text-center text-xs text-muted-foreground">{S.appVersion(APP_VERSION)}</p>

      {backup && <BackupDialog mode={backup} onClose={() => setBackup(null)} />}
    </div>
  )
}
