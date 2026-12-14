import fs from "fs/promises";
import { run } from "process";
import type { CommandOutput } from "process";
import { signal } from "nsh";
import { Storage } from "nsh";
import { t } from "nsh/i18n";
import { comfyDir, port, hfMirror, proxyEnabled, proxyUrl, applySettings, DEFAULT_PORT } from "../comfy/process";

const KEY = "settings.v1";
const MIRROR_KEY = "hfMirror.v1";
const PROXY_KEY = "proxy.v1";
const folderPicker = () =>
  [
    "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;",
    "Add-Type -AssemblyName System.Windows.Forms;",
    "$dialog = New-Object System.Windows.Forms.FolderBrowserDialog;",
    `$dialog.Description = '${t("settings.pickerDescription").replace(/'/g, "''")}';`,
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
export const proxyInput = signal("");

const PROXY_SCHEME = /^(?:https?|socks5h?|socks4):\/\//i;
const PROXY_ADDRESS = /^(?:https?|socks5h?|socks4):\/\/(?:[A-Za-z0-9._-]+(?::[A-Za-z0-9._-]*)@)?[A-Za-z0-9._-]+:[0-9]{1,5}$/i;

/** Empty for no proxy, a normalized URL, or null for text we must never pass to cmd.exe. */
export function normalizeProxyUrl(raw: string): string | null {
  const value = raw.trim().replace(/\/+$/, "");
  if (!value) return "";
  const candidate = PROXY_SCHEME.test(value) ? value : `http://${value}`;
  if (!PROXY_ADDRESS.test(candidate)) return null;
  const port = Number(candidate.slice(candidate.lastIndexOf(":") + 1));
  return port > 0 && port <= 65535 ? candidate : null;
}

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
  const proxy = await Storage.getItem(PROXY_KEY);
  if (proxy) {
    try {
      const p = JSON.parse(proxy) as { url?: string; enabled?: boolean };
      proxyInput.set(p.url ?? "");
      proxyUrl.set(normalizeProxyUrl(p.url ?? "") ?? "");
      proxyEnabled.set(p.enabled === true);
    } catch {}
  }
}

/** Opens the folder picker and returns the chosen path, or null. */
export async function pickFolder(): Promise<string | null> {
  let result: CommandOutput;
  try {
    result = await run("powershell.exe", ["-NoProfile", "-STA", "-Command", folderPicker()], {
      timeoutMs: 300000,
    });
  } catch {
    return null;
  }
  const chosen = result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .pop() ?? "";
  return result.code === 0 && chosen ? chosen : null;
}

export async function chooseComfyDir(): Promise<boolean> {
  const chosen = await pickFolder();
  if (!chosen) return false;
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

/** Clears the ComfyUI directory from the draft and saved settings; the port stays. */
export async function resetComfyDir() {
  dirInput.set("");
  dirCheck.set("unchecked");
  let saved: { comfyDir?: string; port?: number } = {};
  const raw = await Storage.getItem(KEY);
  if (raw) {
    try {
      saved = JSON.parse(raw) as { comfyDir?: string; port?: number };
    } catch {}
  }
  delete saved.comfyDir;
  if (Object.keys(saved).length > 0) await Storage.setItem(KEY, JSON.stringify(saved));
  else await Storage.removeItem(KEY);
  applySettings("", typeof saved.port === "number" ? saved.port : port());
}

/** Toggles the Hugging Face mirror and persists it at once. */
export async function saveHfMirror(checked: boolean) {
  hfMirror.set(checked);
  await Storage.setItem(MIRROR_KEY, JSON.stringify(checked));
}

/** Applies the address as it is typed; invalid text stays in the field but never reaches a child process. */
export async function saveProxyAddress(value: string) {
  proxyInput.set(value);
  proxyUrl.set(normalizeProxyUrl(value) ?? "");
  await saveProxy();
}

export async function saveProxyEnabled(enabled: boolean) {
  proxyEnabled.set(enabled);
  await saveProxy();
}

let proxySave = Promise.resolve();

async function saveProxy() {
  const state = JSON.stringify({ url: proxyInput().trim(), enabled: proxyEnabled() });
  proxySave = proxySave.then(() => Storage.setItem(PROXY_KEY, state));
  await proxySave;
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
