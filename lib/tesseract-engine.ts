// Le moteur de lecture (Tesseract, en WebAssembly) tourne sur l'appareil, chargé depuis les fichiers
// de l'application (public/ocr) : rien n'est téléchargé et aucune image n'est envoyée.

import type { OcrEngine, OcrMode } from "./report-ocr"

interface TesseractWorker {
  setParameters(p: Record<string, string>): Promise<unknown>
  recognize(image: HTMLCanvasElement): Promise<{ data: { text: string; confidence: number } }>
  terminate(): Promise<unknown>
}

declare global {
  interface Window {
    Tesseract?: { createWorker(lang: string, oem: number, options: Record<string, unknown>): Promise<TesseractWorker> }
  }
}

/** Caractères attendus et forme du texte (7 = une ligne, 6 = un bloc, 10 = un caractère). */
const SETTINGS: Record<OcrMode, [whitelist: string, segmentation: string]> = {
  stat: ["0123456789+-.,% ", "7"],
  count: ["0123456789,. ", "7"],
  level: ["LvNiu.,0123456789 ", "7"],
  digit: ["0123456789", "10"],
  // Certains chiffres isolés (un 1 fin, un 4) ne sont trouvés que lus comme une ligne.
  digitline: ["0123456789", "7"],
  bonus: ["0123456789+-.,% ", "7"],
  label: ["", "6"],
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script")
    el.src = src
    el.onload = () => resolve()
    el.onerror = () => reject(new Error(`cannot load ${src}`))
    document.head.appendChild(el)
  })
}

export interface Engine extends OcrEngine {
  terminate(): Promise<void>
}

export async function createEngine(base = "/ocr"): Promise<Engine> {
  if (!window.Tesseract) await loadScript(`${base}/tesseract.min.js`)
  if (!window.Tesseract) throw new Error("ocr-unavailable")
  const worker = await window.Tesseract.createWorker("eng", 1, {
    workerPath: `${base}/worker.min.js`,
    corePath: `${base}/tesseract-core-simd-lstm.wasm.js`,
    langPath: base,
    workerBlobURL: false,
    cacheMethod: "none",
    // Le modèle est embarqué décompressé (scripts/copy-ocr-assets.mjs).
    gzip: false,
  })
  let current: OcrMode | null = null
  return {
    async recognize(canvas, mode) {
      if (mode !== current) {
        const [whitelist, segmentation] = SETTINGS[mode]
        await worker.setParameters({ tessedit_char_whitelist: whitelist, tessedit_pageseg_mode: segmentation, user_defined_dpi: "300" })
        current = mode
      }
      const { data } = await worker.recognize(canvas)
      return { text: data.text, confidence: data.confidence }
    },
    async terminate() {
      await worker.terminate()
    },
  }
}
