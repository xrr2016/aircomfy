export type ModelSource = "hf-mirror" | "modelscope" | "hf";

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

async function getJson(url: string): Promise<any> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed with ${res.status}`);
  return res.json();
}

export async function searchModels(source: ModelSource, query: string): Promise<ModelHit[]> {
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

export function modelPageUrl(hit: ModelHit): string {
  return hit.source === "modelscope"
    ? `https://${HOST.modelscope}/models/${hit.id}`
    : "https://huggingface.co/" + hit.id;
}

export async function weightDownloadUrl(hit: ModelHit): Promise<string> {
  const files = hit.source === "modelscope"
    ? await modelScopeFiles(hit.id)
    : await huggingFaceFiles(hit);
  const file = largestWeight(files);
  const path = encodePath(file.path);
  return hit.source === "modelscope"
    ? `https://${HOST.modelscope}/models/${hit.id}/resolve/master/${path}`
    : `https://${HOST[hit.source]}/${hit.id}/resolve/main/${path}`;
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
  const parts = [`${formatCount(hit.downloads)} downloads`, `${formatCount(hit.likes)} likes`];
  if (hit.size !== null) parts.push(formatBytes(hit.size));
  return parts.join(" · ");
}
