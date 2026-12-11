import { View } from "nsh";
import type { Signal } from "nsh";
import { Button, IconButton } from "../ui";
import type { KubaiName } from "../ui";
import { canRestart, canStop, restart, stop } from "../comfy";

export type TabId = "workflows" | "plugins" | "models";

export const NAV: { id: TabId; label: string; icon: KubaiName }[] = [
  { id: "workflows", label: "Workflows", icon: "workflow" },
  { id: "plugins", label: "Plugins", icon: "plug" },
  { id: "models", label: "Models", icon: "folder" },
];

type Props = {
  openPanel: Signal<TabId | null>;
  showSettings: Signal<boolean>;
  onRefresh: () => void;
  refreshDisabled: boolean;
};

export function ComfyControls(props: Props) {
  return (
    <View class="relative flex items-center">
      <View class="flex items-center">
        <Button
          icon="sync"
          variant="secondary"
          onPress={restart}
          disabled={!canRestart()}
        >
          Restart
        </Button>
        <Button
          icon={canStop() ? "stop-inverse" : "stop"}
          variant={canStop() ? "danger" : "ghost"}
          onPress={stop}
          disabled={!canStop()}
        >
          Stop
        </Button>
        <Button
          icon="sync"
          size="sm"
          variant="secondary"
          onPress={props.onRefresh}
          disabled={props.refreshDisabled}
        >
          Refresh
        </Button>
      </View>

      <View
        class="absolute left-1/2 -translate-x-1/2 flex justify-center gap-1"
        accessibilityLabel="Sections"
      >
        {NAV.map((t) => (
          <Button
            icon={t.icon}
            size="sm"
            variant={props.openPanel() === t.id ? "secondary" : "ghost"}
            onPress={() =>
              props.openPanel.set(props.openPanel() === t.id ? null : t.id)
            }
            accessibilityLabel={t.label}
            testID={`nav-${t.id}`}
          >
            {t.label}
          </Button>
        ))}
      </View>

      <View class="absolute right-0">
        <IconButton
          icon="settings"
          label="Settings"
          selected={props.showSettings()}
          onPress={() => props.showSettings.set(!props.showSettings())}
          testID="nav-settings"
        />
      </View>
    </View>
  );
}
