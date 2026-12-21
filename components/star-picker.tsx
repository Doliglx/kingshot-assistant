"use client"

// Étoiles d'un héros comme dans le jeu : 5 étoiles de 6 branches, à toucher (0 à 30).

import type { KeyboardEvent, MouseEvent } from "react"
import { Minus, Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { MAX_STAR, PETALS, STARS, petalAt, tapStar } from "@/lib/hero-roster"

const PETAL = "M0 1.4C3.7 4 3.4 8.4 0 11.4C-3.4 8.4 -3.7 4 0 1.4Z"
const btnCls =
  "flex h-11 w-9 shrink-0 items-center justify-center rounded-lg border border-border/50 text-muted-foreground transition active:scale-95 disabled:opacity-30"

export function StarPicker({
  value,
  onChange,
  label,
  lessLabel,
  moreLabel,
  valueText,
}: {
  value: number
  onChange: (v: number) => void
  label: string
  lessLabel: string
  moreLabel: string
  valueText: string
}) {
  const set = (v: number) => onChange(Math.min(MAX_STAR, Math.max(0, v)))

  const onTap = (e: MouseEvent<SVGSVGElement>, i: number) => {
    const r = e.currentTarget.getBoundingClientRect()
    const petal = petalAt(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, r.width / 2)
    set(tapStar(value, i, petal))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = {
      ArrowRight: value + 1,
      ArrowUp: value + 1,
      ArrowLeft: value - 1,
      ArrowDown: value - 1,
      PageUp: value + PETALS,
      PageDown: value - PETALS,
      Home: 0,
      End: MAX_STAR,
    }[e.key]
    if (next === undefined) return
    e.preventDefault()
    set(next)
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label={lessLabel} disabled={value <= 0} onClick={() => set(value - 1)} className={btnCls}>
          <Minus className="size-4" />
        </button>
        <div
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={MAX_STAR}
          aria-valuenow={value}
          aria-valuetext={valueText}
          onKeyDown={onKeyDown}
          className="flex min-w-0 flex-1 justify-center gap-0.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {Array.from({ length: STARS }, (_, i) => (
            <svg
              key={i}
              viewBox="-12 -12 24 24"
              onClick={(e) => onTap(e, i)}
              className="aspect-square min-w-0 max-w-14 flex-1 cursor-pointer touch-manipulation"
            >
              <rect x={-12} y={-12} width={24} height={24} fill="transparent" />
              {Array.from({ length: PETALS }, (_, k) => {
                const on = value > i * PETALS + k
                return (
                  <path
                    key={k}
                    d={PETAL}
                    transform={`rotate(${k * 60})`}
                    data-on={on}
                    strokeWidth={0.7}
                    className={cn(on ? "fill-amber-300 stroke-amber-600" : "fill-muted stroke-border")}
                  />
                )
              })}
            </svg>
          ))}
        </div>
        <button type="button" aria-label={moreLabel} disabled={value >= MAX_STAR} onClick={() => set(value + 1)} className={btnCls}>
          <Plus className="size-4" />
        </button>
      </div>
      <p className="text-center text-xs tabular-nums text-muted-foreground">{valueText}</p>
    </div>
  )
}
