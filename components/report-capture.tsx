"use client"

// Lecture de captures d'un rapport de combat : choix des images, avancement, puis le combat lu.

import { useEffect, useRef, useState, type ChangeEvent } from "react"
import { ImagePlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { fightFromCaptures, type CaptureInfo } from "@/lib/report-fight"
import { readCapture, type CaptureReading } from "@/lib/report-ocr"
import type { ManualFight } from "@/lib/battle-manual"
import type { BattleReportText } from "@/lib/locales/battle-report"

export interface Captured {
  fight: ManualFight
  info: CaptureInfo
}

const MAX_IMAGES = 6

export function CaptureButton({ disabled, onRead, R }: { disabled: boolean; onRead: (c: Captured) => void; R: BattleReportText }) {
  const inputRef = useRef<HTMLInputElement>(null)
  /** Faux une fois le module quitté : la lecture en cours s'arrête à l'image suivante. */
  const aliveRef = useRef(true)
  const [progress, setProgress] = useState<{ image: number; of: number; share: number } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [tooMany, setTooMany] = useState(false)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const all = [...(e.target.files ?? [])]
    // Sans cela, rechoisir la même image ne déclenche rien.
    e.target.value = ""
    if (all.length === 0) return
    const files = all.slice(0, MAX_IMAGES)
    setTooMany(all.length > MAX_IMAGES)
    setMessage(null)
    setProgress({ image: 1, of: files.length, share: 0 })
    let engine: Awaited<ReturnType<typeof import("@/lib/tesseract-engine").createEngine>> | null = null
    try {
      engine = await (await import("@/lib/tesseract-engine")).createEngine()
      const readings: CaptureReading[] = []
      for (const [i, file] of files.entries()) {
        if (!aliveRef.current) return
        const at = (share: number) => aliveRef.current && setProgress({ image: i + 1, of: files.length, share: (i + share) / files.length })
        at(0)
        readings.push(await readCapture(file, engine, at))
      }
      if (!aliveRef.current) return
      const found = fightFromCaptures(readings)
      if (found) onRead(found)
      else setMessage(R.readNoTable)
    } catch {
      if (aliveRef.current) setMessage(R.readFailed)
    } finally {
      void engine?.terminate()
      if (aliveRef.current) setProgress(null)
    }
  }

  return (
    <div className="space-y-2" data-capture="read">
      <input ref={inputRef} id="battle-captures" type="file" accept="image/*" multiple className="hidden" onChange={(e) => void read(e)} />
      <Button type="button" variant="outline" disabled={disabled || progress !== null} onClick={() => inputRef.current?.click()} className="h-auto min-h-11 w-full gap-2 whitespace-normal">
        <ImagePlus className="h-5 w-5 shrink-0" />
        {progress ? R.reading(progress.image, progress.of) : R.readOpen}
      </Button>
      {progress ? (
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${Math.round(progress.share * 100)}%` }} />
        </div>
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">{R.readHint}</p>
      )}
      {tooMany && <p className="text-xs text-muted-foreground">{R.readTooMany(MAX_IMAGES)}</p>}
      {message && (
        <p className="text-sm text-destructive" role="alert">
          {message}
        </p>
      )}
    </div>
  )
}
