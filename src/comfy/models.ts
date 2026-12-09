import fs from "fs/promises";
import { signal } from "nsh";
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
    scanError.set(e?.code === "ENOENT" ? "models 目录不存在" : String(e?.message ?? e));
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
