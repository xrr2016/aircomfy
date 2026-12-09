import fs from "fs/promises";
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

async function freePath(name: string): Promise<string> {
  const root = workflowsRoot();
  let candidate = name;
  let n = 1;
  while (await fs.exists(`${root}\\${candidate}`)) {
    candidate = `${name.replace(/\.json$/i, "")} (${n++}).json`;
  }
  return `${root}\\${candidate}`;
}

/** Opens the system picker and copies the chosen workflows into ComfyUI's folder. */
export async function importWorkflows(): Promise<number> {
  const picked = await Picker.pickFiles({
    multiple: true,
    filters: [{ name: "ComfyUI workflow", extensions: ["json"] }],
    maxSize: 8 * 1024 * 1024,
  });
  if (picked.length === 0) return 0;
  wfError.set("");
  await fs.mkdir(workflowsRoot(), { recursive: true });
  let imported = 0;
  let invalid = 0;
  for (const p of picked) {
    const name = safeName(p.name);
    if (!name || !p.file || p.status !== "read") {
      invalid++;
      continue;
    }
    try {
      const bytes = new Uint8Array(await p.file.arrayBuffer());
      JSON.parse(new TextDecoder().decode(bytes));
      await fs.writeFile(await freePath(name), bytes);
      imported++;
    } catch {
      invalid++;
    }
  }
  await scanWorkflows();
  if (invalid > 0) wfError.set(`${invalid} 个文件不是有效的 JSON`);
  return imported;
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
