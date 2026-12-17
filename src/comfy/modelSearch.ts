import { t } from "nsh/i18n";

export type ModelSource = "hf-mirror" | "modelscope" | "hf" | "gitcode" | "civitai";

export interface ModelHit {
  id: string;
  source: ModelSource;
  downloads: number;
  likes: number;
  size: number | null;
}

interface RepoFile {
  path: string;
  size: number;
}

const HOST: Record<ModelSource, string> = {
  "hf-mirror": "hf-mirror.com",
  modelscope: "www.modelscope.cn",
  hf: "huggingface.co",
  gitcode: "gitcode.com",
  civitai: "civitai.com",
};

const GITCODE_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0 Safari/537.36",
  "Accept": "application/json, text/plain, */*",
  "Referer": "https://ai.gitcode.com/",
  "x-platform": "web",
  "x-app-channel": "gitcode-fe",
};

const WEIGHT_EXTENSIONS = [
  ".safetensors",
  ".gguf",
  ".ckpt",
  ".pth",
  ".pt",
  ".bin",
  ".onnx",
  ".sft",
];

const ID_PATTERN = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/;

function safeId(value: unknown): string | null {
  return typeof value === "string" && ID_PATTERN.test(value) && !value.includes("..")
    ? value
    : null;
}

function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function sizeOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function isWeightFile(path: string): boolean {
  const lower = path.toLowerCase();
  return WEIGHT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function isSafePath(path: unknown): path is string {
  if (typeof path !== "string" || !path || path.includes("\\")) return false;
  return path.split("/").every((part) => part && part !== "." && part !== "..");
}

function largestWeight(files: RepoFile[]): RepoFile {
  const weights = files.filter(
    (file) => file.size > 0 && isSafePath(file.path) && isWeightFile(file.path),
  );
  if (!weights.length) throw new Error(NO_WEIGHT_FILE);
  return weights.reduce((best, file) => (file.size > best.size ? file : best));
}

export const NO_WEIGHT_FILE = "No weight file in this repository";

async function getJson(url: string, headers?: Record<string, string>): Promise<any> {
  const res = await fetch(url, { headers: headers as any });
  if (!res.ok) throw new Error(`Request failed with ${res.status}`);
  return res.json();
}

export async function searchModels(source: ModelSource, query: string): Promise<ModelHit[]> {
  if (source === "gitcode") return gitcodeSearch(query);
  if (source === "civitai") return civitaiSearch(query);
  if (source === "modelscope") {
    const url = `https://${HOST.modelscope}/openapi/v1/models?search=${encodeURIComponent(query)}&page_size=20&page_number=1`;
    const data = await getJson(url);
    const models = (data?.data?.models ?? []) as Record<string, unknown>[];
    return models.flatMap((model) => {
      const id = safeId(model.id);
      if (!id) return [];
      return [{
        id,
        source,
        downloads: numberOrZero(model.downloads),
        likes: numberOrZero(model.likes),
        size: sizeOrNull(model.file_size),
      }];
    });
  }

  const url = `https://${HOST[source]}/api/models?search=${encodeURIComponent(query)}&limit=20`;
  const data = await getJson(url);
  const models = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  return models.flatMap((model) => {
    const id = safeId(model.id ?? model.modelId);
    if (!id) return [];
    return [{
      id,
      source,
      downloads: numberOrZero(model.downloads),
      likes: numberOrZero(model.likes),
      size: null,
    }];
  });
}

/** Civitai's model page: its id is the numeric model id. */
async function civitaiSearch(query: string): Promise<ModelHit[]> {
  const url = `https://${HOST.civitai}/api/v1/models?limit=20&query=${encodeURIComponent(query)}`;
  const data = await getJson(url);
  const items = (data?.items ?? []) as Record<string, unknown>[];
  return items.flatMap((item) => {
    const id = typeof item.id === "number" && item.id > 0 ? String(item.id) : null;
    if (!id) return [];
    const stats = (item.stats ?? {}) as Record<string, unknown>;
    return [{
      id,
      source: "civitai" as const,
      downloads: numberOrZero(stats.downloadCount),
      likes: numberOrZero(stats.thumbsUpCount),
      size: null,
    }];
  });
}

/** The download link of the latest version's largest weight file of a Civitai model. */
async function civitaiDownloadUrl(id: string): Promise<string> {
  const data = await getJson(`https://${HOST.civitai}/api/v1/models/${encodeURIComponent(id)}`);
  const versions = (data?.modelVersions ?? []) as Record<string, unknown>[];
  const files = (versions[0]?.files ?? []) as Record<string, unknown>[];
  const weights = files.filter(
    (file) => typeof file.name === "string" && isWeightFile(file.name),
  );
  if (!weights.length) throw new Error(NO_WEIGHT_FILE);
  const best = weights.reduce((a, b) => (numberOrZero(b.sizeKB) > numberOrZero(a.sizeKB) ? b : a));
  if (typeof best.downloadUrl !== "string" || !best.downloadUrl) {
    throw new Error("No download link");
  }
  return best.downloadUrl;
}

async function gitcodeSearch(query: string): Promise<ModelHit[]> {
  const url =
    `https://web-api.gitcode.com/api/v1/agg/index` +
    `?channel_id=6598b751122c755362e9fcce&sub_channel_id&sort=all&repo_type=-1` +
    `&m_code=recommendList&d_code=projects&page=1&per_page=20&keyword=${encodeURIComponent(query)}`;
  const data = await getJson(url, GITCODE_HEADERS);
  const content = (data?.content ?? []) as Record<string, unknown>[];
  return content.flatMap((item) => {
    const urlStr = typeof item.url === "string" ? item.url : null;
    const id = urlStr?.replace(/^https?:\/\/gitcode\.com\//, "");
    if (!id || !safeId(id)) return [];
    return [{
      id,
      source: "gitcode" as const,
      downloads: numberOrZero(item.download_count),
      likes: numberOrZero(item.star_count),
      size: null,
    }];
  });
}

async function huggingFaceFiles(hit: ModelHit): Promise<RepoFile[]> {
  const url = `https://${HOST[hit.source]}/api/models/${hit.id}/tree/main?recursive=true&expand=false&limit=1000`;
  const data = await getJson(url);
  const files = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  return files.flatMap((file) => {
    const path = isSafePath(file.path) ? file.path : null;
    if (!path || file.type === "directory") return [];
    const lfs = file.lfs as { size?: unknown } | undefined;
    return [{ path, size: numberOrZero(file.size ?? lfs?.size) }];
  });
}

async function modelScopeFiles(id: string): Promise<RepoFile[]> {
  const url = `https://${HOST.modelscope}/api/v1/models/${id}/repo/files?Revision=master&Recursive=True`;
  const data = await getJson(url);
  const files = (data?.Data?.Files ?? []) as Record<string, unknown>[];
  return files.flatMap((file) => {
    const path = isSafePath(file.Path) ? file.Path : null;
    if (!path) return [];
    return [{ path, size: numberOrZero(file.Size) }];
  });
}

async function gitcodeFiles(id: string): Promise<RepoFile[]> {
  const enc = encodeURIComponent(id).replace(/%2F/g, "%252F");
  const url = `https://gitcode.com/api/v5/repos/${enc}/git/trees/main?recursive=1`;
  const data = await getJson(url, GITCODE_HEADERS);
  const tree = (data?.tree ?? []) as Record<string, unknown>[];
  return tree.flatMap((entry) => {
    const path = isSafePath(entry.path) ? entry.path : null;
    if (!path || entry.type === "tree") return [];
    return [{ path, size: 0 }];
  });
}

export function modelPageUrl(hit: ModelHit): string {
  if (hit.source === "gitcode") return `https://gitcode.com/${hit.id}`;
  if (hit.source === "civitai") return `https://${HOST.civitai}/models/${hit.id}`;
  return hit.source === "modelscope"
    ? `https://${HOST.modelscope}/models/${hit.id}`
    : "https://huggingface.co/" + hit.id;
}

export async function weightDownloadUrl(hit: ModelHit): Promise<string> {
  if (hit.source === "gitcode") {
    const files = await gitcodeFiles(hit.id);
    const weightFile = largestWeight(files);
    return gitcodeLfsBatch(hit.id, weightFile.path);
  }
  if (hit.source === "civitai") return civitaiDownloadUrl(hit.id);

  const files = hit.source === "modelscope"
    ? await modelScopeFiles(hit.id)
    : await huggingFaceFiles(hit);
  const file = largestWeight(files);
  const path = encodePath(file.path);
  return hit.source === "modelscope"
    ? `https://${HOST.modelscope}/models/${hit.id}/resolve/master/${path}`
    : `https://${HOST[hit.source]}/${hit.id}/resolve/main/${path}`;
}

async function gitcodeLfsBatch(id: string, path: string): Promise<string> {
  const url = `https://gitcode.com/${encodeURIComponent(id).replace(/%2F/g, "%252F")}/git-lfs/objects/batch`;
  const body = JSON.stringify({
    operation: "download",
    objects: [{ oid: path, size: 1 }],
    trans: ["basic"],
  });
  const res = await fetch(url, {
    method: "POST",
    headers: {
      ...GITCODE_HEADERS,
      "Content-Type": "application/vnd.git-lfs+json",
      "Accept": "application/vnd.git-lfs+json",
    },
    body,
  });
  if (!res.ok) throw new Error(`LFS batch failed with ${res.status}`);
  const data = await res.json();
  const download = data?.objects?.[0]?.actions?.download?.href;
  if (typeof download !== "string" || !download) throw new Error("No LFS download link");
  return download;
}

export function formatCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}

export function formatBytes(value: number): string {
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB`;
  if (value >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(0)} MB`;
  return `${(value / 1024).toFixed(0)} KB`;
}

export function hitMetadata(hit: ModelHit): string {
  const parts = [
    t("models.metaDownloads", { count: formatCount(hit.downloads) }),
    t("models.metaLikes", { count: formatCount(hit.likes) }),
  ];
  if (hit.size !== null) parts.push(formatBytes(hit.size));
  return parts.join(" · ");
}
