import { Text, View } from "nsh";
import { Badge } from "../ui";
import { canStop, status } from "../comfy";

type Tone = "neutral" | "success" | "warning" | "destructive";

const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
};

export function StatusBadge(props: { compact?: boolean }) {
  const tone = (): Tone =>
    status() === "ready"
      ? "success"
      : status() === "starting" || status() === "stopping"
        ? "warning"
        : status() === "error"
          ? "destructive"
          : "neutral";
  const text = () => (canStop() ? status() : "off");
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
