import fs from "fs/promises";
import { Picker, signal } from "nsh";
import { t } from "nsh/i18n";
import { run } from "process";
import { cmdWithEnv, comfyDir, pythonPath, serverUrl, status } from "./process";
import { workflowsRoot } from "./workflows";

export type NodeSource = "github" | "zip" | "git" | "local";

export interface Node {
  name: string;
  path: string;
  size: number;
  fileCount: number;
  mtimeMs: number;
  source: NodeSource;
  disabled: boolean;
  /** Tag or short commit of a git checkout; null for non-git plugins. */
  version: string | null;
  /** The plugin's repository page; null when no origin is known. */
  url: string | null;
}

export const nodes = signal<Node[]>([]);
export const nodesScanning = signal(false);
// The custom_nodes root the current list came from. Lets the Plugins dialog skip
// a redundant re-scan when it opens but still rescan after the ComfyUI dir changes.
export const nodesScannedRoot = signal("");
export const nodeWorking = signal(false);
export const nodeWorkLabel = signal("");
export const nodeError = signal("");

const MAX_LOCAL_ZIP_BYTES = 128 * 1024 * 1024;
// nsh's fs.writeFile rejects any single write over 8 MiB, so larger archives
// are written as parts and joined with cmd's binary copy.
const ZIP_WRITE_CHUNK = 7 * 1024 * 1024;
const SKIP_DIRS = new Set([".git", "__pycache__", "node_modules", ".aircomfy-tmp"]);

const SHORT_REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:@[A-Za-z0-9._-]+)?$/;
const GITHUB_URL = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/([A-Za-z0-9._-]+))?\/?$/i;

export function normalizeGitHubRepo(value: string): string | null {
  const source = value.trim();
  if (SHORT_REPO.test(source)) return source;
  const match = GITHUB_URL.exec(source);
  if (!match) return null;
  return `${match[1]}/${match[2]}${match[3] ? `@${match[3]}` : ""}`;
}

export const nodesRoot = () => `${comfyDir()}\\ComfyUI\\custom_nodes`;

