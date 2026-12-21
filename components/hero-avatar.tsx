"use client"

// Portrait d'un héros (pack d'images jeablist), avec l'initiale si l'image manque.

import { useState } from "react"
import { cn } from "@/lib/utils"
import { heroImage } from "@/lib/heroes"
import { HeroSkills } from "@/components/skill-icon"

export function HeroAvatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  const src = heroImage(name)
  const box = { width: size, height: size }
  if (!src || failed) {
    return (
      <span
        style={box}
        aria-hidden
        className={cn("flex shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold text-muted-foreground", className)}
      >
        {name.slice(0, 1)}
      </span>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={box}
      className={cn("shrink-0 rounded-lg bg-muted object-cover", className)}
    />
  )
}

/** Une rangée de portraits avec le nom sous chacun. */
export function HeroStrip({
  names,
  size = 44,
  skills,
}: {
  names: string[]
  size?: number
  /** Icônes de compétences sous chaque héros : toutes (leader) ou celle de joiner. */
  skills?: "all" | "joiner"
}) {
  if (names.length === 0) return <span className="text-sm text-muted-foreground">—</span>
  return (
    <div className="flex flex-wrap gap-2">
      {names.map((n, i) => (
        <div key={`${n}-${i}`} className="flex flex-col items-center gap-1" style={{ width: Math.max(size + 12, skills === "all" ? 58 : 0) }}>
          <HeroAvatar name={n} size={size} />
          <span className="w-full truncate text-center text-[11px] leading-tight">{n}</span>
          {skills && <HeroSkills name={n} joinerOnly={skills === "joiner"} size={skills === "joiner" ? 20 : 16} />}
        </div>
      ))}
    </div>
  )
}
