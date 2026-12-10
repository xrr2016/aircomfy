import fs from "fs/promises";
import { fileURLToPath } from "url";
import { Picker, signal } from "nsh";
import { comfyDir } from "./process";

export interface WorkflowFile {
  name: string;
  size: number;
  mtimeMs: number;
  path: string;
}

export const workflows = signal<WorkflowFile[]>([]);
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

export async function scanWorkflows() {
  wfScanning.set(true);
  wfError.set("");
  try {
    const root = workflowsRoot();
    const entries = await fs.readdir(root, { withFileTypes: true });
    const files: WorkflowFile[] = [];
    for (const e of entries) {
      if (e.isDirectory() || !/\.json$/i.test(e.name) || e.name.startsWith(".")) continue;
      const path = `${root}\\${e.name}`;
      const s = await fs.stat(path);
      files.push({ name: e.name, size: s.size, mtimeMs: s.mtimeMs, path });
    }
    files.sort((a, b) => b.mtimeMs - a.mtimeMs);
    workflows.set(files);
  } catch (e: any) {
    wfError.set(e?.code === "ENOENT" ? "workflows 目录不存在" : String(e?.message ?? e));
    workflows.set([]);
  }
  wfScanning.set(false);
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
  if (nonAscii) wfError.set("请传入没有中文路径的工作流文件");
  else if (invalid > 0) wfError.set(`${invalid} 个文件不是有效的 JSON`);
  return imported;
}

/** Opens the system picker and copies the chosen workflows into ComfyUI's folder. */
export async function importWorkflows(): Promise<number> {
  const picked = await Picker.pickFiles({
    multiple: true,
    filters: [{ name: "ComfyUI workflow", extensions: ["json"] }],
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

export async function deleteWorkflow(name: string) {
  await fs.unlink(`${workflowsRoot()}\\${name}`);
  await scanWorkflows();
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
