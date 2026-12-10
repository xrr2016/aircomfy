import { effect, signal, Text, untracked, View, WebView, openUrl } from "nsh";
import type { Signal, WebViewRef } from "nsh";
import { Dialog, Sheet, Terminal } from "nsh/base";
import type { TerminalRef } from "nsh/base";
import { Badge, Button, KubaiIcon } from "../ui";
import type { KubaiName } from "../ui";
import {
  canRestart,
  canStart,
  canStop,
  chooseComfyDir,
  comfyDir,
  dirCheck,
  lines,
  onLog,
  queueLabel,
  queueProgress,
  queueRunning,
  restart,
  saveSettings,
  serverUrl,
  start,
  stop,
  webSrc,
} from "../comfy";
import { Models } from "./Models";
import { Plugins } from "./Plugins";
import { Settings } from "./Settings";
import { Workflows } from "./Workflows";

export type TabId = "canvas" | "models" | "workflows" | "plugins" | "settings";

const NAV: { id: TabId; label: string; icon: KubaiName }[] = [
  { id: "canvas", label: "Canvas", icon: "globe" },
  { id: "workflows", label: "Workflows", icon: "workflow" },
  { id: "plugins", label: "Plugins", icon: "plug" },
  { id: "models", label: "Models", icon: "folder" },
  { id: "settings", label: "Settings", icon: "settings" },
];

// Panels that open as a dialog over the canvas instead of replacing it, so the
// user keeps the ComfyUI workspace in view while tweaking a workflow.
const DIALOG_PANELS: { id: TabId; label: string; icon: KubaiName }[] = NAV.filter(
  (t) => t.id === "workflows" || t.id === "plugins" || t.id === "models",
);
const SHEET_PANELS: { id: TabId; label: string; icon: KubaiName }[] = NAV.filter(
  (t) => t.id === "settings",
);

// The web view only shows the local ComfyUI server; links it renders to other
// hosts (a node's GitHub page, say) are cancelled natively. Route them out to
// the system browser instead: hook clicks and window.open, post the URL to the
// app, and openUrl() hands it to the browser.
const ROUTE_EXTERNAL = `(function () {
  function post(url) {
    try { window.nsh.postMessage(JSON.stringify({ type: "open-external", url: url })); } catch (e) {}
  }
  window.open = function (url) {
    if (url) post(String(url));
    return null;
  };
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (u.protocol !== "http:" && u.protocol !== "https:") return;
    if (u.origin === location.origin) return; // same-origin: let the web view navigate
    e.preventDefault();
    e.stopPropagation();
    post(u.href);
  }, true);
})();`;

