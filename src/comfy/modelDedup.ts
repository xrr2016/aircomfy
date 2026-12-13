import fs from "fs/promises";
import { createHash } from "crypto";
import { run } from "process";
import { signal } from "nsh";
import { comfyDir, pythonPath } from "./process";
import { modelsRoot, walkModelFiles } from "./models";
import type { ModelFileInfo } from "./models";

export interface DuplicateFile {
  path: string;
  /** Category folder the file sits in, e.g. `checkpoints`. */
  group: string;
  /** Path relative to the models root, e.g. `wan2.2\\vae.safetensors`. */
  rel: string;
  size: number;
  mtimeMs: number;
}

export interface DuplicateGroup {
  /** Group id: size plus content fingerprint. */
  id: string;
  files: DuplicateFile[];
}

export const duplicates = signal<DuplicateGroup[]>([]);
export const dupScanning = signal(false);
export const dupError = signal("");

/**
 * Finds duplicate model files across the models folders: files are grouped by
 * size first (files differing in size cannot be duplicates), then by content
 * fingerprint. Large files are fingerprinted head/middle/tail through the
 * embedded Python; without it, files of at most 64 MiB are hashed in full.
 */
export async function scanDuplicates() {
  dupScanning.set(true);
  dupError.set("");
  try {
    const files = await walkModelFiles();
    const bySize = new Map<number, ModelFileInfo[]>();
    for (const file of files) {
      const list = bySize.get(file.size) ?? [];
      list.push(file);
      bySize.set(file.size, list);
    }
    const candidates = [...bySize.values()].filter((list) => list.length > 1);
    const fingerprints = candidates.length ? await fingerprintCandidates(candidates.flat()) : new Map();
    const groups: DuplicateGroup[] = [];
    for (const [size, list] of bySize) {
      if (list.length < 2) continue;
      const byFp = new Map<string, DuplicateFile[]>();
      for (const file of list) {
        const fp = fingerprints.get(file.path);
        if (fp === undefined) continue;
        const dup: DuplicateFile = { path: file.path, group: file.group, rel: file.rel, size: file.size, mtimeMs: file.mtimeMs };
        const key = `${size}:${fp}`;
        const groupFiles = byFp.get(key) ?? [];
        groupFiles.push(dup);
        byFp.set(key, groupFiles);
      }
      for (const [id, groupFiles] of byFp) {
        if (groupFiles.length < 2) continue;
        // The recommended keep is the most recently modified copy; equal
        // mtimes fall back to the path so the choice stays stable.
        groupFiles.sort((a, b) => (b.mtimeMs - a.mtimeMs) || (a.path < b.path ? -1 : 1));
        groups.push({ id, files: groupFiles });
      }
    }
    groups.sort((a, b) => b.files[0].size - a.files[0].size);
    duplicates.set(groups);
  } catch (e: any) {
    dupError.set(String(e?.message ?? e));
    duplicates.set([]);
  }
  dupScanning.set(false);
}

/** Deletes duplicate copies; every path must live inside the models root. */
export async function deleteDuplicateFiles(paths: string[]): Promise<number> {
  const root = `${modelsRoot()}\\`;
  let deleted = 0;
  for (const path of paths) {
    if (!path.startsWith(root) || !/\.(safetensors|ckpt|pt|pth|bin|gguf|onnx)$/i.test(path)) {
      throw new Error(`Refusing to delete ${path}: outside the models folder.`);
    }
    await fs.unlink(path);
    deleted++;
  }
  await scanDuplicates();
  return deleted;
}

/** Content fingerprints (hex) keyed by absolute path. */
async function fingerprintCandidates(paths: ModelFileInfo[]): Promise<Map<string, string>> {
  const python = pythonPath();
  if (python && (await fs.exists(python))) {
    try {
      return await pythonFingerprints(python, paths.map((p) => p.path));
    } catch {
      // Falls through to the in-process hash below.
    }
  }
  return await jsFingerprints(paths);
}

async function pythonFingerprints(python: string, paths: string[]): Promise<Map<string, string>> {
  const dir = comfyDir();
  const script = `${dir}\\__aircomfy_dedup.py`;
  const input = `${dir}\\__aircomfy_dedup.json`;
  try {
    await fs.writeFile(script, FINGERPRINT_SCRIPT);
    await fs.writeFile(input, JSON.stringify(paths));
    const result = await run("cmd.exe", ["/c", python, script, input], {
      cwd: dir,
      timeoutMs: 10 * 60 * 1000,
    });
    if (result.code !== 0) throw new Error((result.stderr || result.stdout || "Fingerprint failed.").trim());
    const lastLine = result.stdout.trim().split("\n").pop() ?? "{}";
    const parsed = JSON.parse(lastLine) as Record<string, string>;
    return new Map(Object.entries(parsed));
  } finally {
    await fs.unlink(script).catch(() => {});
    await fs.unlink(input).catch(() => {});
  }
}

async function jsFingerprints(paths: ModelFileInfo[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const file of paths) {
    // nsh's readFile reads at most 64 MiB; larger files need the embedded
    // Python fingerprinter and cannot be hashed here.
    if (file.size > 64 * 1024 * 1024) {
      throw new Error("Large files need the embedded Python runtime to compare.");
    }
    const bytes = await fs.readFile(file.path);
    out.set(file.path, createHash("sha256").update(bytes).digest("hex").slice(0, 32));
  }
  return out;
}

const FINGERPRINT_SCRIPT = String.raw`
import hashlib
import json
import os
import sys

def fingerprint(path, chunk=1024 * 1024):
    size = os.path.getsize(path)
    digest = hashlib.sha256()
    with open(path, "rb") as reader:
        for offset in (0, size // 2, max(0, size - chunk)):
            reader.seek(offset)
            digest.update(reader.read(chunk))
    return digest.hexdigest()[:32]

out = {}
with open(sys.argv[1], encoding="utf-8") as reader:
    for path in json.load(reader):
        try:
            out[path] = fingerprint(path)
        except OSError as error:
            out[path] = "err:%s" % error.errno
print(json.dumps(out))
`;
