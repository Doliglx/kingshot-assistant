"use client"

// Écran des modules : la liste de tous les modules, dans l'ordre choisi. Le mode
// « modifier » les déplace. Le pied de page est inchangé.

import { useEffect, useState } from "react"
import { RotateCcw } from "lucide-react"
import { cn } from "@/lib/utils"
import { useSettings } from "@/components/app-settings"
import { ModuleGrid, type TileDef } from "@/components/module-grid"
import { onBack } from "@/lib/back-stack"
import { MODULE_IDS, isDefaultOrder, loadOrder, saveOrder } from "@/lib/module-order"
import { SCREEN_TEXT } from "@/lib/locales/screens"

export function ModulesScreen({
  tiles,
  reordering,
  onReordering,
  onOpen,
}: {
  tiles: TileDef[]
  reordering: boolean
  onReordering: (on: boolean) => void
  onOpen: (id: string, el: HTMLElement) => void
}) {
  const { t, ready, lang } = useSettings()
  const [order, setOrder] = useState<string[]>([...MODULE_IDS])

  useEffect(() => setOrder(loadOrder()), [])

  // Le bouton retour quitte d'abord le mode « modifier ».
  useEffect(() => (reordering ? onBack(() => onReordering(false)) : undefined), [reordering, onReordering])

  const resetOrder = () => {
    setOrder([...MODULE_IDS])
    saveOrder(MODULE_IDS)
  }

  return (
    <>
      {/* Barre du haut, toujours visible pendant le défilement : logo à gauche, modifier à droite. */}
      <nav className="sticky top-0 z-20 -mx-4 flex h-14 items-center justify-between bg-background/85 px-4 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <div
          role="img"
          aria-label="KingShot Assistant"
          className="neon-logo flex h-9 w-9 items-center justify-center rounded-xl border-2 text-[0.8rem] font-black leading-none"
        >
          KS
        </div>
        <button
          type="button"
          onClick={() => onReordering(!reordering)}
          className={cn(
            "flex h-11 items-center rounded-xl px-3 text-[17px] text-primary transition active:scale-95",
            reordering ? "font-bold" : "font-medium"
          )}
        >
          {reordering ? t.home.reorderDone : t.home.edit}
        </button>
      </nav>

      <header className="mt-2 px-1">
        <h1 className="neon-title text-[34px] font-extrabold leading-tight tracking-tight">{SCREEN_TEXT[lang].home.modulesTitle}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{ready ? t.home.tagline : " "}</p>
      </header>

      <div className="mt-6">
        {ready && (
          <ModuleGrid
            tiles={tiles}
            order={order}
            reordering={reordering}
            variant="list"
            onReordering={onReordering}
            onOrder={setOrder}
            onCommit={saveOrder}
            onOpen={onOpen}
          />
        )}
      </div>

      <footer className="mt-10 space-y-1 pb-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Kingshot Assistant</p>
        <p className="text-xs text-muted-foreground">
          Made with <span aria-label="love">❤️</span> by
        </p>
        <p className="neon-accent text-base font-black tracking-wide">Doliprane · Kingdom 1167</p>
      </footer>

      {reordering && (
        <div className="fade-enter fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <p className="min-w-0 flex-1 text-sm text-muted-foreground">{t.home.reorderHint}</p>
            <button
              type="button"
              onClick={resetOrder}
              disabled={isDefaultOrder(order)}
              aria-label={t.home.reorderReset}
              title={t.home.reorderReset}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border/50 text-muted-foreground transition active:scale-95 disabled:opacity-30"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
