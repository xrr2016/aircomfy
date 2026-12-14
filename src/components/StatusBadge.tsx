import { Text, View } from "nsh";
import { t } from "nsh/i18n";
import { Badge } from "../ui";
import { canStop, status } from "../comfy";

type Tone = "neutral" | "success" | "warning" | "destructive";

const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
};

const STATUS_KEY = {
  idle: "status.idle",
  starting: "status.starting",
  ready: "status.ready",
  stopping: "status.stopping",
  stopped: "status.stopped",
  error: "status.error",
} as const;

export function StatusBadge(props: { compact?: boolean }) {
  const tone = (): Tone =>
    status() === "ready"
      ? "success"
      : status() === "starting" || status() === "stopping"
        ? "warning"
        : status() === "error"
          ? "destructive"
          : "neutral";
  const text = () => (canStop() ? t(STATUS_KEY[status()]) : t("status.off"));
  return props.compact ? (
    <View class="w-full items-center">
      <Text class={TONE_TEXT[tone()]} style={{ fontSize: 10, numberOfLines: 1 }}>
        {text()}
      </Text>
    </View>
  ) : (
    <Badge tone={tone()}>{text()}</Badge>
  );
}
