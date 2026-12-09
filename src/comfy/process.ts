import { signal } from "nsh";
import process from "process";
import type { ChildProcess, ExitResult } from "process";

export type ComfyStatus = "idle" | "starting" | "ready" | "stopping" | "stopped" | "error";

export const DEFAULT_COMFY_DIR = "D:\\Programs\\ComfyUI_windows_portable";
export const DEFAULT_PORT = 8188;

export const status = signal<ComfyStatus>("idle");
export const lines = signal<string[]>([]);
export const webSrc = signal("about:blank");
export const queueRunning = signal(false);
export const queueProgress = signal<number | null>(null);
export const queueLabel = signal("");

let child: ChildProcess | null = null;
let poll: ReturnType<typeof setInterval> | null = null;
let ws: { close(): void } | null = null;

export const comfyDir = signal(DEFAULT_COMFY_DIR);
export const port = signal(DEFAULT_PORT);

export const serverUrl = () => `http://127.0.0.1:${port()}`;
export const serverWsUrl = () => `ws://127.0.0.1:${port()}/ws?clientId=aircomfy-launcher`;

export const launchArgs = () => [
  "-s",
  "ComfyUI\\main.py",
  "--windows-standalone-build",
  "--disable-auto-launch",
  "--port",
  String(port()),
];

export const pythonPath = () => `${comfyDir()}\\python_embeded\\python.exe`;

export function log(line: string) {
  lines.update((ls) => [...ls.slice(-299), line]);
}

let pollTimer: ReturnType<typeof setInterval> | null = null;

function stopPoll() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function probe() {
  try {
    const res = await fetch(serverUrl());
    if (res.ok) {
      stopPoll();
      status.set("ready");
      webSrc.set(serverUrl());
      listenQueue();
    }
  } catch {
    // not up yet
  }
}

async function listenQueue() {
  if (ws) return;
  try {
    const mod = await import("websocket");
    const conn = await mod.connect(serverWsUrl());
    ws = conn;
    void (async () => {
      try {
        for (;;) {
          const msg = await conn.read();
          if (msg === null) break;
          const text = typeof msg === "string" ? msg : new TextDecoder().decode(msg);
          try {
            const data = JSON.parse(text) as {
              type?: string;
              data?: { value?: number; max?: number; prompt_id?: string; nodes?: Record<string, unknown> };
            };
            if (data.type === "status" && data.data) {
              const pending = (data.data as { status?: { exec_info?: { queue_remaining?: number } } }).status?.exec_info?.queue_remaining ?? 0;
              queueRunning.set(pending > 0);
              queueLabel.set(pending > 0 ? `队列 ${pending}` : "");
            } else if (data.type === "progress" && data.data) {
              const d = data.data as { value?: number; max?: number };
              if (typeof d.value === "number" && typeof d.max === "number" && d.max > 0) {
                queueProgress.set(d.value / d.max);
                queueRunning.set(true);
              }
            } else if (data.type === "execution_success" || data.type === "execution_error" || data.type === "execution_interrupted") {
              queueRunning.set(false);
              queueProgress.set(null);
              queueLabel.set("");
            }
          } catch {
            // binary or non-JSON frame
          }
        }
      } catch {
        // socket closed
      }
      ws = null;
      queueRunning.set(false);
      queueProgress.set(null);
    })();
  } catch {
    ws = null;
  }
}

export async function start() {
  if (child) return;
  webSrc.set("about:blank");
  status.set("starting");
  log(`$ .\\python_embeded\\python.exe ${launchArgs().join(" ")}`);
  try {
    // NSH 0.8.1 Windows defect: the session's FIRST child process exits
    // silently with code 1 and no output. Warm up with one throwaway child.
    const warm = await process.run(pythonPath(), ["--version"], { cwd: comfyDir(), timeoutMs: 10000 });
    console.log(`[comfy] warmup: code=${warm.code} ${JSON.stringify(warm.stdout)}`);
    child = process.spawn(pythonPath(), launchArgs(), {
      cwd: comfyDir(),
      lines: true,
    });
    child.on("stdout", (line: string) => log(line));
    child.on("stderr", (line: string) => log(line));
    child.on("exit", (e: ExitResult) => {
      log(`[exit] code=${e.code} signal=${e.signal}${e.error ? ` error=${e.error}` : ""}`);
      stopPoll();
      child = null;
      status.set("stopped");
      webSrc.set("about:blank");
      queueRunning.set(false);
      queueProgress.set(null);
      queueLabel.set("");
    });
    pollTimer = setInterval(probe, 500);
    void probe();
  } catch (e: any) {
    log(`[spawn error] ${e?.message ?? String(e)}`);
    console.log(`[comfy] spawn threw: ${e?.message ?? String(e)} code=${e?.code ?? ""}`);
    status.set("error");
    child = null;
  }
}

export function stop() {
  if (!child) return;
  status.set("stopping");
  child.kill();
}

export const canStart = () =>
  status() === "idle" || status() === "stopped" || status() === "error";
export const canStop = () =>
  status() === "starting" || status() === "ready" || status() === "stopping";

export function applySettings(dir: string, portValue: number) {
  comfyDir.set(dir);
  port.set(portValue);
}
