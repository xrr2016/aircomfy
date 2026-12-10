import { Text, View } from "nsh";

export function Spinner(props: { label?: string }) {
  return (
    <View class="flex-row items-center justify-center gap-2 p-6">
      <View class="size-4 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" />
      {props.label ? <Text class="text-xs text-muted-foreground">{props.label}</Text> : null}
    </View>
  );
}
