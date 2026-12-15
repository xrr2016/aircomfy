import fs from "fs/promises";
import { fileURLToPath } from "url";
import { Picker, signal, WebView } from "nsh";
import { t } from "nsh/i18n";
import { comfyDir, start, status } from "./process";
import { getWebView } from "./webview";

export interface WorkflowFile {
  name: string;
  relativePath: string;
  size: number;
  birthtimeMs: number;
  mtimeMs: number;
  path: string;
}

export const workflows = signal<WorkflowFile[]>([]);
// Relative folder paths under the workflows root, empty folders included, so the
// tree can show them before any file lands in them.
export const workflowFolders = signal<string[]>([]);
export const wfScanning = signal(false);
export const wfError = signal("");

export const workflowsRoot = () => `${comfyDir()}\\ComfyUI\\user\\default\\workflows`;

const MAX_WORKFLOW_BYTES = 8 * 1024 * 1024;

export interface WorkflowDrop {
  uris: string[];
  files: { file: File | null; name: string; status: string }[];
}

interface WorkflowInput {
  name: string;
  bytes: Uint8Array | null;
}

async function scanWorkflowDir(dir: string, prefix: string, files: WorkflowFile[], folders: string[]) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const path = `${dir}\\${entry.name}`;
    const info = await fs.lstat(path).catch(() => null);
    if (!info) continue;
    if (info.isSymbolicLink()) continue;
    if (info.isDirectory()) {
      const relative = `${prefix}${entry.name}`;
      folders.push(relative);
      await scanWorkflowDir(path, `${relative}\\`, files, folders);
    } else if (/\.json$/i.test(entry.name)) {
      files.push({
        name: entry.name,
        relativePath: `${prefix}${entry.name}`,
        size: info.size,
        birthtimeMs: info.birthtimeMs,
        mtimeMs: info.mtimeMs,
        path,
      });
    }
  }
}

export async function scanWorkflows() {
  wfScanning.set(true);
  wfError.set("");
  try {
    const files: WorkflowFile[] = [];
    const folders: string[] = [];
    await scanWorkflowDir(workflowsRoot(), "", files, folders);
    files.sort((a, b) => {
      if (a.mtimeMs !== b.mtimeMs) return b.mtimeMs - a.mtimeMs;
      return a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0;
    });
    folders.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    workflows.set(files);
    workflowFolders.set(folders);
  } catch (e: any) {
    wfError.set(e?.code === "ENOENT" ? t("errors.workflowsMissing") : String(e?.message ?? e));
    workflows.set([]);
    workflowFolders.set([]);
  }
  wfScanning.set(false);
}

