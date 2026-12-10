import fs from "fs/promises";
import { run } from "process";
import type { CommandOutput } from "process";
import { signal } from "nsh";
import { Storage } from "nsh";
import { comfyDir, port, hfMirror, applySettings, DEFAULT_PORT } from "./process";

const KEY = "settings.v1";
const MIRROR_KEY = "hfMirror.v1";
const FOLDER_PICKER = [
  "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;",
  "Add-Type -AssemblyName System.Windows.Forms;",
  "$dialog = New-Object System.Windows.Forms.FolderBrowserDialog;",
  "$dialog.Description = 'Select the ComfyUI portable folder';",
  "$dialog.ShowNewFolderButton = $false;",
  "if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($dialog.SelectedPath) }",
].join(" ");

export type DirCheck =
  | "unchecked"
  | "checking"
  | "ok"
  | "missing-dir"
  | "unavailable"
  | "missing-python"
  | "missing-main";

export const dirCheck = signal<DirCheck>("unchecked");
export const dirInput = signal("");
export const portInput = signal(String(DEFAULT_PORT));

export async function loadSettings() {
  const raw = await Storage.getItem(KEY);
  if (raw) {
    try {
      const s = JSON.parse(raw) as { comfyDir?: string; port?: number };
      if (s.comfyDir) dirInput.set(s.comfyDir);
      if (s.port) portInput.set(String(s.port));
      comfyDir.set(s.comfyDir ?? "");
      port.set(s.port ?? DEFAULT_PORT);
    } catch {}
  }
  const mirror = await Storage.getItem(MIRROR_KEY);
  if (mirror === "true") hfMirror.set(true);
  else if (mirror === "false") hfMirror.set(false);
}

export async function chooseComfyDir(): Promise<boolean> {
  let result: CommandOutput;
  try {
    result = await run("powershell.exe", ["-NoProfile", "-STA", "-Command", FOLDER_PICKER], {
      timeoutMs: 300000,
    });
  } catch {
    dirCheck.set("unavailable");
    return false;
  }
  const chosen = result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .pop() ?? "";
  if (result.code !== 0 || !chosen) return false;
  dirInput.set(chosen);
  dirCheck.set("unchecked");
  await checkDir(chosen);
  return true;
}

export async function saveSettings() {
  const dir = dirInput().trim();
  if (!dir) return;
  const p = Number.parseInt(portInput(), 10);
  await Storage.setItem(
    KEY,
    JSON.stringify({ comfyDir: dir, port: Number.isFinite(p) ? p : DEFAULT_PORT }),
  );
  applySettings(dir, Number.isFinite(p) ? p : DEFAULT_PORT);
}

/** Toggles the Hugging Face mirror and persists it at once. */
export async function saveHfMirror(checked: boolean) {
  hfMirror.set(checked);
  await Storage.setItem(MIRROR_KEY, JSON.stringify(checked));
}

/** Opens the configured ComfyUI directory in Explorer. */
export async function openDir(dir = dirInput()) {
  if (!dir.trim()) return;
  await run("explorer.exe", [dir]);
}

/** Checks the configured ComfyUI directory for its embedded python and main.py with fs.exists. */
export async function checkDir(dir = dirInput()): Promise<DirCheck> {
  const root = dir.trim();
  if (!root) {
    dirCheck.set("missing-dir");
    return dirCheck();
  }
  dirCheck.set("checking");
  try {
    const pythonOk = await fs.exists(`${root}\\python_embeded\\python.exe`);
    if (!pythonOk) {
      dirCheck.set("missing-python");
      return dirCheck();
    }
    const mainOk = await fs.exists(`${root}\\ComfyUI\\main.py`);
    dirCheck.set(mainOk ? "ok" : "missing-main");
    return dirCheck();
  } catch {
    dirCheck.set("unavailable");
    return dirCheck();
  }
}