const INSTALLER = String.raw`
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

MAX_REMOTE_ZIP_BYTES = 128 * 1024 * 1024
MAX_TOTAL_BYTES = 256 * 1024 * 1024
MAX_ENTRIES = 20000
USER_AGENT = "AirComfy/1.1 node installer"

def fail(message):
    sys.stderr.write(message.strip() + "\n")
    raise SystemExit(1)

def safe_name(value):
    name = os.path.basename(value.replace("\\", "/")).strip()
    if name.lower().endswith(".zip"):
        name = name[:-4]
    if (
        not name
        or name in (".", "..")
        or name.startswith(".")
        or name.endswith(".")
        or name.endswith(" ")
        or re.search(r'[<>:"/\\|?*\x00-\x1f]', name)
    ):
        fail("The node name is not safe to use as a folder.")
    stem = name.split(".", 1)[0].upper()
    if re.fullmatch(r"(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])", stem):
        fail("The node name is reserved on Windows.")
    return name

def parse_source(value):
    value = value.strip()
    match = re.fullmatch(r"([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:@([A-Za-z0-9._-]+))?", value)
    if not match:
        fail("Enter owner/repo or a GitHub URL.")
    owner, repo, branch = match.group(1), match.group(2), match.group(3)
    if repo.lower().endswith(".git"):
        repo = repo[:-4]
    if owner in (".", "..") or repo in (".", "..") or not re.fullmatch(r"[A-Za-z0-9_.-]+", repo):
        fail("Enter owner/repo or a GitHub URL.")
    return owner, repo, branch

def download(owner, repo, branch):
    branches = [branch] if branch else ["main", "master"]
    last = None
    for candidate in branches:
        url = "https://codeload.github.com/%s/%s/zip/refs/heads/%s" % (
            owner,
            repo,
            urllib.parse.quote(candidate, safe=""),
        )
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=60) as response:
                data = response.read(MAX_REMOTE_ZIP_BYTES + 1)
            if len(data) > MAX_REMOTE_ZIP_BYTES:
                fail("The repository archive is too large.")
            return data, candidate
        except urllib.error.HTTPError as error:
            last = "GitHub returned %s for %s/%s@%s." % (error.code, owner, repo, candidate)
            if error.code not in (404, 422) or branch:
                break
        except urllib.error.URLError as error:
            last = "Could not download the repository: %s" % error.reason
            break
    fail(last or "Could not download the repository.")

def file_infos(archive):
    infos = [info for info in archive.infolist() if not info.is_dir()]
    if len(infos) > MAX_ENTRIES or sum(info.file_size for info in infos) > MAX_TOTAL_BYTES:
        fail("The node archive is too large.")
    return infos

def strip_root(infos):
    names = [info.filename.replace("\\", "/") for info in infos]
    roots = set(name.split("/", 1)[0] for name in names if "/" in name)
    if len(roots) != 1:
        return None
    root = next(iter(roots))
    if root in (".", "..", "__MACOSX"):
        return None
    if all(name == root or name.startswith(root + "/") for name in names):
        return root
    return None

def relative_parts(name, root):
    if name.startswith("/") or "\\" in name or re.match(r"^[A-Za-z]:", name):
        fail("The node archive contains an unsafe path.")
    parts = name.replace("\\", "/").split("/")
    if any(part in ("", ".", "..") for part in parts):
        fail("The node archive contains an unsafe path.")
    if root:
        if parts[0] != root:
            return None
        parts = parts[1:]
    if not parts or any(
        part == "__MACOSX"
        or part == ".DS_Store"
        or (part.startswith(".") and part != ".aircomfy-plugin.json")
        for part in parts
    ):
        return None
    return parts

def extract(data, target, requested_name, source, reference, branch):
    if os.path.exists(target) or os.path.exists(target + ".disabled"):
        fail("A node named %s already exists." % os.path.basename(target))
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            infos = file_infos(archive)
            root = strip_root(infos)
            name = safe_name(requested_name or root or "node")
            target = os.path.join(os.path.dirname(target), name)
            if os.path.exists(target) or os.path.exists(target + ".disabled"):
                fail("A node named %s already exists." % name)
            temporary = target + ".aircomfy-tmp"
            shutil.rmtree(temporary, ignore_errors=True)
            os.makedirs(temporary, exist_ok=True)
            for info in infos:
                if stat.S_ISLNK(info.external_attr >> 16):
                    continue
                parts = relative_parts(info.filename, root)
                if parts is None:
                    continue
                destination = os.path.abspath(os.path.join(temporary, *parts))
                temporary_abs = os.path.abspath(temporary)
                if os.path.commonpath([temporary_abs, destination]) != temporary_abs:
                    fail("The node archive contains an unsafe path.")
                os.makedirs(os.path.dirname(destination), exist_ok=True)
                with archive.open(info) as reader, open(destination, "wb") as writer:
                    shutil.copyfileobj(reader, writer, 1024 * 1024)
            metadata = {"source": source, "reference": reference, "branch": branch, "installedAt": time.time()}
            with open(os.path.join(temporary, ".aircomfy-plugin.json"), "w", encoding="utf-8") as writer:
                json.dump(metadata, writer)
            os.rename(temporary, target)
    except SystemExit:
        shutil.rmtree(target + ".aircomfy-tmp", ignore_errors=True)
        raise
    except Exception as error:
        shutil.rmtree(target + ".aircomfy-tmp", ignore_errors=True)
        fail("Could not extract the node: %s" % error)
    return target, name

def install_requirements(target):
    requirements = os.path.join(target, "requirements.txt")
    if not os.path.exists(requirements):
        return
    try:
        result = subprocess.run(
            [sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "-r", requirements],
            cwd=target,
            capture_output=True,
            text=True,
            timeout=600,
        )
    except Exception as error:
        shutil.rmtree(target, ignore_errors=True)
        fail("Could not install Python dependencies: %s" % error)
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "pip failed").strip()[-3000:]
        shutil.rmtree(target, ignore_errors=True)
        fail("Could not install Python dependencies:\n%s" % detail)

def main():
    mode = sys.argv[1]
    root = sys.argv[-1]
    os.makedirs(root, exist_ok=True)
    if mode == "url":
        owner, repo, branch = parse_source(sys.argv[2])
        data, used_branch = download(owner, repo, branch)
        reference = "https://github.com/%s/%s" % (owner, repo)
        requested_name = repo
        source = "github"
    elif mode == "zip":
        with open(sys.argv[2], "rb") as reader:
            data = reader.read()
        requested_name = sys.argv[3]
        used_branch = None
        reference = requested_name
        source = "zip"
    else:
        fail("Unknown install mode.")
    target = os.path.join(root, safe_name(requested_name))
    target, name = extract(data, target, requested_name, source, reference, used_branch)
    install_requirements(target)
    print(json.dumps({"name": name, "source": source}))

main()
`;

