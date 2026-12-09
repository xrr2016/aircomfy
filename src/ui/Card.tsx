import { Text, View } from "nsh";
import type { JSX } from "nsh";

export function Card(props: { children?: JSX.Element; class?: string }) {
  return (
    <View class={`rounded-xl border border-border bg-card p-4 ${props.class ?? ""}`}>
      {props.children}
    </View>
  );
}

export function CardTitle(props: { title: string; trailing?: JSX.Element }) {
  return (
    <View class="mb-3 flex-row items-center justify-between">
      <Text class="text-sm font-semibold text-foreground">{props.title}</Text>
      {props.trailing}
    </View>
  );
}
