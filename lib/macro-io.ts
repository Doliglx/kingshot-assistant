// Getting a macro out of the app and back in, as a file (like a backup).

import { Capacitor } from "@capacitor/core"

const FILE_PREFIX = "kingshot-assistant-macro-"
/** Same limit as the native store: a macro never comes close to it. */
export const MAX_MACRO_CHARS = 200_000

export type MacroFileResult = "saved" | "cancelled"

/** File name for one macro, made of plain letters, digits and dashes. */
export function macroFileName(name: string): string {
  const slug =
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "macro"
  return `${FILE_PREFIX}${slug}.json`
}

/**
 * Hands one macro to the user as a file.
 * Android: written to the app's cache, then offered through the system share
 * sheet (save to Files, Drive, send to oneself...). Web: a normal download.
 */
export async function saveMacroFile(text: string, name: string): Promise<MacroFileResult> {
  const fileName = macroFileName(name)
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem")
    const { Share } = await import("@capacitor/share")
    // Earlier macro files left in the cache are removed first.
    try {
      const { files } = await Filesystem.readdir({ path: "", directory: Directory.Cache })
      for (const f of files) {
        if (f.name.startsWith(FILE_PREFIX)) {
          await Filesystem.deleteFile({ path: f.name, directory: Directory.Cache })
        }
      }
    } catch {
      // nothing to clean
    }
    const { uri } = await Filesystem.writeFile({
      path: fileName,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    })
    try {
      await Share.share({ title: fileName, files: [uri], dialogTitle: fileName })
    } catch (e) {
      // Closing the share sheet is not an error.
      if (/cancel/i.test(String(e))) return "cancelled"
      throw e
    }
    return "saved"
  }
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }))
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return "saved"
}

/** Reads a chosen file as text, refusing anything too large to be a macro. */
export async function readMacroFile(file: File): Promise<string> {
  if (file.size > MAX_MACRO_CHARS * 4) throw new Error("too-big")
  return file.text()
}
