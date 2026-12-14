import fs from "fs/promises";
import { fileURLToPath } from "url";
import { run } from "process";
import { signal } from "nsh";
import { t } from "nsh/i18n";
import { comfyDir } from "./process";

export interface ModelGroup {
  name: string;
  files: string[];
}

export const models = signal<ModelGroup[]>([]);
export const scanning = signal(false);
export const scanError = signal("");

const SKIP_DIRS = new Set(["__pycache__", ".git", "put_checkpoints_here", "put_loras_here", "put_vae_here", "put_embeddings_here", "put_upscaled_models_here", "put_controlnets_here", "put_t2i_adapters_here", "put_ipadapter_plus_models_here", "put_instant_models_here", "put_svd_models_here", "put_diffusers_models_here", "put_node_models_here", "put_temp_models_here", "put_unet_models_here", "put_clip_models_here", "put_gguf_models_here"]);

export const modelsRoot = () => `${comfyDir()}\\ComfyUI\\models`;

export async function scanModels() {
  scanning.set(true);
  scanError.set("");
  try {
    const groups: ModelGroup[] = [];
    const root = modelsRoot();
    const categories = await fs.readdir(root, { withFileTypes: true });
    for (const cat of categories) {
      if (!cat.isDirectory() || SKIP_DIRS.has(cat.name) || cat.name.startsWith(".")) continue;
      const files = await listModelFiles(`${root}\\${cat.name}`, 0);
      if (files.length > 0) groups.push({ name: cat.name, files });
    }
    models.set(groups);
  } catch (e: any) {
    scanError.set(e?.code === "ENOENT" ? t("errors.modelsMissing") : String(e?.message ?? e));
    models.set([]);
  }
  scanning.set(false);
}

async function listModelFiles(dir: string, depth: number): Promise<string[]> {
  if (depth > 3) return [];
  const out: string[] = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name.startsWith(".")) continue;
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      const nested = await listModelFiles(`${dir}\\${e.name}`, depth + 1);
      for (const n of nested) out.push(`${e.name}\\${n}`);
    } else if (/\.(safetensors|ckpt|pt|pth|bin|gguf|onnx)$/i.test(e.name)) {
      out.push(e.name);
    }
  }
  return out;
}

export const MODEL_EXT = /\.(safetensors|ckpt|pt|pth|bin|gguf|onnx)$/i;

export interface ModelFileInfo {
  /** Category folder under the models root, e.g. `checkpoints`. */
  group: string;
  /** Path relative to the category folder, backslashes as separators. */
  rel: string;
  path: string;
  size: number;
  mtimeMs: number;
}

/** Every model file under the models root with its size and mtime. */
export async function walkModelFiles(): Promise<ModelFileInfo[]> {
  const out: ModelFileInfo[] = [];
  const root = modelsRoot();
  const categories = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
  for (const cat of categories) {
    if (!cat.isDirectory() || SKIP_DIRS.has(cat.name) || cat.name.startsWith(".")) continue;
    const walk = async (dir: string, prefix: string, depth: number): Promise<void> => {
      if (depth > 3) return;
      for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        if (entry.name.startsWith(".") || SKIP_DIRS.has(entry.name)) continue;
        const rel = prefix ? `${prefix}\\${entry.name}` : entry.name;
        const path = `${dir}\\${entry.name}`;
        if (entry.isDirectory()) {
          await walk(path, rel, depth + 1);
        } else if (MODEL_EXT.test(entry.name)) {
          const stats = await fs.stat(path);
          out.push({ group: cat.name, rel, path, size: stats.size, mtimeMs: stats.mtimeMs });
        }
      }
    };
    await walk(`${root}\\${cat.name}`, "", 0);
  }
  return out;
}

/** Deletes model files; every path must live inside the models root. */
export async function deleteModelFiles(paths: string[]): Promise<number> {
  const root = `${modelsRoot()}\\`;
  let deleted = 0;
  for (const path of paths) {
    if (!path.startsWith(root) || !MODEL_EXT.test(path)) {
      throw new Error(t("errors.deleteOutsideModels", { path }));
    }
    await fs.unlink(path);
    deleted++;
  }
  return deleted;
}