function nodeMessage(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "ERR_ACCESS_DENIED") return t("errors.comfyDirUnavailable");
  const withMessage = error as { message?: unknown } | null;
  const text = typeof withMessage?.message === "string" ? withMessage.message : String(error);
  return text.length > 1200 ? `…${text.slice(-1200)}` : text;
}

async function summarize(dir: string, depth: number): Promise<{ size: number; files: number; mtimeMs: number }> {
  let size = 0;
  let files = 0;
  let mtimeMs = (await fs.stat(dir)).mtimeMs;
  if (depth > 8) return { size, files, mtimeMs };
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const path = `${dir}\\${entry.name}`;
    const stats = await fs.lstat(path);
    if (stats.isDirectory()) {
      const nested = await summarize(path, depth + 1);
      size += nested.size;
      files += nested.files;
      mtimeMs = Math.max(mtimeMs, nested.mtimeMs);
    } else if (stats.isFile()) {
      size += stats.size;
      files += 1;
      mtimeMs = Math.max(mtimeMs, stats.mtimeMs);
    }
  }
  return { size, files, mtimeMs };
}

/** A git checkout's version: the newest tag if any, else the short commit. */
async function gitVersion(dir: string): Promise<string | null> {
  const result = await git(dir, ["describe", "--tags", "--always"], 15000);
  return result.code === 0 ? firstLine(result.stdout) || null : null;
}

/** A plugin's repository page: GitHub-installed ones store their owner/repo, a git
 *  checkout reports its origin; other sources have no known home. */
async function nodeUrl(dir: string, source: NodeSource): Promise<string | null> {
  if (source === "github") {
    try {
      const metadata = JSON.parse(await fs.readFile(`${dir}\\.aircomfy-plugin.json`, "utf8")) as {
        reference?: unknown;
      };
      if (typeof metadata.reference === "string") {
        // A reference may pin a tag (`owner/repo@v1.2`), which is not part of the URL.
        const repo = metadata.reference.split("@")[0];
        if (SHORT_REPO.test(repo)) return `https://github.com/${repo}`;
      }
    } catch {}
  }
  if (source === "git") {
    const remote = await git(dir, ["remote", "get-url", "origin"], 15000);
    if (remote.code === 0) return normalizeRemote(firstLine(remote.stdout));
  }
  return null;
}

/** Turns git's remote forms into the https page a browser can open. */
function normalizeRemote(remote: string): string | null {
  if (!remote) return null;
  const scp = /^git@([^:]+):(.+?)(?:\.git)?$/.exec(remote);
  if (scp) return `https://${scp[1]}/${scp[2]}`;
  if (/^https?:\/\//.test(remote)) return remote;
  return null;
}

async function nodeSource(dir: string): Promise<NodeSource> {  try {
    const metadata = JSON.parse(await fs.readFile(`${dir}\\.aircomfy-plugin.json`, "utf8")) as { source?: unknown };
    if (metadata.source === "github" || metadata.source === "zip") return metadata.source;
  } catch {}
  if (await fs.exists(`${dir}\\.git\\config`).catch(() => false)) return "git";
  return "local";
}

export async function scanNodes() {
  const root = nodesRoot();
  nodesScanning.set(true);
  nodeError.set("");
  try {
    const entries = await fs.readdir(root, { withFileTypes: true });
    const dirs = entries.filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith(".") && !SKIP_DIRS.has(entry.name),
    );
    const found = await Promise.all(
      dirs.map(async (entry): Promise<Node> => {
        const path = `${root}\\${entry.name}`;
        const summary = await summarize(path, 0);
        const source = await nodeSource(path);
        return {
          name: entry.name,
          path,
          size: summary.size,
          fileCount: summary.files,
          mtimeMs: summary.mtimeMs,
          source,
          disabled: /\.disabled$/i.test(entry.name),
          version: source === "git" ? await gitVersion(path) : null,
          url: await nodeUrl(path, source),
        };
      }),
    );
    found.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    nodes.set(found);
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    nodeError.set(code === "ENOENT" ? t("errors.nodesMissing") : nodeMessage(error));
    nodes.set([]);
  } finally {
    // Record the attempt either way so the dialog doesn't keep re-scanning a
    // folder that isn't there; a dir change still moves the root and rescans.
    nodesScannedRoot.set(root);
    nodesScanning.set(false);
  }
}

