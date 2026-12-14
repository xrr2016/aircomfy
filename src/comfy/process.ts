import { signal } from "nsh";
import { t } from "nsh/i18n";
import process from "process";
import type { ChildProcess, ExitResult } from "process";
import { connect as wsConnect } from "websocket";

export type ComfyStatus = "idle" | "starting" | "ready" | "stopping" | "stopped" | "error";

export const DEFAULT_PORT = 8188;

export const status = signal<ComfyStatus>("idle");
export const lines = signal<string[]>([]);
export const webSrc = signal("about:blank");
export const queueRunning = signal(false);
export const queueProgress = signal<number | null>(null);
export const queueLabel = signal("");

let child: ChildProcess | null = null;
let serverUp = false;
let ws: { close(): void } | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let session = 0;
let restartRequested = false;

export const comfyDir = signal("");
export const port = signal(DEFAULT_PORT);

// Whether ComfyUI downloads models through the Hugging Face mirror.
export const hfMirror = signal(true);
export const proxyEnabled = signal(false);
export const proxyUrl = signal("");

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

export const pythonPath = () => comfyDir() ? `${comfyDir()}\\python_embeded\\python.exe` : "";

// The Hugging Face mirror ComfyUI downloads models through.
export const HF_ENDPOINT = "https://hf-mirror.com";

/** Environment variables every child process needs for its own network calls. */
export function childEnv(): Record<string, string> {
  const proxy = proxyUrl().trim();
  if (!proxyEnabled() || !proxy) return {};
  return {
    HTTP_PROXY: proxy,
    HTTPS_PROXY: proxy,
    ALL_PROXY: proxy,
    // ComfyUI talks to itself on localhost; that must stay off the proxy.
    NO_PROXY: "127.0.0.1,localhost,::1",
  };
}

// nsh spawns a child with a fixed environment and no way to add variables, so
// the child runs through cmd.exe, which sets the variables for its own session
// before launching Python.
export function cmdWithEnv(command: string[], env: Record<string, string> = childEnv()): string[] {
  const assignments = Object.entries(env);
  if (!assignments.length) return ["/c", ...command];
  const args = ["/c"];
  // cmd.exe's `set` takes everything up to `&&` as the value, so the quoted
  // form keeps trailing spaces (e.g. from `set X=v && ...`) out of the value.
  for (const [name, value] of assignments) args.push("set", `"${name}=${value}"`, "&&");
  return [...args, ...command];
}

export function launchEnv(): Record<string, string> {
  return { ...(hfMirror() ? { HF_ENDPOINT } : {}), ...childEnv() };
}

type LogSink = (text: string) => void;
const logSinks = new Set<LogSink>();

/** Subscribes to live log output; returns an unsubscribe function. */
export function onLog(sink: LogSink): () => void {
  logSinks.add(sink);
  return () => {
    logSinks.delete(sink);
  };
}

export function log(line: string) {
  lines.update((ls) => [...ls.slice(-299), line]);
  const text = line + "\r\n";
  for (const sink of logSinks) sink(text);
}

// "Starting server" is the last line ComfyUI prints before serving; the
// WebSocket handshake (one HTTP GET) then confirms it for real.
const SERVER_READY_LINE = /Starting server|To see the GUI/;

// ComfyUI-Manager's /manager/reboot "restart" is os.execv: on Windows it
// spawns a fresh python and exits. NSH keeps the whole tree in a kill-on-close
// job, so that grandchild dies with the leader. Catch the marker and relaunch
// ourselves instead, which also restores the args Manager drops
// (--windows-standalone-build).
const SELF_RESTART_LINE = /Restarting\.\.\./;

function clearReconnect() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

/** Connects to ComfyUI's /ws with backoff; a successful handshake means the
 *  server is up, and the connection then carries the queue progress. */
async function connectWs(attempt = 1) {
  if (serverUp && status() !== "ready") {
    status.set("ready");
    webSrc.set(serverUrl());
  }
  try {
    const conn = await wsConnect(serverWsUrl());
    ws = conn;
    serverUp = true;
    status.set("ready");
    webSrc.set(serverUrl());
    console.log(`[comfy] ws: connected (attempt ${attempt})`);
    await readQueue(conn);
  } catch {
    // Not up (handshake refused) or dropped later: retry with backoff
    // while the child lives. Cap 2 s so a late server is caught quickly.
    if (child && status() !== "stopping") {
      const delay = Math.min(250 * 2 ** (attempt - 1), 2000);
      clearReconnect();
      reconnectTimer = setTimeout(() => void connectWs(attempt + 1), delay);
    }
  }
}

