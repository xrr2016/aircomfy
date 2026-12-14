import { signal, Text, View } from "nsh";
import type { WebViewRef } from "nsh";
import { Dialog, Sheet } from "nsh/base";
import { Icon, IconButton } from "../ui";
import { InstallComfyUI } from "../components/InstallComfyUI";
import { webSrc, setWebView } from "../comfy";
import type { TabId } from "../components/ComfyControls";
import { NAV } from "../components/ComfyControls";
import { TitleBar } from "../components/TitleBar";
import { Canvas } from "../components/Canvas";
import { LogView } from "../components/LogView";
import { Models } from "../components/Models";
import { StatusBar } from "../components/StatusBar";
import { Plugins } from "../components/Plugins";
import { Prompts } from "../components/Prompts";
import { Settings } from "../components/Settings";
import { Workflows } from "../components/Workflows";
import { Outputs } from "../components/Outputs";

export function ComfyUI() {
  let web: WebViewRef | null = null;
  const showLog = signal(false);
  const openPanel = signal<TabId | null>(null);
  const showSettings = signal(false);
  const showInstall = signal(false);
  const blank = () => webSrc() === "about:blank";

  return (
    <View class="flex-1 flex-col bg-muted">
      <TitleBar openPanel={openPanel} showSettings={showSettings} />


        <Canvas
          onInstall={() => showInstall.set(true)}
          onRef={(r) => {
            web = r;
            setWebView(r);
          }}
        />

        <StatusBar
          showLog={showLog}
          onRefresh={() => web?.reload()}
          refreshDisabled={blank()}
        />

        <Sheet
          side="bottom"
          open={showLog()}
          onOpenChange={(e) => showLog.set(e.open)}
          accessibilityLabel="Terminal"
          popupClass="h-80 w-full flex-col gap-3 border-t border-border bg-card px-4 pt-4 pb-4 shadow-2xl"
        >
          <LogView />
        </Sheet>

        <Sheet
          side="right"
          open={showSettings()}
          onOpenChange={(e) => showSettings.set(e.open)}
          accessibilityLabel="Settings"
          popupClass="w-120 gap-4 border-l border-border bg-card p-5 shadow-2xl"
          backdropClass="bg-black/40"
        >
          <View class="flex-row items-center gap-2">
            <Icon name="settings" size={16} />
            <Text class="text-base font-semibold text-foreground">Settings</Text>
          </View>
          <Settings />
        </Sheet>

        {NAV.map((t) => (
          <Dialog
            open={openPanel() === t.id}
            animation="fade"
            accessibilityLabel={t.label}
            backdropClass="bg-black/40"
            class="m-auto w-250 max-w-[92%] max-h-[88%] flex-col gap-3 overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-2xl"
            style={{ height: "80%" }}
          >
            {openPanel() === t.id && (
              <View class="flex-row items-center gap-2 border-b border-border pb-3">
                <Icon name={t.icon} size={16} />
                <Text class="text-base font-semibold text-foreground">
                  {t.label}
                </Text>
                <View class="flex-1" />
                <IconButton
                  icon="x"
                  label={`Close ${t.label}`}
                  onPress={() => openPanel.set(null)}
                  testID={`dialog-${t.id}-close`}
                />
              </View>
            )}
            {openPanel() === t.id && t.id === "workflows" && (
              <Workflows
                active={() => openPanel() === "workflows"}
                onClose={() => openPanel.set(null)}
              />
            )}
            {openPanel() === t.id && t.id === "plugins" && (
              <Plugins active={() => openPanel() === "plugins"} />
            )}
            {openPanel() === t.id && t.id === "models" && <Models />}
            {openPanel() === t.id && t.id === "prompts" && <Prompts />}
            {openPanel() === t.id && t.id === "outputs" && <Outputs />}
          </Dialog>
        ))}

        <Dialog
          open={showInstall()}
          animation="fade"
          accessibilityLabel="Download ComfyUI"
          backdropClass="bg-black/40"
          class="m-auto w-140 max-w-[92%] flex-col gap-3 rounded-2xl border border-border bg-card p-5"
        >
          {showInstall() && (
            <View class="flex-row items-center gap-2">
              <Icon name="download" size={16} />
              <Text class="text-base font-semibold text-foreground">Download ComfyUI</Text>
              <View class="flex-1" />
              <IconButton
                icon="x"
                label="Close download"
                onPress={() => showInstall.set(false)}
                testID="install-close"
              />
            </View>
          )}
          {showInstall() && <InstallComfyUI onDone={() => showInstall.set(false)} />}
        </Dialog>
    </View>
  );
}
