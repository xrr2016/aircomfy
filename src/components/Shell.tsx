import type { Signal } from "nsh";
import { Text, View } from "nsh";
import { Tab, Tabs } from "nsh/base";
import { Window } from "nsh/desktop";
import { Dashboard } from "../pages/Dashboard";
import { Models } from "../pages/Models";
import { Settings } from "../pages/Settings";
import { WebUI } from "../pages/WebUI";
import type { KubaiName } from "../ui";
import { KubaiIcon } from "../ui";
import { StatusBadge } from "./StatusBadge";

export type TabId = "dashboard" | "web" | "models" | "settings";

const TABS: { id: TabId; label: string; icon: KubaiName }[] = [
  { id: "dashboard", label: "Dashboard", icon: "gauge" },
  { id: "web", label: "Web", icon: "globe" },
  { id: "models", label: "Models", icon: "folder" },
  { id: "settings", label: "Settings", icon: "settings" },
];

export function Shell(props: { tab: Signal<TabId> }) {
  return (
    <Window
      id="main"
      title="AirComfy"
      titleBar={{ height: 40 }}
      minSize={{ width: 720, height: 520 }}
    >
      <View class="flex-1 flex-row bg-background">
        <View class="w-40 flex-col gap-1 border-r border-border bg-sidebar p-3 pt-1">
          <View
            class="flex-row items-center gap-2 pb-3"
            desktop={{ windowDrag: true }}
            style={{ height: 32 }}
          >
            <KubaiIcon name="wind" size={20} />
            <Text class="text-base font-semibold text-sidebar-foreground">
              AirComfy
            </Text>
          </View>
          <Tabs
            orientation="vertical"
            class="flex-1"
            accessibilityLabel="Sections"
          >
            {TABS.map((t) => (
              <Tab
                selected={props.tab() === t.id}
                onPress={() => props.tab.set(t.id)}
                class="group h-9 flex-row items-center gap-2.5 rounded-(--radius) px-2.5 transition-colors duration-150 hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring selected:bg-sidebar-primary"
              >
                <KubaiIcon name={t.icon} size={18} />
                <Text class="text-sm text-sidebar-foreground/70 group-selected:text-sidebar-primary-foreground">{t.label}</Text>
              </Tab>
            ))}
          </Tabs>
        </View>
        <View class="flex-1 flex-col gap-4 p-5 pt-1">
          <View
            class="flex-row items-center justify-end"
            desktop={{ windowDrag: true }}
            style={{ height: 32 }}
          >
            <StatusBadge />
          </View>
          {props.tab() === "dashboard" && <Dashboard />}
          {props.tab() === "web" && <WebUI />}
          {props.tab() === "models" && <Models />}
          {props.tab() === "settings" && <Settings />}
        </View>
      </View>
    </Window>
  );
}
