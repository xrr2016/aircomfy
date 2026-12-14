import { View } from "nsh";
import { t } from "nsh/i18n";
import { Button } from "../ui";
import type { IconName } from "../ui";
import { canRestart, restart } from "../comfy";

export type TabId = "workflows" | "plugins" | "models" | "prompts" | "outputs";

export const NAV: { id: TabId; labelKey: "nav.workflows" | "nav.plugins" | "nav.models" | "nav.prompts" | "nav.outputs"; icon: IconName }[] = [
  { id: "workflows", labelKey: "nav.workflows", icon: "workflow" },
  { id: "plugins", labelKey: "nav.plugins", icon: "plug" },
  { id: "models", labelKey: "nav.models", icon: "folder" },
  { id: "prompts", labelKey: "nav.prompts", icon: "save" },
  { id: "outputs", labelKey: "nav.outputs", icon: "download" },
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
        {t("common.restart")}
      </Button>
      <Button
        icon="sync"
        size="mini"
        variant="secondary"
        onPress={props.onRefresh}
        disabled={props.refreshDisabled}
      >
        {t("common.refresh")}
      </Button>
    </View>
  );
}
