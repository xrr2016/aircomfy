import type { JSX, Signal } from "nsh";
import {
  Animated,
  createAnimatedValue,
  Easing,
  effect,
  keymap,
  reduceMotion,
  signal,
  Storage,
  Text,
  untracked,
  View,
} from "nsh";
import { Tab, Tabs, Tooltip } from "nsh/base";
import { Application, isAvailable, Window } from "nsh/desktop";
import { Canvas } from "../pages/Canvas";
import { Models } from "../pages/Models";
import { Plugins } from "../pages/Plugins";
import { Settings } from "../pages/Settings";
import { Workflows } from "../pages/Workflows";
import type { KubaiName } from "../ui";
import { IconButton, KubaiIcon } from "../ui";
import { StatusBadge } from "./StatusBadge";

export type TabId = "canvas" | "models" | "workflows" | "plugins" | "settings";

const TABS: { id: TabId; label: string; icon: KubaiName }[] = [
  { id: "canvas", label: "Canvas", icon: "globe" },
  { id: "workflows", label: "Workflows", icon: "workflow" },
  { id: "plugins", label: "Plugins", icon: "plug" },
  { id: "models", label: "Models", icon: "folder" },
  { id: "settings", label: "Settings", icon: "settings" },
];

const SIDEBAR_WIDTH = 184;
const RAIL_WIDTH = 64;
const SIDEBAR_KEY = "sidebarOpen";

export const sidebarOpen = signal(true);
const sidebarRestored = signal(false);

void Storage.getItem(SIDEBAR_KEY)
  .then((open) => {
    if (open !== null) sidebarOpen.set(open === "true");
  })
  .finally(() => sidebarRestored.set(true));

if (isAvailable) {
  Application.on("quit", () => Storage.setItem(SIDEBAR_KEY, String(untracked(sidebarOpen))));
}

export function toggleSidebar() {
  sidebarOpen.set(!untracked(sidebarOpen));
}

function SidebarTip() {
  return (
    <Tooltip placement="right">
      <View class="flex-row items-center gap-2 rounded-(--radius) bg-foreground px-2 py-1">
        <Text class="text-xs text-background">Toggle sidebar</Text>
        <Text class="text-xs text-background/70">{keymap.label("mod+b")}</Text>
      </View>
    </Tooltip>
  );
}

function SidebarToggle(props: { testID: string }) {
  return (
    <IconButton
      icon="sidebar"
      label="Toggle sidebar"
      selected={sidebarOpen()}
      onPress={toggleSidebar}
      testID={props.testID}
      tooltip={<SidebarTip />}
    />
  );
}

/** The collapsed sidebar: the same sections, as icons. */
function RailNav(props: { tab: Signal<TabId> }) {
  return (
    <View class="flex-1 flex-col items-center gap-1 p-2 pt-1">
      <KubaiIcon name="wind" size={20} />
      <SidebarToggle testID="rail-toggle" />
      <View class="my-1 h-px w-6 bg-border" />
      <Tabs orientation="vertical" class="items-center gap-1" accessibilityLabel="Sections">
        {TABS.map((t) => (
          <Tab
            selected={props.tab() === t.id}
            onPress={() => props.tab.set(t.id)}
            accessibilityLabel={t.label}
            testID={`rail-tab-${t.id}`}
            tooltip={
              <Tooltip placement="right">
                <View class="rounded-(--radius) bg-foreground px-2 py-1">
                  <Text class="text-xs text-background">{t.label}</Text>
                </View>
              </Tooltip>
            }
            class={`group size-9 items-center justify-center rounded-(--radius) transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-sidebar-ring ${props.tab() === t.id ? "bg-sidebar-primary" : "hover:bg-sidebar-accent"}`}
          >
            <KubaiIcon name={t.icon} size={18} />
          </Tab>
        ))}
      </Tabs>
      <View class="flex-1" />
      <StatusBadge compact />
    </View>
  );
}

/** The pane keeps its width through the slide, so the WebView lays out once:
 * hiding, it grows to the rail's inset and moves off by the difference, then
 * slides back; showing, it slides off the rail and takes its inset when there. */
