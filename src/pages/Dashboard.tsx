import { Scroll, Text, View } from "nsh";
import { TextView } from "nsh/base";
import type { TextViewDocument } from "nsh/base";
import { Badge, Button, Card, CardTitle } from "../ui";
import {
  canStart,
  canStop,
  comfyDir,
  lines,
  queueLabel,
  queueProgress,
  queueRunning,
  serverUrl,
  start,
  status,
  stop,
} from "../comfy";

export function Dashboard() {
  return (
    <View class="flex-1 gap-4">
      <View class="flex-row items-center gap-3">
        <Button variant={canStart() ? "primary" : "secondary"} onPress={start} disabled={!canStart()}>
          Start
        </Button>
        <Button variant={canStop() ? "danger" : "ghost"} onPress={stop} disabled={!canStop()}>
          Stop
        </Button>
        <Text class="flex-1 text-right text-xs text-muted-foreground">{serverUrl()}</Text>
      </View>
      <Card>
        <CardTitle title="Server" />
        <View class="gap-2">
          <View class="flex-row items-center gap-2">
            <StatusDot />
            <Text class="text-sm text-foreground">{status()}</Text>
            {queueRunning() && (
              <Badge tone="warning">{queueLabel() || "running"}</Badge>
            )}
          </View>
          <Text class="text-xs text-muted-foreground">{comfyDir()}</Text>
          {queueProgress() !== null && (
            <View class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <View
                class="h-full rounded-full bg-primary transition-all duration-150"
                style={{ width: `${Math.round((queueProgress() ?? 0) * 100)}%` }}
              />
            </View>
          )}
        </View>
      </Card>
      <Card class="h-44 flex-1">
        <CardTitle title="Log" />
        <LogView />
      </Card>
    </View>
  );
}

function StatusDot() {
  const s = status();
  const tone =
    s === "ready"
      ? "bg-success"
      : s === "starting" || s === "stopping"
        ? "bg-warning"
        : s === "error"
          ? "bg-destructive"
          : "bg-muted-foreground/40";
  return <View class={`size-2 rounded-full ${tone}`} />;
}

function LogView() {
  const doc: TextViewDocument = {
    blocks:
      lines().length > 0
        ? [{ type: "codeBlock", code: lines().join("\n"), wrap: true }]
        : [],
  };
  return (
    <Scroll class="flex-1" contentClass="p-2">
      <TextView
        document={doc}
        class="text-xs text-muted-foreground"
        classes={{ codeBlock: "border-0 bg-transparent", codeBlockCode: "p-0 text-xs" }}
      />
      {lines().length === 0 && <Text class="p-2 text-xs text-muted-foreground/60">no output yet</Text>}
    </Scroll>
  );
}
