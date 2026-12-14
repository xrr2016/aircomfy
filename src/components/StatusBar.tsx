import { Text, View } from "nsh";
import { t } from "nsh/i18n";
import { Badge, Button } from "../ui";
import { queueLabel, queueProgress, queueRunning, serverUrl, status } from "../comfy";
import { UpdateBar } from "./UpdateBar";
import { ComfyControls } from "./ComfyControls";
import type { Signal } from "nsh";

type Props = {
  showLog: Signal<boolean>;
  onRefresh: () => void;
  refreshDisabled: boolean;
};

export function StatusBar(props: Props) {
  return (
    <View class="grid grid-cols-3 items-center px-2 h-7">
      <View class="h-full justify-self-start flex-row items-center gap-2">
        <Button
          icon="terminal"
          size="mini"
          variant={props.showLog() ? "secondary" : "ghost"}
          onPress={() => props.showLog.set(!props.showLog())}
          selected={props.showLog()}
          accessibilityLabel={props.showLog() ? t("log.hide") : t("log.show")}
          testID="toggle-log"
        ></Button>
        {queueRunning() && (
          <View class="flex-row items-center gap-2">
            <Badge tone="warning">{queueLabel() || t("status.running")}</Badge>
            {queueProgress() !== null && (
              <View class="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                <View
                  class="h-full rounded-full bg-primary transition-all duration-150"
                  style={{
                    width: `${Math.round((queueProgress() ?? 0) * 100)}%`,
                  }}
                />
              </View>
            )}
          </View>
        )}
        {status() === "ready" && (
          <Text class="text-xs text-muted-foreground">{serverUrl()}</Text>
        )}
      </View>

      <View class="h-full justify-self-center flex-row items-center">
        <ComfyControls
          onRefresh={props.onRefresh}
          refreshDisabled={props.refreshDisabled}
        />
      </View>

      <View class="h-full justify-self-end flex-row items-center">
        <UpdateBar />
      </View>
    </View>
  );
}
