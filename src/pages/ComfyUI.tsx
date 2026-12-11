import { effect, signal, Text, untracked, View, WebView, openUrl } from "nsh";
import type { WebViewRef } from "nsh";
import { Dialog, Sheet, Terminal } from "nsh/base";
import type { TerminalRef } from "nsh/base";
import { Button, IconButton, KubaiIcon } from "../ui";
import {
  canStart,
  chooseComfyDir,
  comfyDir,
  dirCheck,
  lines,
  onLog,
  saveSettings,
  start,
  status,
  webSrc,
} from "../comfy";
import { ComfyControls } from "../components/ComfyControls";
import type { TabId } from "../components/ComfyControls";
import { NAV } from "../components/ComfyControls";
import { Models } from "../components/Models";
import { StatusBar } from "../components/StatusBar";
import { Plugins } from "../components/Plugins";
import { Settings } from "../components/Settings";
import { Workflows } from "../components/Workflows";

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

export function ComfyUI() {
  let web: WebViewRef | null = null;
  const showLog = signal(false);
  const dirInvalid = signal(false);
  const openPanel = signal<TabId | null>(null);
  const showSettings = signal(false);
  const blank = () => webSrc() === "about:blank";
  const booting = () =>
    blank() && (status() === "starting" || status() === "error");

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
    <View class="flex-1 flex-col">
      <ComfyControls
        openPanel={openPanel}
        showSettings={showSettings}
        onRefresh={() => web?.reload()}
        refreshDisabled={blank()}
      />

      <View class="flex-1 overflow-hidden bg-muted p-2">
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
        ></WebView>
        {blank() && (
          <View class="absolute inset-0 items-center justify-center gap-3 bg-muted">
            <Button
              icon="power"
              variant={canStart() ? "primary" : "secondary"}
              onPress={start}
              disabled={!canStart()}
            >
              Start
            </Button>
            <Text class="text-sm text-muted-foreground">
              {comfyDir() || "Choose the ComfyUI folder to get started"}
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
            {booting() && (
              <View class="h-48 w-170">
                <LogView />
              </View>
            )}
          </View>
        )}
      </View>

      <StatusBar showLog={showLog} />

      <Sheet
        side="left"
        open={showLog()}
        onOpenChange={(e) => showLog.set(e.open)}
        accessibilityLabel="Log"
        popupClass="w-106 border-l border-border bg-card p-4"
      >
        <Text class="mb-2 text-sm font-semibold text-foreground">Log</Text>
        <LogView />
      </Sheet>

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
          <IconButton
            icon="x"
            label="Close settings"
            onPress={() => showSettings.set(false)}
            testID="sheet-settings-close"
          />
        </View>
        <Settings />
      </Sheet>

      {NAV.map((t) => (
        <Dialog
          open={openPanel() === t.id}
          animation="fade"
          accessibilityLabel={t.label}
          backdropClass="bg-black/40"
          class="m-auto w-250 max-w-[92%] max-h-[88%] flex-col gap-3 rounded-2xl border border-border bg-card p-5"
          style={{ height: "80%" }}
        >
          {openPanel() === t.id && (
            <View class="flex-row items-center gap-2">
              <KubaiIcon name={t.icon} size={18} />
              <Text class="text-base font-semibold text-foreground">
                {t.label}
              </Text>
                  <IconButton
                icon="x"
                label={`Close ${t.label}`}
                onPress={() => openPanel.set(null)}
                testID={`dialog-${t.id}-close`}
              />
            </View>
          )}
          {openPanel() === t.id && t.id === "workflows" && (
            <Workflows active={() => openPanel() === "workflows"} />
          )}
          {openPanel() === t.id && t.id === "plugins" && (
            <Plugins active={() => openPanel() === "plugins"} />
          )}
          {openPanel() === t.id && t.id === "models" && <Models />}
        </Dialog>
      ))}
    </View>
  );
}

function LogView() {
  let term: TerminalRef | undefined;
  effect(() => {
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
