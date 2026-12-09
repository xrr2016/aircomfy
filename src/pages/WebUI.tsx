import { Text, View, WebView } from "nsh";
import { KubaiIcon } from "../ui";
import { webSrc } from "../comfy";

export function WebUI() {
  return (
    <View class="flex-1 overflow-hidden rounded-xl border border-border bg-card">
      <WebView
        src={webSrc()}
        class="flex-1"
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
