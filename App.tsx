import { mount, signal, Text, View, WebView } from "nsh";
import { Button } from "nsh/base";
import process from "process";
import type { ChildProcess, ExitResult } from "process";

const COMFY_DIR = "D:\\Programs\\ComfyUI_windows_portable";
const PYTHON = `${COMFY_DIR}\\python_embeded\\python.exe`;
// Same launch line as run_nvidia_gpu.bat; --windows-standalone-build turns on
// browser auto-launch, which the launcher does not want — it embeds the UI.
const ARGS = ["-s", "ComfyUI\\main.py", "--windows-standalone-build", "--disable-auto-launch"];
const PORT = 8188;
const URL = `http://127.0.0.1:${PORT}`;

function App() {
  const status = signal("idle");
  const lines = signal<string[]>([]);
  const web = signal("web: waiting for server");
  // WebView stays mounted; `src` switches when the server is ready.
  const webSrc = signal("about:blank");

  let child: ChildProcess | null = null;
  let poll: ReturnType<typeof setInterval> | null = null;

  const log = (line: string) =>
    lines.update((ls) => [...ls.slice(-299), line]);

  const stopPoll = () => {
    if (poll) {
      clearInterval(poll);
      poll = null;
    }
  };

  const probe = async () => {
    try {
      const res = await fetch(URL);
      if (res.ok) {
        stopPoll();
        status.set("ready");
        webSrc.set(URL);
        console.log("[comfy] probe: 2xx — server is up");
      } else {
        console.log(`[comfy] probe: status ${res.status}`);
      }
    } catch (e: any) {
      console.log(`[comfy] probe failed: ${e?.message ?? String(e)} code=${e?.code ?? ""}`);
    }
  };

  const start = async () => {
    if (child) return;
    web.set("web: waiting for server");
    webSrc.set("about:blank");
    status.set("starting");
    log(`$ .\\python_embeded\\python.exe ${ARGS.join(" ")}`);
    try {
      // NSH 0.8.1 Windows defect: the session's FIRST child process exits
      // silently with code 1 and no output (verified: two identical
      // `cmd /c echo` runs — 1st fails, 2nd works). Warm up with one
      // throwaway child before the real spawn until this is fixed upstream.
      const warm = await process.run(PYTHON, ["--version"], { cwd: COMFY_DIR, timeoutMs: 10000 });
      console.log(`[comfy] warmup: code=${warm.code} ${JSON.stringify(warm.stdout)}`);
      child = process.spawn(PYTHON, ARGS, {
        cwd: COMFY_DIR,
        lines: true,
      });
      child.on("stdout", (line: string) => {
        log(line);
        console.log(`[child:out] ${line}`);
      });
      child.on("stderr", (line: string) => {
        log(line);
        console.log(`[child:err] ${line}`);
      });
      console.log(`[comfy] spawned pid=${child.pid ?? "?"}`);
      child.on("exit", (e: ExitResult) => {
        log(`[exit] code=${e.code} signal=${e.signal}${e.error ? ` error=${e.error}` : ""}`);
        console.log(`[comfy] exit: code=${e.code} signal=${e.signal}${e.error ? ` error=${e.error}` : ""}`);
        stopPoll();
        child = null;
        status.set("stopped");
        webSrc.set("about:blank");
      });
      poll = setInterval(probe, 500);
      void probe();
    } catch (e: any) {
      log(`[spawn error] ${e?.message ?? String(e)}`);
      console.log(`[comfy] spawn threw: ${e?.message ?? String(e)} code=${e?.code ?? ""}`);
      status.set("error");
      child = null;
    }
  };

  const stop = () => {
    if (!child) return;
    status.set("stopping");
    (child as ChildProcess).kill();
  };

  const canStart = () =>
    status() === "idle" || status() === "stopped" || status() === "error";
  const canStop = () =>
    status() === "starting" || status() === "ready" || status() === "stopping";

  return (
    <View class="flex-1 flex-col gap-3 bg-background p-4 pt-[env(safe-area-inset-top)]">
      <View class="flex-row items-baseline justify-between">
        <Text class="text-lg font-semibold text-foreground">AirComfy · ComfyUI</Text>
        <Text class="text-sm text-foreground/60">{status()}</Text>
      </View>
      <View class="flex-row gap-3">
        <Button
          onPress={start}
          disabled={!canStart()}
          class="rounded-(--radius) bg-primary px-4 py-2 active:bg-primary/90 disabled:opacity-40"
        >
          <Text class="text-primary-foreground">Start</Text>
        </Button>
        <Button
          onPress={stop}
          disabled={!canStop()}
          class="rounded-(--radius) bg-primary px-4 py-2 active:bg-primary/90 disabled:opacity-40"
        >
          <Text class="text-primary-foreground">Stop</Text>
        </Button>
        <Text class="text-xs text-foreground/60">{URL}</Text>
      </View>
      <View class="h-36 rounded-(--radius) bg-primary/5 p-2">
        <Text class="text-xs text-foreground/70">{lines().join("\n") || "no output yet"}</Text>
      </View>
      <View class="flex-1 items-center justify-center overflow-hidden rounded-(--radius) bg-primary/5">
        <WebView
          src={webSrc()}
          class="flex-1"
          onLoad={(e) => {
            if (e.url.startsWith(URL)) {
              web.set(`web: loaded "${e.title ?? ""}"`);
              console.log(`[comfy] webview: loaded ${e.url}`);
            }
          }}
          onError={(e) => {
            web.set(`web: failed ${e.code ?? ""} ${e.message}`);
            console.log(`[comfy] webview: error ${e.code ?? ""} ${e.message}`);
          }}
        />
      </View>
      <Text class="text-xs text-foreground/60">{web()}</Text>
    </View>
  );
}

mount(App);