async function writeArchive(path: string, bytes: Uint8Array): Promise<string[]> {
  if (bytes.byteLength <= ZIP_WRITE_CHUNK) {
    await fs.writeFile(path, bytes);
    return [];
  }
  const parts: string[] = [];
  for (let offset = 0, index = 0; offset < bytes.byteLength; index++, offset += ZIP_WRITE_CHUNK) {
    const part = `${path}.part${index}`;
    await fs.writeFile(part, bytes.subarray(offset, offset + ZIP_WRITE_CHUNK));
    parts.push(part);
  }
  // cmd's `copy /b a+b dest` only recognizes the `+` join when the names are
  // unquoted, so join by base name from the archive's own directory (the run's
  // cwd), which also keeps a spaced ComfyUI path out of the command.
  const base = path.split(/[\\/]/).pop()!;
  const sources = parts.map((part) => part.split(/[\\/]/).pop()!).join("+");
  const command = `copy /b ${sources} ${base}`;
  const result = await run("cmd.exe", ["/c", command], { cwd: comfyDir(), timeoutMs: 120000 });
  if (result.code !== 0) {
    throw new Error((result.stderr || result.stdout || t("errors.assembleZipFailed")).trim());
  }
  return parts;
}

async function runInstaller(mode: "url" | "zip", value: string, bytes?: Uint8Array): Promise<string> {
  if (!(await fs.exists(pythonPath()))) {
    throw new Error(t("errors.embeddedPythonMissing"));
  }
  await fs.mkdir(nodesRoot(), { recursive: true });
  const script = `${comfyDir()}\\__aircomfy_node_installer.py`;
  const archive = `${comfyDir()}\\__aircomfy_node.zip`;
  let parts: string[] = [];
  try {
    await fs.writeFile(script, INSTALLER);
    if (bytes) parts = await writeArchive(archive, bytes);
    const python = pythonPath();
    const command = mode === "url"
      ? [python, script, mode, value, nodesRoot()]
      : [python, script, mode, archive, value, nodesRoot()];
    const result = await run("cmd.exe", cmdWithEnv(command), { cwd: comfyDir(), timeoutMs: 900000 });
    if (result.code !== 0) throw new Error((result.stderr || result.stdout || t("errors.installFailed")).trim());
    const lastLine = result.stdout.trim().split("\n").pop() ?? "";
    try {
      return (JSON.parse(lastLine) as { name?: string }).name ?? "";
    } catch {
      return "";
    }
  } finally {
    await fs.unlink(script).catch(() => {});
    await fs.unlink(archive).catch(() => {});
    for (const part of parts) await fs.unlink(part).catch(() => {});
  }
}

async function runWork<T>(label: string, work: () => Promise<T>): Promise<T | null> {
  if (nodeWorking()) return null;
  nodeWorkLabel.set(label);
  nodeWorking.set(true);
  nodeError.set("");
  try {
    const result = await work();
    await scanNodes();
    return result;
  } catch (error) {
    nodeError.set(nodeMessage(error));
    return null;
  } finally {
    nodeWorking.set(false);
    nodeWorkLabel.set("");
  }
}

export async function installNodeFromUrl(value: string): Promise<boolean> {
  const source = normalizeGitHubRepo(value);
  if (!source) {
    nodeError.set(t("errors.enterRepo"));
    return false;
  }
  return (await runWork(t("plugins.workingInstall"), () => runInstaller("url", source))) !== null;
}

export async function importNodeZip(): Promise<boolean> {
  return (await runWork(t("plugins.workingImport"), async () => {
    const picked = await Picker.pickFiles({
      multiple: false,
      filters: [{ name: t("plugins.pickerName"), extensions: ["zip"] }],
      maxSize: MAX_LOCAL_ZIP_BYTES,
    });
    if (picked.length === 0) return "";
    const file = picked[0];
    if (file.status === "tooLarge" || file.size > MAX_LOCAL_ZIP_BYTES) {
      throw new Error(t("errors.zipTooLarge"));
    }
    if (!file.file || file.status !== "read" || !/\.zip$/i.test(file.name)) {
      throw new Error(t("errors.chooseZip"));
    }
    const bytes = new Uint8Array(await file.file.arrayBuffer());
    if (bytes.byteLength > MAX_LOCAL_ZIP_BYTES) throw new Error(t("errors.zipTooLarge"));
    return runInstaller("zip", file.name, bytes);
  })) !== null;
}

