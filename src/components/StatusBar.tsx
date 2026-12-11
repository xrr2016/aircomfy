import { Text, View } from "nsh";
import { Badge, Button } from "../ui";
import { queueLabel, queueProgress, queueRunning, serverUrl } from "../comfy";
import { UpdateBar } from "./UpdateBar";
import type { Signal } from "nsh";

type Props = {
  showLog: Signal<boolean>;
};

export function StatusBar(props: Props) {
  return (
    <View class="flex items-center gap-2 bg-black">
      <Button
        icon="terminal"
        size="mini"
        variant={props.showLog() ? "secondary" : "ghost"}
        onPress={() => props.showLog.set(!props.showLog())}
      >
        Log
      </Button>
      {queueRunning() && (
        <View class="flex-row items-center gap-2">
          <Badge tone="warning">{queueLabel() || "running"}</Badge>
          {queueProgress() !== null && (
            <View class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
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
      <Text class="text-xs text-muted-foreground">{serverUrl()}</Text>
      <View class="flex-1" />
      <UpdateBar />
    </View>
  );
}
