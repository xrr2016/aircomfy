import { Text, View } from "nsh";
import { Icon } from "./icons";
import type { IconName } from "./icons";

export function Empty(props: { title: string; hint?: string; icon?: IconName }) {
  return (
    <View class="flex-1 items-center justify-center gap-3 p-8">
      {props.icon ? <Icon name={props.icon} size={32} /> : null}
      <View class="max-w-80 items-center gap-1">
        <Text class="text-sm font-medium text-foreground">{props.title}</Text>
        {props.hint ? <Text class="text-xs text-muted-foreground">{props.hint}</Text> : null}
      </View>
    </View>
  );
}