async function readQueue(conn: { read(): Promise<string | Uint8Array | null>; close(): void }) {
  try {
    for (;;) {
      const msg = await conn.read();
      if (msg === null) break;
      const text = typeof msg === "string" ? msg : new TextDecoder().decode(msg);
      try {
        const data = JSON.parse(text) as {
          type?: string;
          data?: Record<string, unknown>;
        };
        if (data.type === "status") {
          const pending =
            ((data.data as { status?: { exec_info?: { queue_remaining?: number } } })?.status ?? {})
              ?.exec_info?.queue_remaining ?? 0;
          queueRunning.set(pending > 0);
    queueLabel.set(pending > 0 ? t("status.queue", { count: pending }) : "");
        } else if (data.type === "progress") {
          const d = data.data as { value?: number; max?: number };
          if (typeof d.value === "number" && typeof d.max === "number" && d.max > 0) {
            queueProgress.set(d.value / d.max);
            queueRunning.set(true);
          }
        } else if (
          data.type === "execution_success" ||
          data.type === "execution_error" ||
          data.type === "execution_interrupted"
        ) {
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
  // The connection ended (server restart/stop): drop queue state; if the
  // child still lives, the reconnect loop in connectWs picks it up again.
  ws = null;
  queueRunning.set(false);
  queueProgress.set(null);
  queueLabel.set("");
  if (child && status() !== "stopping") {
    clearReconnect();
    reconnectTimer = setTimeout(() => void connectWs(1), 500);
  }
}

export async function start() {
  if (child) return;
  if (!comfyDir()) {
    log(t("errors.workflowChooseDir"));
    status.set("error");
    return;
  }
  webSrc.set("about:blank");
  status.set("starting");
  serverUp = false;
  session += 1;
  const env = launchEnv();
  const envLabel = Object.entries(env).map(([name, value]) => `${name}=${value}`).join(" ");
  log(
    `$ .\\python_embeded\\python.exe ${launchArgs().join(" ")}${envLabel ? ` (${envLabel})` : ""}`,
  );
  try {
    // NSH 0.8.1 Windows defect: the session's FIRST child process exits
    // silently with code 1 and no output. Warm up with one throwaway child.
    const warm = await process.run("cmd.exe", ["/c", pythonPath(), "--version"], { cwd: comfyDir(), timeoutMs: 10000 });
    console.log(`[comfy] warmup: code=${warm.code} ${JSON.stringify(warm.stdout)}`);
    child = process.spawn("cmd.exe", cmdWithEnv([pythonPath(), ...launchArgs()], env), {
      cwd: comfyDir(),
      lines: true,
    });
    let sawReadyLine = false;
    child.on("stdout", (line: string) => {
      log(line);
      if (SELF_RESTART_LINE.test(line)) restartRequested = true;
    });
    child.on("stderr", (line: string) => {
      log(line);
      if (SELF_RESTART_LINE.test(line)) restartRequested = true;
      if (!sawReadyLine && SERVER_READY_LINE.test(line)) {
        sawReadyLine = true;
        clearReconnect();
        reconnectTimer = setTimeout(() => void connectWs(1), 100);
      }
    });
    child.on("exit", (e: ExitResult) => {
      log(`[exit] code=${e.code} signal=${e.signal}${e.error ? ` error=${e.error}` : ""}`);
      const mySession = session;
      clearReconnect();
      ws?.close();
      ws = null;
      child = null;
      serverUp = false;
      status.set("stopped");
      webSrc.set("about:blank");
      queueRunning.set(false);
      queueProgress.set(null);
      queueLabel.set("");
      void mySession;
      if (restartRequested) {
        restartRequested = false;
        void start();
      }
    });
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

export function restart() {
  if (!child || restartRequested) return;
  restartRequested = true;
  stop();
}

export const canStart = () =>
  comfyDir().trim() !== "" &&
  (status() === "idle" || status() === "stopped" || status() === "error");
export const canStop = () =>
  status() === "starting" || status() === "ready" || status() === "stopping";
export const canRestart = () => status() === "ready" || status() === "starting";

export function applySettings(dir: string, portValue: number) {
  comfyDir.set(dir.trim());
  port.set(portValue);
}
