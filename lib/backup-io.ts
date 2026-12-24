// Getting a backup out of the app and back in: a file, or plain text.

import { MAX_BACKUP_CHARS, backupFileName } from "./backup"
import { saveJsonFile, type SaveResult } from "./save-file"

/** Hands the backup to the user as a file. */
export const saveBackupFile = (text: string): Promise<SaveResult> => saveJsonFile(backupFileName(), text)

/** Reads a chosen file as text, refusing anything too large to be a backup. */
export async function readBackupFile(file: File): Promise<string> {
  if (file.size > MAX_BACKUP_CHARS * 4) throw new Error("too-big")
  return file.text()
}
