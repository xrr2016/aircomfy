import fs from "fs/promises";
import { run } from "process";
import { signal } from "nsh";
import { t } from "nsh/i18n";
import { cmdWithEnv } from "./process";

export type PackageVariant = "nvidia" | "nvidia-cu126" | "nvidia-arm64" | "amd" | "intel";

const RELEASE = "https://github.com/Comfy-Org/ComfyUI/releases/latest/download";

export const PACKAGE_URLS: Record<PackageVariant, string> = {
  nvidia: `${RELEASE}/ComfyUI_windows_portable_nvidia.7z`,
  "nvidia-cu126": `${RELEASE}/ComfyUI_windows_portable_nvidia_cu126.7z`,
  "nvidia-arm64": `${RELEASE}/ComfyUI_windows_portable_nvidia_arm64.7z`,
  amd: `${RELEASE}/ComfyUI_windows_portable_amd.7z`,
  intel: `${RELEASE}/ComfyUI_windows_portable_intel.7z`,
};

export const PACKAGE_LABELS: Record<PackageVariant, string> = {
  nvidia: "NVIDIA",
  "nvidia-cu126": "NVIDIA (CUDA 12.6)",
  "nvidia-arm64": "NVIDIA ARM64",
  amd: "AMD",
  intel: "Intel",
};

export interface GpuInfo {
  name: string;
  architecture: string;
  variant: PackageVariant;
  userProfile: string;
}

export const gpuInfo = signal<GpuInfo | null>(null);
export const gpuDetecting = signal(false);

/** Which portable package a GPU name needs. Pascal (GTX 10xx) and older are
 *  dropped by CUDA 13 and need the CUDA 12.6 build; RTX and GTX 16xx are modern. */
export function pickVariant(gpuName: string, architecture = ""): PackageVariant {
  if (architecture.toUpperCase().includes("ARM64")) return "nvidia-arm64";
  const gpu = gpuName.toLowerCase();
  if (gpu.includes("nvidia")) {
    return /rtx|gtx 16/.test(gpu) ? "nvidia" : "nvidia-cu126";
  }
  if (gpu.includes("amd") || gpu.includes("radeon")) return "amd";
  if (gpu.includes("intel")) return "intel";
  return "nvidia";
}

const GPU_QUERY =
  "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;" +
  '$gpus = (Get-CimInstance Win32_VideoController | Select-Object -First 3 -ExpandProperty Name) -join "`n";' +
  'Write-Output "$gpus`n$env:PROCESSOR_ARCHITECTURE`n$env:USERPROFILE"';

/** Asks Windows for the GPU names and architecture, and picks the package. */
export async function detectGpu(): Promise<GpuInfo | null> {
  gpuDetecting.set(true);
  try {
    const result = await run("powershell.exe", ["-NoProfile", "-Command", GPU_QUERY], {
      timeoutMs: 30000,
    });
    const lines = result.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const architecture = lines.find((line) => /x86|arm|amd64/i.test(line)) ?? "";
    const user = lines.find((line) => /^[A-Za-z]:\\/.test(line)) ?? "";
    // The discrete GPU leads the list; a machine with several picks NVIDIA first.
    const gpuName = lines.find((line) => !/^(x86|arm|amd64)/i.test(line) && line !== user) ?? "";
    const info: GpuInfo = {
      name: gpuName,
      architecture,
      variant: pickVariant(gpuName, architecture),
      userProfile: user,
    };
    gpuInfo.set(info);
    return info;
  } catch {
    return null;
  } finally {
    gpuDetecting.set(false);
  }
}

export type InstallStage = "download" | "extract" | "done";

export const installState = signal<{ stage: InstallStage; megaBytes: number } | null>(null);
export const installError = signal("");

/** Downloads the portable package into `targetDir`, extracts it and returns
 *  the ComfyUI folder it creates (the dir the app's ComfyUI folder is). */
export async function installComfyUI(variant: PackageVariant, targetDir: string): Promise<string> {
  installError.set("");
  installState.set({ stage: "download", megaBytes: 0 });
  await fs.mkdir(targetDir, { recursive: true });
  const archive = `${targetDir}\\ComfyUI_portable.7z`;
  try {
    const downloading = run(
      "cmd.exe",
      cmdWithEnv(["curl", "-L", "--fail", "-o", archive, PACKAGE_URLS[variant]]),
      { timeoutMs: 60 * 60 * 1000 },
    );
    const poll = setInterval(() => {
      void fs
        .stat(archive)
        .then((s) => installState.set({ stage: "download", megaBytes: Math.round(s.size / 1048576) }))
        .catch(() => {});
    }, 500);
    const download = await downloading;
    clearInterval(poll);
    if (download.code !== 0) {
    throw new Error((download.stderr || download.stdout || t("errors.downloadFailed")).trim());
    }
    installState.set({ stage: "extract", megaBytes: 0 });
    await extract(archive, targetDir);
    await fs.unlink(archive).catch(() => {});
    const dir = await findComfyDir(targetDir);
    installState.set({ stage: "done", megaBytes: 0 });
    return dir;
  } catch (e: any) {
    installState.set(null);
    throw new Error(e instanceof Error ? e.message : String(e));
  }
}

/** Extracts with the system tar; a 7-Zip console download is the fallback. */
async function extract(archive: string, targetDir: string): Promise<void> {
  const runTar = await run("cmd.exe", ["/c", "tar", "-xf", archive, "-C", targetDir], {
    timeoutMs: 60 * 60 * 1000,
  });
  if (runTar.code === 0) return;
  const sevenZip = `${targetDir}\\7zr.exe`;
  const fetch7Zip = await run(
    "cmd.exe",
    cmdWithEnv(["curl", "-L", "--fail", "-o", sevenZip, "https://www.7-zip.org/a/7zr.exe"]),
    { timeoutMs: 5 * 60 * 1000 },
  );
  if (fetch7Zip.code !== 0) {
    throw new Error((fetch7Zip.stderr || fetch7Zip.stdout || t("errors.fetch7ZipFailed")).trim());
  }
  const unpacked = await run(
    "cmd.exe",
    ["/c", sevenZip, "x", archive, `-o${targetDir}`, "-y"],
    { timeoutMs: 60 * 60 * 1000 },
  );
  if (unpacked.code !== 0) {
    throw new Error((unpacked.stderr || unpacked.stdout || t("errors.extractionFailed")).trim());
  }
}

/** The extracted portable folder that is a working ComfyUI, else a clear error. */
async function findComfyDir(targetDir: string): Promise<string> {
  const entries = await fs.readdir(targetDir, { withFileTypes: true });
  const candidates = entries
    .filter((entry) => entry.isDirectory() && /^ComfyUI_windows_portable/i.test(entry.name))
    .map((entry) => `${targetDir}\\${entry.name}`);
  for (const dir of candidates) {
    if (
      (await fs.exists(`${dir}\\python_embeded\\python.exe`)) &&
      (await fs.exists(`${dir}\\ComfyUI\\main.py`))
    ) {
      return dir;
    }
  }
    throw new Error(t("errors.archiveNoPortable"));
}
