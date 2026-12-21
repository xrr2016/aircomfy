import { signal, Text, View } from "nsh";
import { Dialog, ResizablePanel, ResizablePanelGroup, Sheet } from "nsh/base";
import type { WebViewRef } from "nsh";
import { t } from "nsh/i18n";
import { Icon, IconButton } from "../ui";
import { InstallComfyUI } from "../components/InstallComfyUI";
import { webSrc, setWebView } from "../comfy";
import type { TabId } from "../components/ComfyControls";
import { NAV } from "../components/ComfyControls";
import { TitleBar } from "../components/TitleBar";
import { Canvas } from "../components/Canvas";
import { TerminalPanel } from "../components/LogView";
import { Models } from "../components/Models";
import { StatusBar } from "../components/StatusBar";
import { Plugins, PluginsInstall } from "../components/Plugins";
import { Prompts } from "../components/Prompts";
import { Settings } from "../components/Settings";
import { Workflows } from "../components/Workflows";
import { Assets } from "../components/Assets";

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
      <ResizablePanelGroup
        axis="vertical"
        class="flex-1"
        handleClass="bg-transparent"
        handleThumbClass="h-1 w-10 rounded-full bg-muted-foreground/35 transition-colors group-hover:bg-muted-foreground/70 group-active:bg-primary"
        handleAccessibilityLabel={t("log.resize")}
      >
        <ResizablePanel minSize={200}>
          <Canvas
            onInstall={() => showInstall.set(true)}
            onRef={(r) => {
              web = r;
              setWebView(r);
            }}
          />
        </ResizablePanel>
        <TerminalPanel
          visible={showLog()}
          onCollapse={() => showLog.set(false)}
        />
      </ResizablePanelGroup>

      <StatusBar
        showLog={showLog}
        onRefresh={() => web?.reload()}
        refreshDisabled={blank()}
      />

      <Sheet
        side="right"
          open={showSettings()}
          onOpenChange={(e) => showSettings.set(e.open)}
          accessibilityLabel={t("title.settings")}
          popupClass="w-120 gap-4 border-l border-border bg-card p-5 shadow-2xl"
          backdropClass="bg-black/40"
        >
          <View class="flex-row items-center gap-2">
            <Icon name="settings" size={16} />
            <Text class="text-base font-semibold text-foreground">{t("title.settings")}</Text>
          </View>
          <Settings />
        </Sheet>

        {NAV.map((item) => (
          <Dialog
            open={openPanel() === item.id}
            animation="fade"
            accessibilityLabel={t(item.labelKey)}
            backdropClass="bg-black/40"
            class="m-auto w-250 max-w-[92%] max-h-[88%] flex-col gap-3 overflow-hidden rounded-2xl border border-border bg-card px-5 pt-2 pb-5 shadow-2xl"
            style={{ height: "80%" }}
          >
            {openPanel() === item.id && (
              <View class="flex-row items-center gap-2">
                <Icon name={item.icon} size={16} />
                <Text class="text-base font-semibold text-foreground">
                  {t(item.labelKey)}
                </Text>
                {item.id === "plugins" && <PluginsInstall />}
                <View class="flex-1" />
                <IconButton
                  icon="x"
                  label={t("common.closeNamed", { name: t(item.labelKey) })}
                  onPress={() => openPanel.set(null)}
                  testID={`dialog-${item.id}-close`}
                />
              </View>
            )}
            {openPanel() === item.id && item.id === "workflows" && (
              <Workflows
                active={() => openPanel() === "workflows"}
                onClose={() => openPanel.set(null)}
              />
            )}
            {openPanel() === item.id && item.id === "plugins" && (
              <Plugins active={() => openPanel() === "plugins"} />
            )}
            {openPanel() === item.id && item.id === "models" && <Models />}
            {openPanel() === item.id && item.id === "prompts" && <Prompts />}
            {openPanel() === item.id && item.id === "outputs" && <Assets />}
          </Dialog>
        ))}

        <Dialog
          open={showInstall()}
          animation="fade"
          accessibilityLabel={t("installer.dialogTitle")}
          backdropClass="bg-black/40"
          class="m-auto w-140 max-w-[92%] flex-col gap-3 rounded-2xl border border-border bg-card p-5"
        >
          {showInstall() && (
            <View class="flex-row items-center gap-2">
              <Icon name="download" size={16} />
              <Text class="text-base font-semibold text-foreground">{t("installer.dialogTitle")}</Text>
              <View class="flex-1" />
              <IconButton
                icon="x"
                label={t("installer.closeDownload")}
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