export function Canvas(props: { tab: Signal<TabId> }) {
  let web: WebViewRef | null = null;
  const showLog = signal(false);
  const dirInvalid = signal(false);
  const openPanel = signal<TabId | null>(null);
  const showSettings = signal(false);
  const blank = () => webSrc() === "about:blank";

  async function pickComfyDir() {
    if (!(await chooseComfyDir())) return;
    if (dirCheck() !== "ok") {
      dirInvalid.set(true);
      return;
    }
    dirInvalid.set(false);
    await saveSettings();
  }

  return (
    <View class="flex-1 flex-col gap-2">
      <View class="flex-row items-center gap-2">
        {props.tab() === "canvas" && (
          <>
            <Button
              icon="power"
              variant={canStart() ? "primary" : "secondary"}
              onPress={start}
              disabled={!canStart()}
            >
              Start
            </Button>
            <Button
              icon="sync"
              variant="secondary"
              onPress={restart}
              disabled={!canRestart()}
            >
              Restart
            </Button>
            <Button
              icon={canStop() ? "stop-inverse" : "stop"}
              variant={canStop() ? "danger" : "ghost"}
              onPress={stop}
              disabled={!canStop()}
            >
              Stop
            </Button>
          </>
        )}
        <View class="flex-1" />
        <View class="flex-row items-center gap-1" accessibilityLabel="Sections">
          {NAV.map((t) => {
            const isDialog = t.id === "workflows" || t.id === "plugins" || t.id === "models";
            const isSheet = t.id === "settings";
            return (
              <Button
                icon={t.icon}
                size="sm"
                variant={
                  isDialog
                    ? openPanel() === t.id
                      ? "secondary"
                      : "ghost"
                    : isSheet
                      ? showSettings()
                        ? "secondary"
                        : "ghost"
                      : props.tab() === t.id
                        ? "secondary"
                        : "ghost"
                }
                onPress={() => {
                  if (isDialog) {
                    openPanel.set(openPanel() === t.id ? null : t.id);
                  } else if (isSheet) {
                    showSettings.set(!showSettings());
                  } else {
                    props.tab.set(t.id);
                  }
                }}
                accessibilityLabel={t.label}
                testID={`nav-${t.id}`}
              >
                {t.label}
              </Button>
            );
          })}
        </View>
        <View class="flex-1" />
        {props.tab() === "canvas" && (
          <>
            <Button
              icon="terminal"
              size="sm"
              variant={showLog() ? "secondary" : "ghost"}
              onPress={() => showLog.set(!showLog())}
            >
              Log
            </Button>
            <Button
              icon="sync"
              size="sm"
              variant="secondary"
              onPress={() => web?.reload()}
              disabled={blank()}
            >
              Refresh
            </Button>
            <Text class="text-xs text-muted-foreground">{serverUrl()}</Text>
          </>
        )}
      </View>

      {props.tab() === "canvas" && (
        <>
          {queueRunning() && (
            <View class="flex-row items-center gap-2">
              <Badge tone="warning">{queueLabel() || "running"}</Badge>
              {queueProgress() !== null && (
                <View class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <View
                    class="h-full rounded-full bg-primary transition-all duration-150"
                    style={{
                      width: `${Math.round((queueProgress() ?? 0) * 100)}%`,
                    }}
                  />
                </View>
              )}
            </View>
          )}

          <View class="flex-1 overflow-hidden rounded-xl border border-border bg-card">
            <WebView
              ref={(r) => {
                web = r;
              }}
              src={webSrc()}
              class="flex-1"
              injectedJavaScriptBeforeContentLoaded={ROUTE_EXTERNAL}
              onMessage={(e) => {
                try {
                  const msg = JSON.parse(e.data);
                  if (
                    msg?.type === "open-external" &&
                    typeof msg.url === "string" &&
                    /^https?:\/\//i.test(msg.url)
                  ) {
                    void openUrl(msg.url);
                  }
                } catch {
                  // not our message
                }
              }}
              onError={(e) => console.log(`[web] ${e.code ?? ""} ${e.message}`)}
            />
            {blank() && (
              <View class="absolute inset-0 items-center justify-center gap-3 bg-card">
                <KubaiIcon name="globe" size={48} />
                <Text class="text-sm text-muted-foreground">
                  {comfyDir()
                    ? "Start the server to open the ComfyUI workspace"
                    : "Choose the ComfyUI folder to get started"}
                </Text>
                {!comfyDir() && (
                  <Button
                    icon="folder-open"
                    variant="primary"
                    onPress={() => void pickComfyDir()}
                  >
                    Choose ComfyUI folder
                  </Button>
                )}
                {!comfyDir() && dirInvalid() && (
                  <Text class="text-xs text-destructive">
                    That folder has no python_embeded\python.exe or ComfyUI\main.py
                  </Text>
                )}
              </View>
            )}
          </View>

          <Sheet
            side="right"
            open={showLog()}
            onOpenChange={(e) => showLog.set(e.open)}
            accessibilityLabel="Log"
            popupClass="w-106 border-l border-border bg-card p-4"
          >
            <Text class="mb-2 text-sm font-semibold text-foreground">Log</Text>
            <LogView />
          </Sheet>
        </>
      )}

      <Sheet
            side="right"
            open={showSettings()}
            onOpenChange={(e) => showSettings.set(e.open)}
            accessibilityLabel="Settings"
            popupClass="w-120 border-l border-border bg-card p-5 gap-4"
            backdropClass="bg-black/40"
          >
            <View class="flex-row items-center gap-2">
              <KubaiIcon name="settings" size={18} />
              <Text class="text-base font-semibold text-foreground">Settings</Text>
              <View class="flex-1" />
              <Button size="sm" variant="ghost" onPress={() => showSettings.set(false)}>
                Close
              </Button>
            </View>
            <Settings />
          </Sheet>

      {DIALOG_PANELS.map((t) => (
        <Dialog
          open={openPanel() === t.id}
          animation="fade"
          onOpenChange={(e) => openPanel.set(e.open ? t.id : null)}
          accessibilityLabel={t.label}
          backdropClass="bg-black/40"
          class="m-auto w-152 max-w-[92%] max-h-[88%] flex-col gap-3 rounded-2xl border border-border bg-card p-5"
        >
          <View class="flex-row items-center gap-2">
            <KubaiIcon name={t.icon} size={18} />
            <Text class="text-base font-semibold text-foreground">{t.label}</Text>
            <View class="flex-1" />
            <Button size="sm" variant="ghost" onPress={() => openPanel.set(null)}>
              Close
            </Button>
          </View>
          {t.id === "workflows" && <Workflows active={() => openPanel() === "workflows"} />}
          {t.id === "plugins" && <Plugins active={() => openPanel() === "plugins"} />}
          {t.id === "models" && <Models />}
        </Dialog>
      ))}
    </View>
  );
}

function LogView() {
  let term: TerminalRef | undefined;
  effect(() => {
    // Replay what's already logged (untracked: this effect must not re-run on
    // each new line, or it would duplicate them), then stream live lines.
    for (const line of untracked(() => lines())) term?.write(line + "\r\n");
    return onLog((text) => term?.write(text));
  });
  return (
    <Terminal
      ref={(r) => {
        term = r;
      }}
      accessibilityLabel="ComfyUI output"
      class="flex-1 overflow-hidden rounded-lg border border-border bg-background px-3 py-2"
    />
  );
}
