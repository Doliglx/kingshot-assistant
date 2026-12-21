"use client"

// Icône d'une troupe (type + tier), avec un repli discret si l'image manque.

import { useState } from "react"
import { cn } from "@/lib/utils"
import { troopImage } from "@/lib/troops"
import type { TroopType } from "@/lib/battle-logic"

export function TroopIcon({ type, tier, size = 32, className }: { type: TroopType; tier: number; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <span aria-hidden style={{ width: size, height: size }} className={cn("shrink-0 rounded-md bg-muted", className)} />
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={troopImage(type, tier)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={cn("shrink-0 object-contain", className)}
    />
  )
}
