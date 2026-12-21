"use client"

// Icône d'une compétence de héros (pack d'images jeablist), avec son nom en info-bulle.

import { useState } from "react"
import { cn } from "@/lib/utils"
import { heroByName, skillImage, type HeroSkill } from "@/lib/heroes"

export function SkillIcon({ skill, size = 24, className }: { skill: HeroSkill; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={skillImage(skill.id)}
      alt={skill.name}
      title={skill.name}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={cn("shrink-0 rounded-md", className)}
    />
  )
}

/** Les compétences d'un héros : toutes (leader) ou seulement celle de joiner. */
export function HeroSkills({
  name,
  joinerOnly = false,
  size = 18,
  className,
}: {
  name: string
  joinerOnly?: boolean
  size?: number
  className?: string
}) {
  const skills = heroByName(name)?.skills.filter((s) => !joinerOnly || s.joiner) ?? []
  if (skills.length === 0) return null
  return (
    <div className={cn("flex justify-center gap-0.5", className)}>
      {skills.map((s) => (
        <SkillIcon key={s.id} skill={s} size={size} />
      ))}
    </div>
  )
}
