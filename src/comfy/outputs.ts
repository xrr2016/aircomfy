import fs from "fs/promises";
import { signal } from "nsh";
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
}

export const outputs = signal<OutputFile[]>([]);
export const outputsScanning = signal(false);
export const outputsError = signal("");

export const outputsRoot = () => `${comfyDir()}\\ComfyUI\\output`;

export const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|mkv|avi)$/i;
const MAX_FILES = 2000;

export async function scanOutputs() {
  outputsScanning.set(true);
  outputsError.set("");
  try {
    const root = outputsRoot();
    const files: OutputFile[] = [];
    await collect(root, "", 0, files);
    files.sort((a, b) => b.mtimeMs - a.mtimeMs);
    outputs.set(files);
  } catch (e: any) {
    outputsError.set(e?.code === "ENOENT" ? "output 目录不存在" : String(e?.message ?? e));
    outputs.set([]);
  }
  outputsScanning.set(false);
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
