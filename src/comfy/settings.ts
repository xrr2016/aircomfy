import fs from "fs/promises";
import { signal } from "nsh";
import { Storage } from "nsh";
import { comfyDir, port, applySettings, DEFAULT_COMFY_DIR, DEFAULT_PORT } from "./process";

const KEY = "settings.v1";

export type DirCheck = "unchecked" | "checking" | "ok" | "missing-python" | "missing-main";

export const dirCheck = signal<DirCheck>("unchecked");
export const dirInput = signal(DEFAULT_COMFY_DIR);
export const portInput = signal(String(DEFAULT_PORT));

export async function loadSettings() {
  const raw = await Storage.getItem(KEY);
  if (!raw) return;
  try {
    const s = JSON.parse(raw) as { comfyDir?: string; port?: number };
    if (s.comfyDir) dirInput.set(s.comfyDir);
    if (s.port) portInput.set(String(s.port));
    comfyDir.set(s.comfyDir ?? DEFAULT_COMFY_DIR);
    port.set(s.port ?? DEFAULT_PORT);
  } catch {
    // corrupt value, keep defaults
  }
}

export async function saveSettings() {
  const p = Number.parseInt(portInput(), 10);
  await Storage.setItem(
    KEY,
    JSON.stringify({ comfyDir: dirInput(), port: Number.isFinite(p) ? p : DEFAULT_PORT }),
  );
  applySettings(dirInput(), Number.isFinite(p) ? p : DEFAULT_PORT);
}

/** Checks the configured ComfyUI directory for its embedded python and main.py with fs.exists. */
export async function checkDir(dir = dirInput()): Promise<DirCheck> {
  dirCheck.set("checking");
  const pythonOk = await fs.exists(`${dir}\\python_embeded\\python.exe`);
  if (!pythonOk) {
    dirCheck.set("missing-python");
    return dirCheck();
  }
  const mainOk = await fs.exists(`${dir}\\ComfyUI\\main.py`);
  dirCheck.set(mainOk ? "ok" : "missing-main");
  return dirCheck();
}
