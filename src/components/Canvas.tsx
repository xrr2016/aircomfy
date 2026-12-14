import { signal, Text, View, WebView, openUrl } from "nsh";
import type { WebViewRef } from "nsh";
import { t } from "nsh/i18n";
import { Button } from "../ui";
import {
  canStart,
  chooseComfyDir,
  comfyDir,
  dirCheck,
  saveSettings,
  start,
  status,
  webSrc,
} from "../comfy";
import { LogView } from "./LogView";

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

export function Canvas(props: { onRef: (web: WebViewRef | null) => void; onInstall: () => void }) {
  const dirInvalid = signal(false);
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
    <View class="flex-1 px-1">
      <View class="flex-1 overflow-hidden rounded-xl border border-border bg-background shadow-sm">
        {blank() ? (
          <View class="flex-1 items-center justify-center gap-4 px-8">
            <Button
              icon="power"
              variant="primary"
              onPress={start}
              class="w-32"
              disabled={!canStart()}
            >
              {t("common.start")}
            </Button>
            {comfyDir() ? (
              <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 2 }}>
                {comfyDir()}
              </Text>
            ) : (
              <Text class="text-sm font-medium text-foreground">
                {t("canvas.chooseFolder")}
              </Text>
            )}
            {!comfyDir() && (
              <View class="flex-row items-center gap-2">
                <Button
                  icon="download"
                  variant="secondary"
                  onPress={props.onInstall}
                  testID="download-comfyui"
                >
                  {t("common.download")}
                </Button>
                <Button
                  icon="folder-open"
                  variant="secondary"
                  onPress={() => void pickComfyDir()}
                >
                  {t("common.choose")}
                </Button>
              </View>
            )}
            {!comfyDir() && dirInvalid() && (
              <Text class="text-xs text-destructive">
                {t("canvas.invalidFolder")}
              </Text>
            )}
            {booting() && (
              <View class="h-48 w-170 max-w-full">
                <LogView />
              </View>
            )}
          </View>
        ) : (
          <WebView
            ref={props.onRef}
            src={webSrc()}
            class="flex-1 overflow-hidden rounded-xl"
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
        )}
      </View>
    </View>
  );
}
