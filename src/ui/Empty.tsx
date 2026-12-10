import { Text, View } from "nsh";
import { KubaiIcon } from "./icons";
import type { KubaiName } from "./kubai";

export function Empty(props: { title: string; hint?: string; icon?: KubaiName }) {
  return (
    <View class="flex-1 items-center justify-center gap-3 p-6">
      {props.icon ? <KubaiIcon name={props.icon} size={40} /> : null}
      <View class="items-center gap-1">
        <Text class="text-sm font-medium text-muted-foreground">{props.title}</Text>
        {props.hint ? <Text class="text-xs text-muted-foreground/70">{props.hint}</Text> : null}
      </View>
    </View>
  );
}
