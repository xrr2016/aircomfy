import { Text, View } from "nsh";

type Tone = "neutral" | "success" | "warning" | "destructive";

const TONE_CLASSES: Record<Tone, { root: string; label: string }> = {
  neutral: { root: "bg-muted", label: "text-muted-foreground" },
  success: { root: "bg-success/15", label: "text-success" },
  warning: { root: "bg-warning/15", label: "text-warning" },
  destructive: { root: "bg-destructive/15", label: "text-destructive" },
};

export function Badge(props: { tone?: Tone; children: string }) {
  const t = TONE_CLASSES[props.tone ?? "neutral"];
  return (
    <View class={`flex-row items-center rounded-full px-2 py-0.5 ${t.root}`}>
      <Text class={`text-xs font-medium ${t.label}`}>{props.children}</Text>
    </View>
  );
}