function ContentPane(props: { children: JSX.Element }) {
  const paneInset = signal(sidebarOpen() ? SIDEBAR_WIDTH : RAIL_WIDTH);
  const slide = createAnimatedValue(0);
  let first = true;
  effect(() => {
    if (!sidebarRestored()) return;
    const open = sidebarOpen();
    if (first) {
      first = false;
      paneInset.set(open ? SIDEBAR_WIDTH : RAIL_WIDTH);
      return;
    }
    void slide.stop();
    const timing = { duration: reduceMotion() ? 0 : 220, easing: Easing.out(Easing.cubic) };
    const distance = SIDEBAR_WIDTH - RAIL_WIDTH;
    if (!open) {
      paneInset.set(RAIL_WIDTH);
      slide.set(distance);
      Animated.timing(slide, { ...timing, toValue: 0 }).start();
      return;
    }
    slide.set(0);
    Animated.timing(slide, { ...timing, toValue: distance }).start(({ finished }) => {
      if (!finished || !untracked(sidebarOpen)) return;
      paneInset.set(SIDEBAR_WIDTH);
      slide.set(0);
    });
  });
  return (
    <View
      testID="content-pane"
      class="bg-background p-5 pt-1"
      style={{ flex: 1, marginStart: paneInset(), translate: [slide, 0] }}
    >
      <View class="absolute bg-border" style={{ top: 0, bottom: 0, start: -1, width: 1 }} />
      {props.children}
    </View>
  );
}

export function Root(props: { tab: Signal<TabId> }) {
  keymap.bind("mod+b", toggleSidebar);
  return (
    <Window
      id="main"
      title="AirComfy"
      titleBar={{ height: 40 }}
      defaultSize={{ width: 1280, height: 720 }}
      minSize={{ width: 720, height: 520 }}
    >
      <View class="flex-1 bg-background">
        <View
          class="border-r border-border bg-sidebar"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            start: 0,
            width: sidebarOpen() ? SIDEBAR_WIDTH : RAIL_WIDTH,
          }}
        >
          <If when={sidebarOpen()} else={<RailNav tab={props.tab} />}>
            <View class="flex-1 flex-col gap-1 p-3 pt-1">
              <View
                class="flex-row items-center gap-2 pb-3"
                desktop={{ windowDrag: true }}
                style={{ height: 32 }}
              >
                <KubaiIcon name="wind" size={20} />
                <Text
                  class="flex-1 text-base font-semibold text-sidebar-foreground"
                  style={{ numberOfLines: 1 }}
                >
                  AirComfy
                </Text>
                <SidebarToggle testID="sidebar-toggle" />
              </View>
              <Tabs orientation="vertical" class="flex-1" accessibilityLabel="Sections">
                {TABS.map((t) => (
                  <Tab
                    selected={props.tab() === t.id}
                    onPress={() => props.tab.set(t.id)}
                    class={`group h-9 flex-row items-center gap-2.5 rounded-(--radius) px-2.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-sidebar-ring ${props.tab() === t.id ? "bg-sidebar-primary" : "hover:bg-sidebar-accent"}`}
                  >
                    <KubaiIcon name={t.icon} size={18} />
                    <Text class="text-sm text-sidebar-foreground/70 group-selected:text-sidebar-primary-foreground">
                      {t.label}
                    </Text>
                  </Tab>
                ))}
              </Tabs>

              <StatusBadge />
            </View>
          </If>
        </View>
        <ContentPane>
          <View class="flex-1 flex-col">
            <View
              class="flex-1"
              style={{ display: props.tab() === "canvas" ? undefined : "none" }}
            >
              <Canvas />
            </View>
            <View
              class="flex-1"
              style={{ display: props.tab() === "models" ? undefined : "none" }}
            >
              <Models />
            </View>
            <View
              class="flex-1"
              style={{ display: props.tab() === "workflows" ? undefined : "none" }}
            >
              <Workflows active={() => props.tab() === "workflows"} />
            </View>
            <View
              class="flex-1"
              style={{ display: props.tab() === "plugins" ? undefined : "none" }}
            >
              <Plugins active={() => props.tab() === "plugins"} />
            </View>
            <View
              class="flex-1"
              style={{ display: props.tab() === "settings" ? undefined : "none" }}
            >
              <Settings />
            </View>
          </View>
        </ContentPane>
      </View>
    </Window>
  );
}
