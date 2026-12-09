import { Text } from "nsh";
import type { JSX } from "nsh";
import { Tab, Tabs } from "nsh/base";

export interface SegmentedItem {
  value: string;
  label: string;
}

export function Segmented(props: {
  value: string;
  onChange: (value: string) => void;
  items: readonly SegmentedItem[];
  accessibilityLabel: string;
  class?: string;
}): JSX.Element {
  return (
    <Tabs
      orientation="horizontal"
      accessibilityLabel={props.accessibilityLabel}
      indicatorClass="absolute inset-y-1 rounded-(--radius) bg-primary"
      class={`relative h-9 flex-row items-center rounded-(--radius) border border-border bg-muted/40 p-1 ${props.class ?? ""}`}
    >
      {props.items.map((item) => (
        <Tab
          selected={props.value === item.value}
          onPress={() => props.onChange(item.value)}
          class="group h-7 flex-row items-center justify-center rounded-(--radius) px-3 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Text class="text-xs font-medium text-muted-foreground group-selected:text-primary-foreground">
            {item.label}
          </Text>
        </Tab>
      ))}
    </Tabs>
  );
}