function checkedNodePath(name: string): string {
  if (!name || name.startsWith(".") || name.includes("..") || /[\\/:*?"<>|\x00-\x1f]/.test(name)) {
    throw new Error(t("errors.invalidNodeName"));
  }
  return `${nodesRoot()}\\${name}`;
}

async function removeTree(dir: string) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const path = `${dir}\\${entry.name}`;
    const stats = await fs.lstat(path);
    if (stats.isDirectory()) await removeTree(path);
    else await fs.unlink(path);
  }
  await fs.rmdir(dir);
}

export async function deleteNode(name: string): Promise<boolean> {
  return (await runWork(t("plugins.workingDelete"), async () => {
    await removeTree(checkedNodePath(name));
    return true;
  })) !== null;
}

export type NodeUpdateState = "up-to-date" | "update-available" | "updated" | "not-git" | "error";

export interface NodeUpdateResult {
  state: NodeUpdateState;
  message?: string;
}

function firstLine(text: string): string {
  return text.trim().split("\n")[0].trim().slice(0, 400);
}

async function git(dir: string, args: string[], timeoutMs = 120000) {
  return run("cmd.exe", cmdWithEnv(["git", "-C", dir, ...args], { GIT_TERMINAL_PROMPT: "0" }), {
    cwd: dir,
    timeoutMs,
  });
}

/** How many commits the local checkout is behind its upstream (`HEAD..@{u}`). */
async function commitsBehind(dir: string): Promise<number | null> {
  const behind = await git(dir, ["rev-list", "--count", "HEAD..@{u}"]);
  if (behind.code !== 0) return null;
  const count = Number.parseInt(behind.stdout.trim(), 10);
  return Number.isFinite(count) ? count : null;
}

/** Fetches a node's git remote and reports whether an update is available. */
export async function checkNodeUpdate(name: string): Promise<NodeUpdateResult> {
  let dir: string;
  try {
    dir = checkedNodePath(name);
  } catch {
    return { state: "error", message: t("errors.invalidNodeName") };
  }
  if (!(await fs.exists(`${dir}\\.git`))) {
    return { state: "not-git", message: t("errors.notGitCheckout") };
  }
  const fetch = await git(dir, ["fetch", "--quiet", "--prune"]);
  if (fetch.code !== 0) return { state: "error", message: firstLine(fetch.stderr || fetch.stdout) || t("errors.fetchFailed") };
  const behind = await commitsBehind(dir);
  if (behind === null) return { state: "error", message: t("errors.noUpstream") };
  return behind > 0 ? { state: "update-available", message: t("errors.newCommits", { count: behind }) } : { state: "up-to-date" };
}

/** Pulls the node's upstream when it is behind; a fast-forward only, never clobbers local edits. */
export async function updateNode(name: string): Promise<NodeUpdateResult> {
  const check = await checkNodeUpdate(name);
  if (check.state !== "update-available") return check;
  let dir: string;
  try {
    dir = checkedNodePath(name);
  } catch {
    return { state: "error", message: t("errors.invalidNodeName") };
  }
  const pull = await git(dir, ["merge", "--ff-only", "@{u}"], 300000);
  if (pull.code !== 0) return { state: "error", message: firstLine(pull.stderr || pull.stdout) || t("errors.updateFailed") };
  await scanNodes();
  return { state: "updated", message: t("plugins.updated") };
}

export interface MissingNodesReport {
  workflows: number;
  missing: string[];
  installed: string[];
  failed: string[];
  unknown: string[];
}

const NODE_MAP_URLS = [
  "https://raw.githubusercontent.com/ltdrdata/ComfyUI-Manager/main/extension-node-map.json",
  "https://cdn.jsdelivr.net/gh/ltdrdata/ComfyUI-Manager@main/extension-node-map.json",
];

type NodeMapEntry = [string[], { title_aux?: string }] | { nodes?: string[] };