/** The safe relative path pieces of a folder, or null when any part could escape the root. */
function folderParts(relative: string): string[] | null {
  const cleaned = relative.replace(/^\\+|\\+$/g, "");
  if (!cleaned) return [];
  const parts = cleaned.split("\\");
  for (const part of parts) {
    if (!part || part === "." || part === ".." || /[\\/:*?"<>|\x00-\x1f]/.test(part)) return null;
  }
  return parts;
}

async function freeNameIn(dir: string, name: string): Promise<string> {
  let candidate = name;
  let n = 1;
  while (await fs.exists(`${dir}\\${candidate}`)) {
    candidate = `${name.replace(/\.json$/i, "")} (${n++}).json`;
  }
  return `${dir}\\${candidate}`;
}

/** Creates a folder under `parentRelative` ("" for the root) and rescans; returns its relative path. */
export async function createWorkflowFolder(parentRelative: string, name: string): Promise<string> {
  const trimmed = name.trim();
  if (
    !trimmed ||
    trimmed.startsWith(".") ||
    /[. ]$/.test(trimmed) ||
    /[\\/:*?"<>|\x00-\x1f]/.test(trimmed) ||
    /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(trimmed)
  ) {
    throw new Error(t("errors.folderInvalid"));
  }
  const parent = folderParts(parentRelative);
  if (!parent) throw new Error(t("errors.folderInvalid"));
  const parentAbs = parent.length ? `${workflowsRoot()}\\${parent.join("\\")}` : workflowsRoot();
  await fs.mkdir(parentAbs, { recursive: true });
  const abs = `${parentAbs}\\${trimmed}`;
  if (await fs.exists(abs)) throw new Error(t("errors.folderExists", { name: trimmed }));
  await fs.mkdir(abs);
  await scanWorkflows();
  return parent.length ? `${parent.join("\\")}\\${trimmed}` : trimmed;
}

/** Moves a workflow into `targetRelative` ("" for the root), keeping its name free of clashes. */
export async function moveWorkflow(file: WorkflowFile, targetRelative: string): Promise<void> {
  const target = folderParts(targetRelative);
  if (!target) throw new Error("Invalid folder path");
  const info = await fs.lstat(file.path);
  if (info.isSymbolicLink() || !info.isFile()) throw new Error("Invalid workflow path");
  const dir = target.length ? `${workflowsRoot()}\\${target.join("\\")}` : workflowsRoot();
  await fs.mkdir(dir, { recursive: true });
  const dest = await freeNameIn(dir, file.name);
  if (dest === file.path) return;
  await fs.rename(file.path, dest);
  await scanWorkflows();
}

/** A picked file's name, reduced to a plain `.json` basename. */
function safeName(name: string): string | null {
  const base = name.replace(/^.*[\\/]/, "");
  if (base.startsWith(".") || !/\.json$/i.test(base) || /[\\/:*?"<>|\x00-\x1f]/.test(base)) return null;
  return base;
}

/** Whether a path contains non-ASCII characters that break nsh's fs on Windows. */
function hasNonAscii(path: string): boolean {
  return /[^\x00-\x7f]/.test(path);
}

async function freePath(name: string): Promise<string> {
  const root = workflowsRoot();
  let candidate = name;
  let n = 1;
  while (await fs.exists(`${root}\\${candidate}`)) {
    candidate = `${name.replace(/\.json$/i, "")} (${n++}).json`;
  }
  return `${root}\\${candidate}`;
}

/** LLRT's fileURLToPath keeps a leading slash before a Windows drive letter. */
function localPath(uri: string): string {
  const path = fileURLToPath(uri);
  const drive = /^\/([A-Za-z]:)\//.exec(path);
  return drive ? `${drive[1]}\\${path.slice(drive[0].length).replace(/\//g, "\\")}` : path;
}

async function saveWorkflows(inputs: WorkflowInput[]): Promise<number> {
  wfError.set("");
  await fs.mkdir(workflowsRoot(), { recursive: true });
  let imported = 0;
  let invalid = 0;
  let nonAscii = false;
  for (const input of inputs) {
    const name = safeName(input.name);
    if (!name || !input.bytes || input.bytes.byteLength > MAX_WORKFLOW_BYTES) {
      if (hasNonAscii(input.name)) nonAscii = true;
      invalid++;
      continue;
    }
    try {
      JSON.parse(new TextDecoder().decode(input.bytes));
      await fs.writeFile(await freePath(name), input.bytes);
      imported++;
    } catch {
      invalid++;
    }
  }
  await scanWorkflows();
  if (nonAscii) wfError.set(t("errors.workflowNonAscii"));
  else if (invalid === 1) wfError.set(t("errors.workflowInvalidFile"));
  else if (invalid > 0) wfError.set(t("errors.workflowInvalidFiles", { count: invalid }));
  return imported;
}

/** Opens the system picker and copies the chosen workflows into ComfyUI's folder. */
export async function importWorkflows(): Promise<number> {
  const picked = await Picker.pickFiles({
    multiple: true,
    filters: [{ name: t("workflows.pickerName"), extensions: ["json"] }],
    maxSize: MAX_WORKFLOW_BYTES,
  });
  if (picked.length === 0) return 0;
  const inputs: WorkflowInput[] = [];
  for (const p of picked) {
    if (!p.file || p.status !== "read") {
      inputs.push({ name: p.name, bytes: null });
      continue;
    }
    try {
      inputs.push({ name: p.name, bytes: new Uint8Array(await p.file.arrayBuffer()) });
    } catch {
      inputs.push({ name: p.name, bytes: null });
    }
  }
  return saveWorkflows(inputs);
}

/** Imports local files a user dropped on the page; desktop drops carry `file:` URIs. */
export async function importDroppedWorkflows(e: WorkflowDrop): Promise<number> {
  const inputs: WorkflowInput[] = [];
  for (const uri of e.uris) {
    try {
      const path = localPath(uri);
      const bytes = await fs.readFile(path);
      inputs.push({ name: path, bytes: bytes.byteLength <= MAX_WORKFLOW_BYTES ? bytes : null });
    } catch {
      inputs.push({ name: uri, bytes: null });
    }
  }
  for (const f of e.files) {
    if (!f.file || f.status !== "read") {
      inputs.push({ name: f.name, bytes: null });
      continue;
    }
    try {
      inputs.push({ name: f.name, bytes: new Uint8Array(await f.file.arrayBuffer()) });
    } catch {
      inputs.push({ name: f.name, bytes: null });
    }
  }
  return saveWorkflows(inputs);
}

export async function deleteWorkflow(file: WorkflowFile) {
  const parts = file.relativePath.split("\\");
  if (
    parts.length === 0 ||
    parts.some((part) => !part || part === "." || part === ".." || /[\\/:*?"<>|\x00-\x1f]/.test(part)) ||
    !/\.json$/i.test(parts[parts.length - 1])
  ) {
    throw new Error("Invalid workflow path");
  }
  const path = `${workflowsRoot()}\\${parts.join("\\")}`;
  const info = await fs.lstat(path);
  if (info.isSymbolicLink() || !info.isFile()) throw new Error("Invalid workflow path");
  await fs.unlink(path);
  await scanWorkflows();
}

export interface UseWorkflowResult {
  ok: boolean;
  error?: string;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitForReady(timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (status() === "ready") return true;
    if (status() === "error") return false;
    await sleep(250);
  }
  return status() === "ready";
}

/** The in-page call ComfyUI's frontend exposes to load a workflow onto its canvas. */
function loadScript(jsonText: string): string {
  return `(async () => {
  const app = window.app || (window.comfyAPI && window.comfyAPI.app && window.comfyAPI.app.app);
  if (!app || typeof app.loadGraphData !== "function") return { ok: false };
  try {
    await app.loadGraphData(${jsonText});
    if (typeof app.fitView === "function") app.fitView();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
})()`;
}

/** Loads a saved workflow onto the ComfyUI canvas, starting ComfyUI first when it is off. */
export async function useWorkflow(file: WorkflowFile): Promise<UseWorkflowResult> {
  let data: unknown;
  try {
    data = JSON.parse(await fs.readFile(file.path, "utf8"));
  } catch {
    return { ok: false, error: t("errors.workflowNotValid") };
  }

  if (status() !== "ready") {
    if (!comfyDir().trim()) {
      return { ok: false, error: t("errors.workflowChooseDir") };
    }
    start();
    if (!(await waitForReady(180000))) {
      return { ok: false, error: t("errors.workflowNotReady") };
    }
  }

  const web = getWebView();
  if (!web) return { ok: false, error: t("errors.workflowCanvasNotReady") };

  const jsonText = JSON.stringify(data)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

  const canEvaluate = await WebView.evaluateAvailable().catch(() => false);
  if (canEvaluate) {
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      try {
        const { value } = await web.evaluate(loadScript(jsonText), { timeout: 20000 });
        const result = value as { ok?: boolean; error?: string } | null;
        if (result?.ok) return { ok: true };
        if (result?.error) return { ok: false, error: result.error };
      } catch {
        // page still loading or app not ready yet
      }
      await sleep(500);
    }
    return { ok: false, error: t("errors.workflowCanvasRejected") };
  }

  // No `evaluate` on this platform: inject a self-retrying loader instead.
  web.injectJavaScript(`(function () {
  const data = ${jsonText};
  let tries = 0;
  const timer = setInterval(function () {
    const app = window.app || (window.comfyAPI && window.comfyAPI.app && window.comfyAPI.app.app);
    if (app && typeof app.loadGraphData === "function") {
      clearInterval(timer);
      try { app.loadGraphData(data); } catch (e) {}
    } else if (++tries > 240) {
      clearInterval(timer);
    }
  }, 250);
})();`);
  return { ok: true };
}

export interface WorkflowDetail {
  name: string;
  size: number;
  nodes: number | null;
  text: string;
}

/** Reads a workflow for the viewer; long JSON is cut so the panel stays light. */
export async function readWorkflow(file: WorkflowFile): Promise<WorkflowDetail> {
  const raw = await fs.readFile(file.path, "utf8");
  let nodes: number | null = null;
  let text = raw;
  try {
    const data = JSON.parse(raw) as { nodes?: unknown };
    if (Array.isArray(data.nodes)) nodes = data.nodes.length;
    text = JSON.stringify(data, null, 2);
  } catch {
    // Not JSON after all: show the raw text verbatim.
  }
  const cut = text.length > 12000;
  if (cut) text = text.slice(0, 12000) + "\n…";
  return { name: file.name, size: file.size, nodes, text };
}
