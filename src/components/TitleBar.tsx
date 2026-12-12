import { Image, Text, View } from "nsh";
import type { Signal } from "nsh";
import { Button as ButtonBase, TitleBar as TitleBarBase } from "nsh/base";
import { Button } from "../ui";
import { NAV } from "./ComfyControls";
import type { TabId } from "./ComfyControls";

/** The app mark: a dark tile with the yellow "A" of the icon. */
function AppMark() {
  return (
    <View
      class="items-center justify-center rounded"
      style={{ width: 18, height: 18, backgroundColor: "#0B0B0C" }}
    >
      <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFD43B" }}>
        A
      </Text>
    </View>
  );
}

/** A monochrome gear, drawn to match the system window-control glyphs: a
 *  single dark stroke with no fill or accent color. */
const GEAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#171717" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`;

function GearIcon() {
  return (
    <Image
      src={`data:image/svg+xml,${encodeURIComponent(GEAR_SVG)}`}
      class="object-contain"
      style={{ width: 16, height: 16 }}
    />
  );
}

type Props = {
  openPanel: Signal<TabId | null>;
  showSettings: Signal<boolean>;
};

/** The app's own title bar: the window frame is hidden, this row drags it.
 *  Left: app mark + name. Center: section nav. Right: settings, kept clear
 *  of the system window controls by the base TitleBar's padding. */
export function TitleBar(props: Props) {
  return (
    <TitleBarBase class="select-none bg-muted px-3" style={{ height: 32 }}>
      <View class="grid w-full grid-cols-3 items-center">
        <View class="flex-row items-center gap-2">
          <AppMark />
          <Text class="text-sm font-medium text-foreground">AirComfy</Text>
        </View>

        <View
          class="justify-self-center flex-row items-center gap-1"
          accessibilityLabel="Sections"
        >
          {NAV.map((t) => (
            <Button
              icon={t.icon}
              size="sm"
              variant={props.openPanel() === t.id ? "secondary" : "ghost"}
              onPress={() =>
                props.openPanel.set(
                  props.openPanel() === t.id ? null : t.id,
                )
              }
              accessibilityLabel={t.label}
              testID={`nav-${t.id}`}
            >
              {t.label}
            </Button>
          ))}
        </View>

        <View
          class="justify-self-end flex-row items-center"
          style={{ paddingRight: 150 }}
        >
          <ButtonBase
            onPress={() => props.showSettings.set(!props.showSettings())}
            accessibilityLabel="Settings"
            testID="nav-settings"
            class={`size-7 items-center justify-center rounded-md transition-colors duration-150 hover:bg-muted active:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring ${
              props.showSettings() ? "bg-muted" : ""
            }`}
          >
            <GearIcon />
          </ButtonBase>
        </View>
      </View>
    </TitleBarBase>
  );
}
