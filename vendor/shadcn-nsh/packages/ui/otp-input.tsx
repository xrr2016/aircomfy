// An OTP input: `OtpInput`. `otpCells` is shared; `otpCellLook` is private.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { StyleProp, ViewStyle } from "nsh";
import { signal, split } from "nsh";
import {
  OtpInput as BaseOtpInput,
  type OtpInputProps as BaseOtpInputProps,
  type OtpInputRef,
} from "nsh/base";

import { colors, control, font, terminal, type Tone, toneColor, toneTint } from "../theme";
import { wellEdgeClasses, fieldCornerClass, fieldDrawn, fieldEdgeClass } from "./lib/field-edge";
import { fieldDisabledClass, insetShade } from "./lib/field-look";
import { controlAccessibilityState, joinFieldState, useFieldControl } from "./lib/field-state";
import { joinClass, lookClasses, weightClass } from "./lib/look";
import { createRejectShake } from "./lib/motion";
import { type Live, pointer, read } from "./lib/utils";

/**
 * `nsh/base`'s OtpInput in the look of `otpCellLook`. Every base prop passes through; the cell
 * and caret props go over the look's.
 */
export type OtpInputProps = Omit<BaseOtpInputProps, "length"> & {
  /** How many cells the code has: one per digit (`nsh/base`'s `length`, which is required there). */
  maxLength: number;
  /** The id a `Label htmlFor` or a `FieldLabel` uses to focus this code field. */
  id?: string;
  /** A cell's size classes (`otpCells` by default).
   * @default otpCells
   */
  cells?: string;
  /** Edged in the danger tone, its focus edge too. A wrapping `Field` is invalid too.
   * @default false
   */
  invalid?: boolean;
  /** A verdict: every cell edged and tinted in its tone. */
  tone?: Live<Tone | undefined>;
  /**
   * Shakes the cells each time this becomes a new number (a code the check refused). The tone
   * only recolours them. Less motion plays nothing.
   */
  reject?: number;
};

/** A one-time code's cells. */
export function OtpInput(props: OtpInputProps) {
  const [, rest] = split(props, [
    "id",
    "maxLength",
    "ref",
    "class",
    "groupClass",
    "cells",
    "invalid",
    "tone",
    "reject",
    "style",
    "cellClass",
    "cellStyle",
    "caretClass",
    "caretStyle",
    "accessibilityLabel",
    "accessibilityState",
  ]);
  const field = joinFieldState({
    invalid: () => !!props.invalid,
    disabled: () => !!props.disabled,
  });
  const fieldRef = signal<OtpInputRef | undefined>(undefined);
  // A `FieldLabel` or a `Label htmlFor` names it; the app's own name wins.
  const control = useFieldControl(props, {
    focus: () => {
      if (!field.disabled()) fieldRef()?.focus();
    },
  });
  const look = otpCellLook({
    cells: props.cells,
    invalid: field.invalid,
    tone: props.tone,
  });
  const shake = createRejectShake(() => props.reject);
  // An idle field passes no style of its own: an empty transform would be a different box to the
  // look spread on `nsh/base` in the reference page.
  const fieldStyle = (): StyleProp<ViewStyle> | undefined => {
    const moved = shake.style();
    return props.style || moved ? [props.style ?? null, moved] : undefined;
  };
  return (
    <BaseOtpInput
      {...rest}
      ref={(otp) => {
        fieldRef.set(otp);
        if (typeof props.ref === "function") props.ref(otp);
      }}
      disabled={field.disabled()}
      length={props.maxLength}
      accessibilityLabel={control.label()}
      accessibilityDescribedBy={control.describedBy()}
      accessibilityState={controlAccessibilityState(field, props)}
      style={fieldStyle()}
      class={joinClass(fit, props.class)}
      groupClass={joinClass(fit, props.groupClass)}
      cellClass={joinClass(look.cellClass, props.cellClass)}
      cellStyle={[look.cellStyle, props.cellStyle ?? null]}
      caretClass={joinClass(look.caretClass, props.caretClass)}
      caretStyle={[look.caretStyle, props.caretStyle ?? null]}
    />
  );
}

// Shared OTP primitives

/**
 * The cells of a code of six: 36 × 44 with a pointer, 44 × 52 on a touch screen — NSH Gallery's
 * cells, each the width of its digit and a touch taller than `metrics.height` holds. They narrow
 * together (`shrink min-w-0`) where the code is wider than the room it has, a narrow phone's card.
 *
 * density: NSH Gallery's cells, the digit at 18 with a pointer and 20 on touch; no `metrics.height`
 * step is 44/52 and no type role is 18/20, so the digit is sized to its cell.
 */
