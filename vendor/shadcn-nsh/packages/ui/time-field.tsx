// A time field: the well of `timeFieldClass` and the segments of the date picker's time row, and the
// `TimeField` that wears them.

import type { ViewRef, ViewStyle } from "nsh";
import { reduceMotion, signal, split } from "nsh";
import { TimeField as BaseTimeField, type TimeFieldProps as BaseTimeFieldProps } from "nsh/base";

import { colors, feedback, motion, terminal } from "../theme";
import { TimeSegment, calendarLook } from "./lib/calendar-look";
import {
  buttonTriggerEdge,
  buttonTriggerFace,
  fieldLook,
  fieldSize,
  timeFieldClass,
  triggerIsButton,
} from "./lib/field-look";
import { joinFieldState, useFieldControl } from "./lib/field-state";
import { joinClass, lookClasses } from "./lib/look";
import { cssMotion } from "./lib/motion";
import { type Live, pointer, read } from "./lib/utils";

/**
 * `nsh/base`'s TimeField in the look of `timeFieldLook`, its segments and its `:` the ones of the
 * date picker's time row (`calendarLook.segmentClass`, `calendarLook.separator`, `TimeSegment`),
 * so a field on a page and the one in a calendar's popup read alike. Every base prop passes
 * through; `class`, `style`, `hoverStyle`, `focusWithinStyle`, `disabledStyle`, `segmentClass`,
 * `separatorStyle` and `renderSegment` go over the look's.
 *
 * Those come from the calendar's look (`lib/calendar-look`): a time field is the date picker's time
 * row, so the two read one look rather than each keeping a copy.
 *
 * Inside a `Field` it follows the field's `invalid` and `disabled`, and the field's `FieldLabel`
 * names it for screen readers.
 */
export type TimeFieldProps = BaseTimeFieldProps & {
  /** The id a `Label htmlFor` or a `FieldLabel` uses to reach this field. */
  id?: string;
};

/** A time of day, one segment at a time. */
export function TimeField(props: TimeFieldProps) {
  const [, rest] = split(props, [
    "id",
    "class",
    "style",
    "hoverStyle",
    "focusWithinStyle",
    "disabledStyle",
    "segmentClass",
    "separatorStyle",
    "renderSegment",
    "disabled",
    "accessibilityLabel",
    "ref",
  ]);
  const field = joinFieldState({ disabled: () => !!props.disabled });
  const fieldRef = signal<ViewRef | undefined>(undefined);
  // The field's one control: its label's text is its name, and a press on the label asks for the
  // keys through the field's own view (the segments keep their own focus inside it).
  const control = useFieldControl(props, {
    focus: () => {
      if (!field.disabled()) fieldRef()?.focus();
    },
  });
  const look = timeFieldLook({
    invalid: field.invalid,
    disabled: field.disabled,
  });
  return (
    <BaseTimeField
      {...rest}
      ref={(view) => {
        fieldRef.set(view ?? undefined);
        if (typeof props.ref === "function") props.ref(view);
      }}
      disabled={field.disabled()}
      accessibilityLabel={control.label()}
      accessibilityDescribedBy={control.describedBy()}
      class={joinClass(look.class, props.class)}
      style={[look.style, props.style ?? null]}
      hoverStyle={[look.hoverStyle ?? null, props.hoverStyle ?? null]}
      focusWithinStyle={[look.focusWithinStyle, props.focusWithinStyle ?? null]}
      disabledStyle={[look.disabledStyle, props.disabledStyle ?? null]}
      segmentClass={props.segmentClass ?? calendarLook.segmentClass}
      separatorStyle={[calendarLook.separator, props.separatorStyle ?? null]}
      renderSegment={props.renderSegment ?? ((segment) => <TimeSegment label={segment.label} />)}
    />
  );
}

/**
 * A time field's props (`class` and `style`, and the state styles a class cannot say): aligns the
 * well with `fieldLook()` so segments share the theme's field fill, corners, edge widths, and
 * smooth focus halo. Where the theme rests a picker as a standard button (`field.trigger`), the box
 * wears that button's face, edge, hover and focus ring instead.
 */
function timeFieldLook(o?: {
  invalid?: Live<boolean>;
  disabled?: Live<boolean>;
  style?: Live<ViewStyle>;
}) {
  const box = (): ViewStyle => ({
    height: fieldSize.height,
    // density: NSH Gallery's time well, 8 points in with a pointer and 12 on touch; the same
    // well `timeFieldClass` draws in a terminal.
    paddingHorizontal: pointer ? 8 : 12,
    ...read(o?.style),
  });
  const replaced = () => !!read(o?.disabled) && feedback.disabled.replaceFace;
  const well = fieldLook({
    invalid: o?.invalid,
    disabled: o?.disabled,
    style: box,
  });
  // A trigger that rests as a standard button wears that button's face, edge and danger edge; they
  // are classes on the field, so an app's `class` after them restyles them.
  const face = (): ViewStyle => ({
    flexDirection: "row",
    alignItems: "center",
    ...buttonTriggerFace(replaced() ? feedback.disabled.style : null),
    ...(read(o?.invalid) ? buttonTriggerEdge(colors.destructive) : {}),
    transitionProperty: reduceMotion() ? "none" : "border-color, background-color, opacity",
    ...cssMotion(motion.state),
    ...box(),
  });
  const buttonHover = (): ViewStyle | undefined =>
    read(o?.invalid) || read(o?.disabled) ? undefined : feedback.hoverSurface();
  return {
    get class(): string {
      if (terminal) return timeFieldClass();
      if (!triggerIsButton()) return well.class;
      return [lookClasses(face()).class, lookClasses(buttonHover(), "hover").class]
        .filter(Boolean)
        .join(" ");
    },
    get style(): ViewStyle {
      if (!triggerIsButton()) return well.style;
      // Only the layout and the motion a class cannot say are left of the face's style.
      return lookClasses(face()).rest ?? {};
    },
    get hoverStyle(): ViewStyle | undefined {
      if (!triggerIsButton()) return well.hoverStyle;
      return lookClasses(buttonHover()).rest;
    },
    get focusWithinStyle(): ViewStyle {
      return triggerIsButton() ? feedback.focusRing() : well.focusWithinStyle;
    },
    get disabledStyle(): ViewStyle {
      return well.disabledStyle;
    },
  };
}