// Filename patterns map to ComfyUI's models subfolders. Order matters: the
// first match wins, from the most specific keyword to the broad defaults.
const CATEGORY_RULES: readonly [RegExp, string][] = [
  [/clip[_-]?vision/i, "clip_vision"],
  [/control[_-]?net|control[_-]?lora/i, "controlnet"],
  [/(^|[_.-])(upscale|esrgan|swinir|hat|real[_-]?esrgan)([_.-]|$)/i, "upscale_models"],
  [/textual[_-]?inversion|(^|[_.-])embedding([_.-]|$)/i, "embeddings"],
  [/(^|[_.-])(lora|loha|lokr|lycoris|lightning)([_.-]|$)/i, "loras"],
  [/(^|[_.-])(vae|ae)([_.-]|$)/i, "vae"],
  [/text[_-]?encoder|(^|[_.-])(t5|umt5|llava|gemma|bert|clip)/i, "text_encoders"],
  [/diffusion[_-]?model|(^|[_.-])(unet|wan|flux|krea|sd3|sd_?xl|hunyuan|qwen|minimax|ltxv?|mochi|cogvideo|kolors|auraflow|pixart|hidream|omnigen)([_.0-9-]|$)/i, "diffusion_models"],
];

/** Picks the models subfolder a dropped file belongs in, from its name. */
export function routeModelDir(name: string): string {
  // A `.ckpt` is a bundled checkpoint; ComfyUI loads it from checkpoints/.
  if (/\.ckpt$/i.test(name)) return "checkpoints";
  for (const [pattern, dir] of CATEGORY_RULES) {
    if (pattern.test(name)) return dir;
  }
  return /\.gguf$/i.test(name) ? "diffusion_models" : "checkpoints";
}

export interface ModelDrop {
  uris: string[];
  files: { file: File | null; name: string; status: string }[];
}

export interface ModelImportResult {
  imported: number;
  skipped: number;
  folders: string[];
}

/** LLRT's fileURLToPath keeps a leading slash before a Windows drive letter. */
function localPath(uri: string): string {
  const path = fileURLToPath(uri);
  const drive = /^\/([A-Za-z]:)\//.exec(path);
  return drive ? `${drive[1]}\\${path.slice(drive[0].length).replace(/\//g, "\\")}` : path;
}

function baseName(path: string): string {
  return path.replace(/^.*[\\/]/, "");
}

function safeModelName(base: string): string | null {
  if (base.startsWith(".") || !MODEL_EXT.test(base) || /[\\/:*?"<>|\x00-\x1f]/.test(base)) return null;
  return base;
}

async function freeModelPath(dir: string, name: string): Promise<string> {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let candidate = name;
  let n = 1;
  while (await fs.exists(`${dir}\\${candidate}`)) {
    candidate = `${stem} (${n++})${ext}`;
  }
  return `${dir}\\${candidate}`;
}

/** Copies a local file with the system shell: model weights far exceed nsh's read size cap. */
async function copyModelFile(src: string, dest: string) {
  const result = await run("cmd.exe", ["/c", "copy", "/Y", src, dest], {
    cwd: modelsRoot(),
    timeoutMs: 60 * 60 * 1000,
  });
    if (result.code !== 0) throw new Error((result.stderr || result.stdout || t("errors.copyFailed")).trim());
}

/** Copies model files a user dropped on the Models panel into their category folders. */
export async function importDroppedModels(e: ModelDrop): Promise<ModelImportResult> {
  let imported = 0;
  let skipped = 0;
  const folders = new Set<string>();
  const place = async (name: string, write: (dest: string) => Promise<void>) => {
    const clean = safeModelName(name);
    if (!clean) {
      skipped++;
      return;
    }
    const category = routeModelDir(clean);
    const dir = `${modelsRoot()}\\${category}`;
    await fs.mkdir(dir, { recursive: true });
    await write(await freeModelPath(dir, clean));
    imported++;
    folders.add(category);
  };

  for (const uri of e.uris) {
    try {
      const src = localPath(uri);
      const name = baseName(src);
      if (!MODEL_EXT.test(name)) {
        skipped++;
        continue;
      }
      await place(name, (dest) => copyModelFile(src, dest));
    } catch {
      skipped++;
    }
  }
  for (const f of e.files) {
    if (!f.file || f.status !== "read" || !MODEL_EXT.test(f.name)) {
      skipped++;
      continue;
    }
    try {
      const bytes = new Uint8Array(await f.file.arrayBuffer());
      await place(f.name, (dest) => fs.writeFile(dest, bytes));
    } catch {
      skipped++;
    }
  }
  await scanModels();
  return { imported, skipped, folders: [...folders] };
}