export const otpCells = pointer
  ? "w-9 h-11 text-lg shrink min-w-0" // font: a code's digit is sized to its cell.
  : "w-11 h-13 text-xl shrink min-w-0"; // font: a code's digit is sized to its cell.

// Private helpers & looks

/** Options of `otpCellLook`. */
interface OtpCellOptions {
  /** A cell's size classes (`otpCells` by default; a PIN's are larger). */
  cells?: string;
  /** A verdict: every cell edged and tinted in its tone (or a function reading it). */
  tone?: Live<Tone | undefined>;
  /** The cells' edge and focus ring take the danger tone. */
  invalid?: Live<boolean>;
}

const FILLED_FOCUS_CLASS = {
  ring: "data-filled:focus:border-ring",
  line: "data-filled:focus:border-b-primary",
  primary: "data-filled:focus:border-primary",
} as const;

/**
 * A one-time code's cells (spread on `OtpInput`): fields on the field's ground
 * whose edge firms once a digit (a bullet too) fills them (`data-filled:`), the cell taking the next digit
 * edged in the accent while the code has the keys (the fields' focus edge),
 * a verdict's tone over all of them, every change fading; the caret a
 * rounded bar in the text color, blinking (the input's own). In a terminal a
 * cell is a framed box, its line only.
 */
function otpCellLook(o?: OtpCellOptions) {
  const cells = o?.cells ?? otpCells;
  return {
    // A cell is a field (its recipe), read here, where the classes are applied: a cell drawn
    // after the theme changed wears that theme's form (material's line, winui's box and line).
    get cellClass(): string {
      if (terminal) {
        const tone = read(o?.tone);
        return (
          joinClass(
            terminalOtpCellClass(),
            tone ? lookClasses({ borderColor: toneColor(tone) }).class : "",
          ) ?? ""
        );
      }
      const face = lookClasses({ backgroundColor: control("field").face }).class;
      if (read(o?.invalid)) {
        const drawn = fieldDrawn(control("field"));
        return `${cells} items-center justify-center ${fieldCornerClass(drawn)} ${weightClass(font.weight("title"))} text-foreground ${face} ${fieldEdgeClass(drawn)} ${wellEdgeClasses({ rest: "border-destructive", invalid: true })} ${fieldDisabledClass()}`;
      }
      const field = fieldDrawn(control("field"));
      // A line under a cell whose sides are drawn would meet them in another color, which breaks
      // the corners open: there the focus tints the whole edge, as `wellEdgeClasses` does.
      const filledFocus =
        field.focusLine && field.edges === "bottom"
          ? FILLED_FOCUS_CLASS.line
          : field.focusUsesRing
            ? FILLED_FOCUS_CLASS.ring
            : FILLED_FOCUS_CLASS.primary;
      const tone = read(o?.tone);
      const tinted = tone
        ? `${lookClasses({ backgroundColor: toneTint(tone) }).class} ${lookClasses({ borderColor: toneColor(tone) }).class}`
        : "";
      return `${cells} items-center justify-center ${fieldCornerClass(field)} ${weightClass(font.weight("title"))} text-foreground ${face} ${fieldEdgeClass(field)} border-line data-filled:border-input ${filledFocus} ${tinted} ${fieldDisabledClass()} ${wellEdgeClasses({ rest: "", focus: "focus" })}`;
    },
    /** The shade the theme lays on the ground: a shadow, which stays style. */
    get cellStyle(): ViewStyle {
      return insetShade();
    },
    /** The caret: a rounded bar in the text colour, as a class on the view the base draws it in. */
    get caretClass(): string {
      return (
        joinClass(
          "w-0.5 h-6 rounded-full",
          lookClasses({ backgroundColor: colors.foreground }).class,
        ) ?? ""
      );
    },
    /** The caret's style, left to the app. */
    get caretStyle(): ViewStyle {
      return {};
    },
  };
}

/**
 * The code and its groups never grow past the room they have: they shrink with the cells
 * (`otpCells`) in front of the app's own `class` / `groupClass`, which lay them out.
 */
const fit = terminal ? "" : "max-w-full shrink min-w-0";

// Terminal

/** A terminal cell: a framed box, its line only. */
function terminalOtpCellClass(): string {
  // fixed: a terminal's box is one point whatever the theme says (`fieldDrawn`).
  return `w-10 h-12 items-center justify-center border border-line ${weightClass(font.weight("title"))} text-foreground focus:border-primary data-invalid:border-destructive ${fieldDisabledClass()}`;
}
