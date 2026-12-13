// The types of `nsh-system-controls`, the optional NSH module the `system-*` components draw
// their control with. An app that installs it (`nsh add nsh-system-controls`) gets these types
// generated from its Rust sources (`.nsh/types/nsh-system-controls.d.ts`); this repository does
// not depend on the module, so this file says just what a component here touches. Keep it in step
// with the module's README when a prop is added there.
import type { ComponentHostProps, JSX } from "nsh";

/** One segment of a `SegmentedControl`. */
export interface SegmentedControlItem {
  /** Its title: what the segment shows and what VoiceOver says. */
  title: string;
  /** An SF Symbol's name, shown in place of the title. */
  icon?: string | null;
  /** The user cannot choose it (default false). */
  disabled?: boolean;
}

/** A row of segments; the platform's segmented control. */
export interface SegmentedControlProps extends ComponentHostProps {
  /** The segments, in order (default none). */
  items?: SegmentedControlItem[];
  /** The selected segment, by index (default 0; one past the segments selects none). */
  selectedIndex?: number;
  /** No segment can be chosen (default false). */
  disabled?: boolean;
  /** The user chose another segment: its index. */
  onChange?: (event: { index: number }) => void;
}

/** An on / off switch; the platform's switch. */
export interface SwitchProps extends Omit<ComponentHostProps, "accessibilityLabel"> {
  /** On or off (default off). */
  checked?: boolean;
  /** It cannot be flipped (default false). */
  disabled?: boolean;
  /** What screen readers say with the switch's state. */
  accessibilityLabel?: string | null;
  /** The user flipped the switch: the value it asks for. */
  onChange?: (event: { checked: boolean }) => void;
}

/** What a `DateTimePicker` picks. */
export type DateTimePickerMode = "date" | "time" | "dateTime";

/** A day, a time of day, or both; the platform's date and time picker. */
export interface DateTimePickerProps extends Omit<ComponentHostProps, "accessibilityLabel"> {
  /** What it picks: a day (default), a time of day or both. */
  mode?: DateTimePickerMode;
  /** The value shown, in the mode's form (`"2026-11-17"`, `"09:30"`, `"2026-11-17T09:30"`). */
  value?: string | null;
  /** The earliest value the user can pick, in the mode's form. */
  min?: string | null;
  /** The latest value the user can pick, in the mode's form. */
  max?: string | null;
  /** The minutes offered are this many apart (default 1): 1 to 30, a divisor of 60. */
  minuteInterval?: number;
  /** It cannot be changed (default false). */
  disabled?: boolean;
  /** What screen readers say with its value. */
  accessibilityLabel?: string | null;
  /** The user picked a value, in the mode's form. */
  onChange?: (event: { value: string }) => void;
}

/** Draws the platform's segmented control (iOS and Mac Catalyst). */
export declare const SegmentedControl: (props: SegmentedControlProps) => JSX.Element;
/** Draws the platform's switch (iOS and Android). */
export declare const Switch: (props: SwitchProps) => JSX.Element;
/** Draws the platform's date and time picker (iOS and Android). */
export declare const DateTimePicker: (props: DateTimePickerProps) => JSX.Element;
