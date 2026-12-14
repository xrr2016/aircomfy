import { View } from "nsh";
import { Button } from "../ui";
import type { IconName } from "../ui";
import { canRestart, restart } from "../comfy";

export type TabId = "workflows" | "plugins" | "models" | "prompts" | "outputs";

export const NAV: { id: TabId; label: string; icon: IconName }[] = [
  { id: "workflows", label: "Workflows", icon: "workflow" },
  { id: "plugins", label: "Plugins", icon: "plug" },
  { id: "models", label: "Models", icon: "folder" },
  { id: "prompts", label: "Prompts", icon: "save" },
  { id: "outputs", label: "Outputs", icon: "download" },
];

type Props = {
  onRefresh: () => void;
  refreshDisabled: boolean;
};

/** The ComfyUI server controls (restart / refresh), centered in the status bar. */
export function ComfyControls(props: Props) {
  return (
    <View class="flex-row items-center gap-1">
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
        icon="sync"
        size="mini"
        variant="secondary"
        onPress={props.onRefresh}
        disabled={props.refreshDisabled}
      >
        Refresh
      </Button>
    </View>
  );
}
