import { Scroll, effect, signal } from "nsh";
import type { ScrollRef } from "nsh";
import { Text, View, WebView, openUrl } from "nsh";
import type { WebViewRef } from "nsh";
import { Sheet, TextView } from "nsh/base";
import { Badge, Button, KubaiIcon } from "../ui";
import {
  canRestart,
  canStart,
  canStop,
  lines,
  queueLabel,
  queueProgress,
  queueRunning,
  restart,
  serverUrl,
  start,
  stop,
  webSrc,
} from "../comfy";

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

export function ComfyUI() {
  let web: WebViewRef | null = null;
  const showLog = signal(false);
  const blank = () => webSrc() === "about:blank";
  return (
    <View class="flex-1 flex-col gap-2">
      <View class="flex-row items-center gap-2">
        <Button icon="power" variant={canStart() ? "primary" : "secondary"} onPress={start} disabled={!canStart()}>
          Start
        </Button>
        <Button icon="sync" variant="secondary" onPress={restart} disabled={!canRestart()}>
          Restart
        </Button>
        <Button icon={canStop() ? "stop-inverse" : "stop"} variant={canStop() ? "danger" : "ghost"} onPress={stop} disabled={!canStop()}>
          Stop
        </Button>
        <View class="flex-1" />
        <Button icon="terminal" size="sm" variant={showLog() ? "secondary" : "ghost"} onPress={() => showLog.set(!showLog())}>
          Log
        </Button>
        <Button icon="sync" size="sm" variant="secondary" onPress={() => web?.reload()} disabled={blank()}>
          Refresh
        </Button>
        <Text class="text-xs text-muted-foreground">{serverUrl()}</Text>
      </View>

      {queueRunning() && (
        <View class="flex-row items-center gap-2">
          <Badge tone="warning">{queueLabel() || "running"}</Badge>
          {queueProgress() !== null && (
            <View class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <View
                class="h-full rounded-full bg-primary transition-all duration-150"
                style={{ width: `${Math.round((queueProgress() ?? 0) * 100)}%` }}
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
              if (msg?.type === "open-external" && typeof msg.url === "string" && /^https?:\/\//i.test(msg.url)) {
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
            <Text class="text-sm text-muted-foreground">Start the server to open the ComfyUI workspace</Text>
          </View>
        )}
      </View>

      <Sheet
        side="right"
        open={showLog()}
        onOpenChange={(e) => showLog.set(e.open)}
        accessibilityLabel="Log"
        popupClass="w-96 border-l border-border bg-card p-4"
      >
        <Text class="mb-2 text-sm font-semibold text-foreground">Log</Text>
        <LogView />
      </Sheet>
    </View>
  );
}

function LogView() {
  let scroll: ScrollRef | null = null;
  effect(() => {
    lines();
    // `scrollToEnd` is a List method; a Scroll goes to the bottom by
    // scrolling past the content, which the view clamps to its end.
    scroll?.scrollTo({ y: 1_000_000, animated: false });
  });
  return (
    <Scroll
      class="flex-1"
      contentClass="p-2"
      ref={(r) => {
        scroll = r;
      }}
    >
      <TextView
        // A plain language-less fence keeps the raw log verbatim: bare
        // markdown would read ComfyUI's `**` banner lines as bold syntax.
        markdown={lines().length > 0 ? "```\n" + lines().join("\n") : null}
        options={{ streaming: canStop() }}
        streamingCaret={
          canStop() ? (
            <View class="h-4 w-2 rounded-sm bg-muted-foreground/60 animate-pulse" />
          ) : undefined
        }
        renderCodeBlock={(code) => (
          <Text class="font-mono text-xs text-muted-foreground">{code.code}</Text>
        )}
        class="text-xs text-muted-foreground"
      />
      {lines().length === 0 && <Text class="p-2 text-xs text-muted-foreground/60">no output yet</Text>}
    </Scroll>
  );
}
