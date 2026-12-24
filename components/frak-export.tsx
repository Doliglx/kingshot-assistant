"use client"

// Le combat en JSON pour le simulateur de Frak : enregistrer, copier, voir, et ouvrir le site.

import { useEffect, useState } from "react"
import { Capacitor } from "@capacitor/core"
import { Download, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { copyText } from "@/lib/clipboard"
import { buildFrakJson, fileBase, notSeenAtFrak, type FrakSide } from "@/lib/frak-json"
import { FRAK_SITE } from "@/lib/frak-links"
import { saveJsonFile } from "@/lib/save-file"
import type { BattleReportText } from "@/lib/locales/battle-report"

export function FrakExport({
  sides,
  onIncomplete,
  roles,
  R,
}: {
  /** Joueur 1 et joueur 2, ou null si le combat n'est pas complet. */
  sides: readonly [FrakSide, FrakSide] | null
  /** Fichier demandé alors que le combat n'est pas complet : l'appelant montre ce qui manque. */
  onIncomplete?: () => void
  /** Le rôle du joueur 1 puis du joueur 2 : « Attaquant », « Défenseur ». */
  roles: readonly [string, string]
  R: BattleReportText
}) {
  const [swap, setSwap] = useState(false)
  const [name, setName] = useState("")
  /** L'heure du nom par défaut : fixée à l'ouverture, pour que le nom montré soit celui du fichier. */
  const [stamp, setStamp] = useState<Date | null>(null)
  const [shown, setShown] = useState(false)
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null)
  const native = stamp !== null && Capacitor.isNativePlatform()

  useEffect(() => setStamp(new Date()), [])
  if (!stamp) return null
  const base = fileBase(name, stamp)

  const text = sides && buildFrakJson(sides, { name: base, now: stamp, swap })
  const act = async (job: (text: string) => Promise<string | null>) => {
    setMessage(null)
    if (!text) return onIncomplete?.()
    try {
      const done = await job(text)
      if (done) setMessage({ bad: false, text: done })
    } catch {
      setMessage({ bad: true, text: R.frakFailed })
    }
  }
  const missing = sides ? notSeenAtFrak(sides) : []

  return (
    <div className="space-y-3" data-frak="export">
      <p className="text-sm leading-relaxed text-muted-foreground">{R.frakIntro}</p>
      <div className="space-y-1">
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input id="frak-swap" type="checkbox" checked={swap} onChange={(e) => setSwap(e.target.checked)} className="size-5 shrink-0 accent-primary" />
          {R.frakSwap}
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground">{swap ? R.frakSwapHint(roles[1], roles[0]) : R.frakSwapHint(roles[0], roles[1])}</p>
      </div>
      <label className="block space-y-1">
        <span className="text-xs text-muted-foreground">{R.frakName}</span>
        <Input id="frak-name" value={name} placeholder={fileBase("", stamp)} autoComplete="off" onChange={(e) => setName(e.target.value.slice(0, 60))} className="h-11" />
        <span className="block break-all text-xs text-muted-foreground">{base}.json</span>
      </label>
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <Button type="button" onClick={() => void act(async (text) => ((await saveJsonFile(`${base}.json`, text)) === "saved" ? R.frakSaved : null))} className="h-auto min-h-11 gap-2 whitespace-normal">
          <Download className="h-4 w-4 shrink-0" />
          {R.frakSave}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            void act(async (text) => {
              if (!(await copyText(text))) throw new Error("copy")
              return R.frakCopied
            })
          }
          className="h-auto min-h-11"
        >
          {R.frakCopy}
        </Button>
      </div>
      {message && <p className={message.bad ? "text-sm text-destructive" : "text-sm text-primary"}>{message.text}</p>}
      <Button asChild variant="outline" className="h-auto min-h-11 w-full gap-2 whitespace-normal">
        <a href={FRAK_SITE} target={native ? undefined : "_blank"} rel="noopener noreferrer" data-frak="try">
          {R.frakTry}
          <ExternalLink className="h-4 w-4 shrink-0" />
        </a>
      </Button>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {R.frakTryHint} {R.frakRound}
      </p>
      {missing.length > 0 && <p className="text-xs leading-relaxed text-amber-400">{R.frakUnknown(missing.join(", "))}</p>}
      <Button
        type="button"
        variant="ghost"
        aria-expanded={shown && text !== null}
        onClick={() => {
          setMessage(null)
          if (!text) onIncomplete?.()
          setShown((v) => !v && text !== null)
        }}
        className="h-10 w-full"
      >
        {shown && text ? R.frakHide : R.frakShow}
      </Button>
      {shown && text && <pre className="max-h-72 overflow-auto rounded-lg border border-border/50 bg-background p-2 text-[11px] leading-snug">{text}</pre>}
    </div>
  )
}