async function fetchNodeMap(): Promise<Record<string, NodeMapEntry>> {
  let last: unknown = null;
  for (const url of NODE_MAP_URLS) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
      last = res.status;
    } catch (error) {
      last = error;
    }
  }
  throw new Error(t("errors.nodeRegistryFailed", { detail: String(last).slice(0, 200) }));
}

/** Every node class used by the saved workflows, in both UI (`type`) and API (`class_type`) shapes. */
async function workflowClasses(): Promise<{ files: number; classes: Set<string> }> {
  const root = workflowsRoot();
  const classes = new Set<string>();
  let files = 0;
  let entries: string[];
  try {
    entries = (await fs.readdir(root)).filter((name) => name.endsWith(".json"));
  } catch {
    return { files: 0, classes };
  }
  for (const name of entries) {
    try {
      const data = JSON.parse(await fs.readFile(`${root}\\${name}`, "utf8")) as {
        nodes?: unknown;
      };
      if (Array.isArray(data.nodes)) {
        for (const node of data.nodes) {
          const type = (node as { type?: unknown } | null)?.type;
          if (typeof type === "string" && type) classes.add(type);
        }
        files++;
      } else if (data.nodes && typeof data.nodes === "object") {
        for (const node of Object.values(data.nodes as Record<string, { class_type?: unknown }>)) {
          if (typeof node?.class_type === "string" && node.class_type) classes.add(node.class_type);
        }
        files++;
      }
    } catch {}
  }
  return { files, classes };
}

/** Classes the running server actually offers; null when ComfyUI isn't ready. */
async function availableClasses(): Promise<Set<string> | null> {
  if (status() !== "ready") return null;
  try {
    const res = await fetch(`${serverUrl()}/object_info`);
    if (!res.ok) return null;
    const data = await res.json();
    return new Set(Object.keys(data as Record<string, unknown>));
  } catch {
    return null;
  }
}

function mapRepoKey(repoUrl: string): string | null {
  const match = /github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/.exec(repoUrl);
  return match ? `${match[1]}/${match[2]}` : null;
}

const repoFolder = (repo: string) => repo.split("/")[1].toLowerCase();

/**
 * Scans the saved workflows for node classes that aren't available, maps them
 * to custom-node repos via ComfyUI-Manager's registry, and installs the repos.
 * With the server running, availability comes from /object_info; without it,
 * a class counts as missing only when its mapped repo isn't in custom_nodes.
 */
export async function installMissingNodes(): Promise<MissingNodesReport | null> {
  return runWork(t("plugins.workingMissing"), async () => {
    const { files, classes } = await workflowClasses();
    const report: MissingNodesReport = { workflows: files, missing: [], installed: [], failed: [], unknown: [] };
    if (files === 0 || classes.size === 0) return report;

    const [map, available] = await Promise.all([fetchNodeMap(), availableClasses()]);
    const have = new Set(
      (await fs.readdir(nodesRoot(), { withFileTypes: true }).catch(() => []))
        .map((entry) => entry.name.toLowerCase()),
    );

    const repos = new Set<string>();
    for (const cls of classes) {
      if (available?.has(cls)) continue;
      const mapped = classRepos(map, cls);
      if (available) {
        report.missing.push(cls);
        if (mapped.length === 0) {
          report.unknown.push(cls);
        } else if (!have.has(repoFolder(mapped[0]))) {
          repos.add(mapped[0]);
        }
      } else if (mapped.length > 0 && mapped.every((repo) => !have.has(repoFolder(repo)))) {
        report.missing.push(cls);
        repos.add(mapped[0]);
      }
    }

    for (const repo of repos) {
      try {
        await runInstaller("url", repo);
        report.installed.push(repo);
      } catch {
        report.failed.push(repo);
      }
    }
    return report;
  });
}

/** Repos in the registry that provide a class, best guess first.
 *  Registry entries are `[class names, {title_aux}]` (older shape: `{nodes}`). */
function classRepos(map: Record<string, NodeMapEntry>, cls: string): string[] {
  const hits: { repo: string; size: number }[] = [];
  for (const [repoUrl, info] of Object.entries(map)) {
    const nodes = Array.isArray(info) ? info[0] : info?.nodes;
    if (Array.isArray(nodes) && nodes.includes(cls)) {
      const repo = mapRepoKey(repoUrl);
      if (repo) hits.push({ repo, size: nodes.length });
    }
  }
  return hits.sort((a, b) => b.size - a.size).map((hit) => hit.repo);
}
