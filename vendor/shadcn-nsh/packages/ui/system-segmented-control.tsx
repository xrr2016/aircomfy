// SystemSegmentedControl: the system's segmented control on iOS (`nsh-system-controls`), this
// library's `Tabs` as a segmented list everywhere else, behind one set of props.
import type { StyleProp, ViewStyle } from "nsh";
import { platform } from "nsh";
import {
  SegmentedControl as SystemSegmentedControlControl,
  type SegmentedControlItem,
  type SegmentedControlProps as SystemSegmentedControlControlProps,
} from "nsh-system-controls";

import { baseChange, type ChangeDetails } from "./lib/state";
import { Tabs, TabsList, TabsTrigger, type TabsSize } from "./tabs";

/** One segment: the value it stands for and the words it shows. */
export type SystemSegmentedItem = {
  /** What `value` holds while this segment is chosen. */
  value: string;
  /** What the segment shows. */
  label: string;
  /** The user cannot choose it (default false). */
  disabled?: boolean;
};

/**
 * The props of a `SystemSegmentedControl`: one value on every platform, so an app swaps the import
 * and keeps its code.
 *
 * `items`, `value`, `onValueChange`, `disabled`, `accessibilityLabel`, `class`, `classList`,
 * `style` and `testID` mean the same thing wherever the control comes from. The props only the
 * drawn list has — `size` and `fill` — are honored where the list is drawn and ignored on the
 * system's, which is sized by the system and shares its width among the segments itself.
 */
export type SystemSegmentedControlProps = {
  /** The segments, in order. */
  items: readonly SystemSegmentedItem[];
  /** The chosen segment's `value` (controlled). */
  value: string;
  /** The user chose a segment: its `value`, and why (`details.reason` is `"none"`, as this
   * control has reasons of its own and reports none yet). */
  onValueChange?: (value: string, details: ChangeDetails) => void;
  /** No segment can be chosen (default false). */
  disabled?: boolean;
  /** The theme's small control height (`sm`), or its control height; where the list is drawn.
   * @default "default"
   */
  size?: TabsSize;
  /** The segments share the room they are given, where the list is drawn. */
  fill?: boolean;
  /** What screen readers call the control ("Sections"), where the list is drawn. */
  accessibilityLabel?: string | null;
  /** Tailwind classes on the control. */
  class?: string;
  /** Tailwind classes toggled on the control. */
  classList?: Record<string, boolean | null | undefined>;
  /** The control's own style, over the look's. */
  style?: StyleProp<ViewStyle>;
  /** The id UI tests find the control by. */
  testID?: string;
};

/** The platforms whose segmented control `nsh-system-controls` draws, decided once for the module. */
const system = platform.os === "ios";

/** A segmented control: the system's on iOS, this library's list everywhere else. */
export function SystemSegmentedControl(props: SystemSegmentedControlProps) {
  return system ? <SystemBranch props={props} /> : <ListBranch props={props} />;
}

/**
 * The system's segmented control, given this library's props: the value becomes a segment's
 * index here, and the index the user picks becomes a value there.
 */
function SystemBranch(props: { props: SystemSegmentedControlProps }) {
  const own = props.props;
  const items: SegmentedControlItem[] = own.items.map((item) => ({
    title: item.label,
    disabled: item.disabled,
  }));
  const systemProps: SystemSegmentedControlControlProps = {
    class: own.class,
    classList: own.classList,
    style: own.style,
    testID: own.testID,
    accessibilityLabel: own.accessibilityLabel ?? undefined,
    items: items,
    // One past the end selects nothing: a value no item has is a control with no choice.
    selectedIndex: own.items.findIndex((item) => item.value === own.value),
    disabled: own.disabled,
    onChange: (event) => {
      const item = own.items[event.index];
      if (item) own.onValueChange?.(item.value, baseChange());
    },
  };
  return <SystemSegmentedControlControl {...systemProps} />;
}

/**
 * The library's list, given this library's props: a `Tabs` root holding one trigger per segment,
 * in a `TabsList` of the `default` (pill) variant. The list is the control; it has no panels.
 */
function ListBranch(props: { props: SystemSegmentedControlProps }) {
  const own = props.props;
  return (
    <Tabs value={own.value} onValueChange={own.onValueChange} style={own.style}>
      <TabsList
        size={own.size ?? "default"}
        fill={own.fill}
        class={own.class}
        classList={own.classList}
        testID={own.testID}
        accessibilityLabel={own.accessibilityLabel}
      >
        <Each of={own.items} key={(item) => item.value}>
          {(item) => (
            <TabsTrigger value={item().value} disabled={item().disabled || own.disabled}>
              {item().label}
            </TabsTrigger>
          )}
        </Each>
      </TabsList>
    </Tabs>
  );
}
