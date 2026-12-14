import fs from "fs/promises";
import { Image, signal } from "nsh";
import { t } from "nsh/i18n";
import { comfyDir } from "./process";

export interface OutputFile {
  /** File name only, e.g. `ComfyUI_0001_.png`. */
  name: string;
  /** Path relative to the output root, `\`-separated (empty for top level). */
  subDir: string;
  path: string;
  size: number;
  mtimeMs: number;
  kind: "image" | "video";
  /** Pixel size of an image, read at scan time so the masonry never reflows. */
  width?: number;
  height?: number;
}

export const outputs = signal<OutputFile[]>([]);
export const outputsScanning = signal(false);
export const outputsError = signal("");

export const outputsRoot = () => `${comfyDir()}\\ComfyUI\\output`;

export const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|mkv|avi)$/i;
const MAX_FILES = 2000;

const imageSizes = new Map<string, [number, number]>();
let scanning = false;

const sizeKey = (file: OutputFile) => `${file.path}|${file.size}|${file.mtimeMs}`;

async function readImageSize(file: OutputFile) {
  if (file.kind !== "image") return;
  const key = sizeKey(file);
  let size = imageSizes.get(key);
  if (!size) {
    try {
      const loaded = await Image.getSize(file.path);
      size = loaded.width > 0 && loaded.height > 0 ? [loaded.width, loaded.height] : [0, 0];
    } catch {
      size = [0, 0];
    }
    imageSizes.set(key, size);
  }
  if (size[0] > 0) {
    file.width = size[0];
    file.height = size[1];
  }
}

function sameOutputs(a: OutputFile[], b: OutputFile[]) {
  return (
    a.length === b.length &&
    a.every((file, i) => {
      const other = b[i];
      return (
        file.path === other.path &&
        file.size === other.size &&
        file.mtimeMs === other.mtimeMs &&
        file.kind === other.kind &&
        file.width === other.width &&
        file.height === other.height
      );
    })
  );
}

/** `silent` refreshes in place: no spinner, no error banner, and no signal write when nothing changed. */
export async function scanOutputs(silent = false) {
  if (scanning) return;
  scanning = true;
  if (!silent) {
    outputsScanning.set(true);
    outputsError.set("");
  }
  try {
    const root = outputsRoot();
    const files: OutputFile[] = [];
    await collect(root, "", 0, files);
    await Promise.all(files.map(readImageSize));
    files.sort((a, b) => b.mtimeMs - a.mtimeMs);
    const keys = new Set(files.filter((file) => file.kind === "image").map(sizeKey));
    for (const key of imageSizes.keys()) if (!keys.has(key)) imageSizes.delete(key);
    if (!sameOutputs(files, outputs())) outputs.set(files);
  } catch (e: any) {
    if (!silent) {
      outputsError.set(e?.code === "ENOENT" ? t("errors.outputMissing") : String(e?.message ?? e));
      outputs.set([]);
    }
  } finally {
    scanning = false;
    if (!silent) outputsScanning.set(false);
  }
}

async function collect(dir: string, subDir: string, depth: number, out: OutputFile[]) {
  if (out.length >= MAX_FILES) return;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (out.length >= MAX_FILES) return;
    if (e.name.startsWith(".")) continue;
    const path = `${dir}\\${e.name}`;
    if (e.isDirectory()) {
      if (depth < 3) await collect(path, subDir ? `${subDir}\\${e.name}` : e.name, depth + 1, out);
      continue;
    }
    const image = IMAGE_EXT.test(e.name);
    if (!image && !VIDEO_EXT.test(e.name)) continue;
    try {
      const s = await fs.stat(path);
      out.push({
        name: e.name,
        subDir,
        path,
        size: s.size,
        mtimeMs: s.mtimeMs,
        kind: image ? "image" : "video",
      });
    } catch {
      // File vanished between readdir and stat: skip it.
    }
  }
}

export async function deleteOutput(file: OutputFile) {
  await fs.unlink(file.path);
  await scanOutputs();
}
