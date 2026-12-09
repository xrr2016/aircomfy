import { Text, View, WebView, openUrl } from "nsh";
import { KubaiIcon } from "../ui";
import { webSrc } from "../comfy";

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

export function WebUI() {
  return (
    <View class="flex-1 overflow-hidden rounded-xl border border-border bg-card">
      <WebView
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
      {webSrc() === "about:blank" && (
        <View class="absolute inset-0 items-center justify-center gap-3 bg-card">
          <KubaiIcon name="globe" size={48} />
          <Text class="text-sm text-muted-foreground">Start the server to open the ComfyUI workspace</Text>
        </View>
      )}
    </View>
  );
}
