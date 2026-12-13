// SystemDateTimePicker: the system's date and time picker on iOS and Android
// (`nsh-system-controls`), the library's date picker and time field everywhere else, behind one
// value.
import type { StyleProp, ViewStyle } from "nsh";
import { platform } from "nsh";
import {
  DateTimePicker as SystemDateTimePickerControl,
  type DateTimePickerMode,
  type DateTimePickerProps as SystemDateTimePickerControlProps,
} from "nsh-system-controls";

import { DatePicker, DatePickerContent, DatePickerTrigger, type DateMatcher } from "./date-picker";
import { baseChange, type ChangeDetails } from "./lib/state";
import { TimeField } from "./time-field";

/** What a `SystemDateTimePicker` picks: a day, a time of day, or both. */
export type SystemDateTimePickerMode = DateTimePickerMode;

/**
 * The props of a `SystemDateTimePicker`: one value on every platform, so an app swaps the import
 * and keeps its code.
 *
 * The value is a wall-clock string in the mode's form — `"2026-11-17"` for a day, `"09:30"` for a
 * time, `"2026-11-17T09:30"` for both — as `nsh/base`'s `DatePicker` and `TimeField` write it, so
 * an app's state does not change shape with the platform. `null` is no value: the system's picker
 * then shows the present day and time, and the drawn one its placeholder.
 *
 * `mode`, `value`, `onChange`, `min`, `max`, `disabled` and `accessibilityLabel` mean the same
 * thing wherever the picker comes from. Where the library draws it, the picker is a popup: the
 * props that place and style a popup (`placement`, `align`, `offset`, `margin`, `popupStyle`,
 * `numberOfMonths`, `firstDayOfWeek`, `hourCycle`, `cleanable`, `presets`) are the drawn one's
 * alone, and the system's ignores them. `minuteInterval` reaches the system's picker only: the
 * drawn one steps minutes at full precision, and a value a coarser step would rule out is the
 * app's to reject.
 */
export type SystemDateTimePickerProps = {
  /** What it picks: a day, a time of day, or both.
   * @default "date"
   */
  mode?: SystemDateTimePickerMode;
  /** The value, in the mode's form (controlled). `null` is none. */
  value: string | null;
  /** The user picked a value, in the mode's form; `details` says how (`reason: "none"`: the
   * system's picker and `nsh/base` carry no reason for a choice). */
  onValueChange?: (value: string, details: ChangeDetails) => void;
  /** The earliest value the user can pick, in the mode's form. */
  min?: string | null;
  /** The latest value the user can pick, in the mode's form. */
  max?: string | null;
  /** The minutes offered are this many apart: 1 to 30, a divisor of 60. The system's picker only. */
  minuteInterval?: number;
  /** It cannot be changed (default false). */
  disabled?: boolean;
  /** What screen readers say with its value: what it sets ("Due date"). */
  accessibilityLabel?: string | null;
  /** Tailwind classes on the picker's trigger, or on the time field. */
  class?: string;
  /** The picker's own style, over the look's. */
  style?: StyleProp<ViewStyle>;
  /** The id UI tests find the picker by. */
  testID?: string;
};

/** The platforms whose picker `nsh-system-controls` draws, decided once for the module. */
const system = platform.os === "ios" || platform.os === "android";

/** A date and time picker: the system's on iOS and Android, this library's controls elsewhere. */
export function SystemDateTimePicker(props: SystemDateTimePickerProps) {
  return system ? <SystemBranch props={props} /> : <LibraryBranch props={props} />;
}

/** The system's picker, given this library's props: every prop it honors passes through. */
function SystemBranch(props: { props: SystemDateTimePickerProps }) {
  const own = props.props;
  const systemProps: SystemDateTimePickerControlProps = {
    class: own.class,
    style: own.style,
    testID: own.testID,
    mode: own.mode ?? "date",
    value: own.value,
    min: own.min,
    max: own.max,
    minuteInterval: own.minuteInterval,
    disabled: own.disabled,
    accessibilityLabel: own.accessibilityLabel,
    onChange: (event) => own.onValueChange?.(event.value, baseChange()),
  };
  return <SystemDateTimePickerControl {...systemProps} />;
}

/**
 * The library's picker, given this library's props: a `TimeField` for a time of day, a `DatePicker`
 * (its popup holding the calendar and, for both, a time row) for a day or both.
 */
function LibraryBranch(props: { props: SystemDateTimePickerProps }) {
  const own = props.props;
  const mode = () => own.mode ?? "date";
  return mode() === "time" ? <TimeBranch props={own} /> : <DayBranch props={own} />;
}

/** A time of day in the library's `TimeField`, its bounds kept. */
function TimeBranch(props: { props: SystemDateTimePickerProps }) {
  const own = props.props;
  return (
    <TimeField
      value={own.value ?? undefined}
      min={own.min ?? undefined}
      max={own.max ?? undefined}
      disabled={own.disabled}
      accessibilityLabel={own.accessibilityLabel}
      class={own.class}
      style={own.style}
      testID={own.testID}
      onChange={(event) => own.onValueChange?.(event.value, baseChange())}
    />
  );
}

/** A day, or a day and a time, in the library's `DatePicker` and its popup. */
function DayBranch(props: { props: SystemDateTimePickerProps }) {
  const own = props.props;
  // The bounds a calendar honors are the days it does not let the user pick: `min` and `max` are
  // its `before` and `after`, each the day it falls on, since a calendar bounds days and not times.
  const day = (value: string | null | undefined) =>
    value == null ? undefined : value.slice(0, 10);
  const bounds = (): DateMatcher | undefined => {
    if (own.min == null && own.max == null) return undefined;
    return { before: day(own.min), after: day(own.max) };
  };
  const picked = (value: string | null) => {
    if (value != null) own.onValueChange?.(value, baseChange());
  };
  return (
    <DatePicker
      value={own.value}
      disabled={own.disabled}
      onValueChange={(next) => {
        // A single date (or a day and a time) is one string; a range is not this picker's.
        picked(typeof next === "string" ? next : Array.isArray(next) ? (next[0] ?? null) : null);
      }}
    >
      <DatePickerTrigger
        class={own.class}
        style={own.style}
        testID={own.testID}
        accessibilityLabel={own.accessibilityLabel ?? undefined}
      />
      <DatePickerContent
        disabledMatcher={bounds()}
        timePrecision={own.mode === "dateTime" ? "minute" : undefined}
      />
    </DatePicker>
  );
}
