import { Text, View } from "nsh";

export function Empty(props: { title: string; hint?: string }) {
  return (
    <View class="flex-1 items-center justify-center gap-1 p-6">
      <Text class="text-sm font-medium text-muted-foreground">{props.title}</Text>
      {props.hint && <Text class="text-xs text-muted-foreground/70">{props.hint}</Text>}
    </View>
  );
}
