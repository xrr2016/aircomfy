import { signal } from "nsh";
import { deleteModelFiles, walkModelFiles } from "./models";

export interface StaleModel {
  /** Category folder under the models root, e.g. `checkpoints`. */
  group: string;
  /** Path relative to the category folder, backslashes as separators. */
  rel: string;
  path: string;
  size: number;
  mtimeMs: number;
  /** Whole days since the file was last modified. */
  days: number;
}

export const staleModels = signal<StaleModel[]>([]);
export const staleScanning = signal(false);
export const staleError = signal("");

export const DEFAULT_STALE_DAYS = 90;

/** The threshold the current list was scanned with, so a rescan keeps it. */
let scannedDays = DEFAULT_STALE_DAYS;

/**
 * Finds the model files that have not been modified for `days` days, the
 * longest untouched first.
 */
export async function scanStaleModels(days: number) {
  staleScanning.set(true);
  staleError.set("");
  scannedDays = Math.max(0, Math.floor(days));
  try {
    const cutoff = Date.now() - scannedDays * 24 * 60 * 60 * 1000;
    const files = await walkModelFiles();
    const found: StaleModel[] = [];
    for (const file of files) {
      // NTFS times carry a sub-millisecond part while Date.now() truncates,
      // so a file written in the same millisecond would look newer than it is.
      const mtime = Math.floor(file.mtimeMs);
      if (mtime > cutoff) continue;
      found.push({
        group: file.group,
        rel: file.rel,
        path: file.path,
        size: file.size,
        mtimeMs: mtime,
        days: Math.floor((Date.now() - mtime) / (24 * 60 * 60 * 1000)),
      });
    }
    found.sort((a, b) => a.mtimeMs - b.mtimeMs);
    staleModels.set(found);
  } catch (e: any) {
    staleError.set(String(e?.message ?? e));
    staleModels.set([]);
  }
  staleScanning.set(false);
}

/** Deletes stale model files and scans again with the same threshold. */
export async function deleteStaleModels(paths: string[]): Promise<number> {
  const deleted = await deleteModelFiles(paths);
  await scanStaleModels(scannedDays);
  return deleted;
}
