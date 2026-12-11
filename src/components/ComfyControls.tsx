import { View } from "nsh";
import type { Signal } from "nsh";
import { Button, IconButton } from "../ui";
import type { KubaiName } from "../ui";
import { canRestart, canStop, restart, stop } from "../comfy";

export type TabId = "workflows" | "nodes" | "models";

export const NAV: { id: TabId; label: string; icon: KubaiName }[] = [
  { id: "workflows", label: "Workflows", icon: "workflow" },
  { id: "nodes", label: "Nodes", icon: "plug" },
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
    <View class="grid grid-cols-3 items-center">
      <View class="justify-self-start flex items-center">
        <Button
          icon="sync"
          size="mini"
          variant="secondary"
          onPress={restart}
          disabled={!canRestart()}
        >
          Restart
        </Button>
        <Button
          size="mini"

          icon={canStop() ? "stop-inverse" : "stop"}
          variant={canStop() ? "danger" : "ghost"}
          onPress={stop}
          disabled={!canStop()}
        >
          Stop
        </Button>
        <Button
          icon="sync"
          size="mini"
          variant="secondary"
          onPress={props.onRefresh}
          disabled={props.refreshDisabled}
        >
          Refresh
        </Button>
      </View>

      <View
        class="justify-self-center flex justify-center gap-1"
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

      <View class="justify-self-end">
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
