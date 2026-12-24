// Copie le moteur de lecture d'images (OCR) dans public/ocr : l'application l'embarque, rien n'est
// téléchargé pendant qu'elle tourne. Lancé avant chaque build (voir package.json) ; les fichiers
// viennent des paquets npm et ne sont pas dans le dépôt.

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { gunzipSync } from "node:zlib"

const require = createRequire(import.meta.url)
const out = join(process.cwd(), "public", "ocr")
mkdirSync(out, { recursive: true })

const tessDir = dirname(require.resolve("tesseract.js/package.json"))
const coreDir = dirname(require.resolve("tesseract.js-core/package.json", { paths: [tessDir] }))
const dataDir = dirname(require.resolve("@tesseract.js-data/eng/package.json"))

const files = [
  [join(tessDir, "dist", "tesseract.min.js"), "tesseract.min.js"],
  [join(tessDir, "dist", "worker.min.js"), "worker.min.js"],
  // WebAssembly SIMD, moteur LSTM seul, le wasm est dans le script.
  [join(coreDir, "tesseract-core-simd-lstm.wasm.js"), "tesseract-core-simd-lstm.wasm.js"],
  // Modèle anglais. Décompressé : le build Android retire le « .gz » d'un fichier embarqué, qui
  // devient alors introuvable, et l'APK compresse déjà ses fichiers.
  [join(dataDir, "4.0.0_best_int", "eng.traineddata.gz"), "eng.traineddata", gunzipSync],
  // Licences des deux paquets redistribués avec l'application (Apache 2.0).
  [join(tessDir, "LICENSE.md"), "LICENSE-tesseract.js.txt"],
  [join(coreDir, "LICENSE"), "LICENSE-tesseract.js-core.txt"],
]

for (const [from, name, unpack] of files) {
  if (!existsSync(from)) throw new Error(`Fichier OCR manquant : ${from}`)
  if (unpack) writeFileSync(join(out, name), unpack(readFileSync(from)))
  else copyFileSync(from, join(out, name))
  console.log(`public/ocr/${name}  ${(statSync(join(out, name)).size / 1024).toFixed(0)} KB`)
}
