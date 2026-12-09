import { effect, mount, signal, Text, View } from "nsh";
import { Window, Menu, Tray, GlobalShortcut } from "nsh/desktop";
import { Tab, Tabs } from "nsh/base";
import { Badge, KubaiIcon } from "./src/ui";
import type { KubaiName } from "./src/ui";
import { Dashboard } from "./src/pages/Dashboard";
import { Models } from "./src/pages/Models";
import { Settings } from "./src/pages/Settings";
import { WebUI } from "./src/pages/WebUI";
import { canStart, canStop, loadSettings, start, status, stop } from "./src/comfy";

type TabId = "dashboard" | "web" | "models" | "settings";
const TABS: { id: TabId; label: string; icon: KubaiName }[] = [
  { id: "dashboard", label: "Dashboard", icon: "gauge" },
  { id: "web", label: "Web", icon: "globe" },
  { id: "models", label: "Models", icon: "folder" },
  { id: "settings", label: "Settings", icon: "settings" },
];

const tab = signal<TabId>("dashboard");

function Shell() {
  return (
    <Window
      id="main"
      title="AirComfy"
      titleBar={{ style: "hidden", height: 40 }}
      minSize={{ width: 720, height: 520 }}
    >
      <View class="flex-1 flex-row bg-background">
        <View class="w-40 flex-col gap-1 border-r border-border bg-sidebar p-3 pt-1">
          <View class="flex-row items-center gap-2 pb-3" desktop={{ windowDrag: true }} style={{ height: 32 }}>
            <KubaiIcon name="wind" size={20} />
            <Text class="text-base font-semibold text-sidebar-foreground">AirComfy</Text>
          </View>
          <Tabs orientation="vertical" class="flex-1" accessibilityLabel="Sections">
            {TABS.map((t) => (
              <Tab
                selected={tab() === t.id}
                onPress={() => tab.set(t.id)}
                class="h-9 flex-row items-center gap-2.5 rounded-(--radius) px-2.5 text-sm text-sidebar-foreground/70 transition-colors duration-150 hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring selected:bg-sidebar-primary selected:text-sidebar-primary-foreground"
              >
                <KubaiIcon name={t.icon} size={18} />
                <Text class="text-sm text-sidebar-foreground">{t.label}</Text>
              </Tab>
            ))}
          </Tabs>
        </View>
        <View class="flex-1 flex-col gap-4 p-5 pt-1">
          <View class="flex-row items-center justify-end" desktop={{ windowDrag: true }} style={{ height: 32 }}>
            <StatusBadge />
          </View>
          {tab() === "dashboard" && <Dashboard />}
          {tab() === "web" && <WebUI />}
          {tab() === "models" && <Models />}
          {tab() === "settings" && <Settings />}
        </View>
      </View>
    </Window>
  );
}

function StatusBadge() {
  return (
    <Badge
      tone={
        status() === "ready"
          ? "success"
          : status() === "starting" || status() === "stopping"
            ? "warning"
            : status() === "error"
              ? "destructive"
              : "neutral"
      }
    >
      {canStop() ? status() : "off"}
    </Badge>
  );
}

effect(() => {
  void loadSettings();
});

effect(() => {
  const s = status();
  Tray.set({
    tooltip: `AirComfy — ${s}`,
    menu: [
      {
        label: canStart() ? "Start ComfyUI" : "ComfyUI running",
        disabled: !canStart(),
        onSelect: () => void start(),
      },
      {
        label: "Stop ComfyUI",
        disabled: !canStop(),
        onSelect: () => stop(),
      },
      { type: "separator" },
      { label: "Quit", role: "quit" },
    ],
  });
});

effect(() => {
  void (async () => {
    const ok = await GlobalShortcut.register("mod+shift+c", () => {
      tab.set(tab() === "web" ? "dashboard" : "web");
    });
    if (ok) console.log("[shortcut] mod+shift+c registered");
  })();
});

effect(() => {
  Menu.setApplicationMenu([
    {
      label: "File",
      submenu: [
        {
          label: "Start ComfyUI",
          disabled: !canStart(),
          onSelect: () => void start(),
        },
        {
          label: "Stop ComfyUI",
          disabled: !canStop(),
          onSelect: () => stop(),
        },
        { type: "separator" },
        { label: "Quit", role: "quit" },
      ],
    },
    {
      label: "View",
      submenu: [
        { label: "Dashboard", onSelect: () => tab.set("dashboard") },
        { label: "Web", onSelect: () => tab.set("web") },
        { label: "Models", onSelect: () => tab.set("models") },
        { label: "Settings", onSelect: () => tab.set("settings") },
      ],
    },
    {
      label: "Edit",
      submenu: [{ role: "copy" }, { role: "paste" }],
    },
  ]);
});

mount(() => <Shell />);
