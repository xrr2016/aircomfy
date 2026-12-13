// A button group: buttons joined into one control, in a row or a column.
// A split button is this group: a main `Button`, a `ButtonGroupSeparator`, and the menu button.

import type { TextStyle, ViewProps, ViewStyle } from "nsh";
import { context, split, View } from "nsh";

import {
  buttonCorner,
  colors,
  control,
  controlHeight,
  font,
  rounded,
  shape,
  stroke,
  TERMINAL_COLUMN,
  terminal,
} from "../theme";
import { joinClass, lookClasses } from "./lib/look";
import { density } from "./lib/sizes";
import { AsText } from "./lib/utils";
import { Separator } from "./separator";

/** Which way a group runs: `horizontal`, a row (the default); `vertical`, a column. */
export type ButtonGroupOrientation = "horizontal" | "vertical";

/** Where a thing sits in its group: at an edge, or between two others. */
export type ButtonGroupPosition = "first" | "middle" | "last";

/**
 * A group's props: a set of buttons that do one job, read as one (`role="group"`).
 * Every `nsh` view prop passes through (`class`, `classList`, `style`, `testID`, …);
 * `style` goes over the group's row or column.
 */
export type ButtonGroupProps = ViewProps & {
  /** Default `horizontal`: a row. `vertical` stacks the buttons into a column.
   * @default "horizontal"
   */
  orientation?: ButtonGroupOrientation;
};

/** A word inside a group (`Path:`, `100%`), on the ground its buttons wear. */
export type ButtonGroupTextProps = ViewProps;

/**
 * The divider inside a group: a hairline across the column or down the row.
 * `orientation` is the line's own direction; unset, it is perpendicular to the group
 * (down a row, across a column), as `Separator` is. Decorative, so a reader skips it.
 */
export type ButtonGroupSeparatorProps = Omit<ViewProps, "children"> & {
  /** Default: perpendicular to the group. `vertical` runs down a row, `horizontal` across a column.
   * @note (perpendicular to the group's orientation by default)
   */
  orientation?: ButtonGroupOrientation;
};

/**
 * Buttons joined into one control, after shadcn/ui's `ButtonGroup`: `role="group"` so a reader
 * hears them as a set, the children touching, in a row or a column, and as narrow as they are.
 *
 * shadcn squares the corners that touch with a child selector; a view styles itself and not its
 * children, so each button wears the join itself — `buttonGroupItem(position)` gives the `class`
 * to put on the button and the `style` a class cannot say: `first` at the leading edge and `last`
 * at the trailing one. Omit `orientation` and the join follows this group.
 */
export function ButtonGroup(props: ButtonGroupProps) {
  const [, rest] = split(props, ["orientation", "style", "class", "classList"]);
  const orientation = () => props.orientation ?? "horizontal";
  return (
    <OrientationContext.Provider value={orientation}>
      <View
        {...rest}
        role="group"
        class={joinClass(undefined, props.class)}
        classList={props.classList}
        style={[rootStyle(orientation()), props.style ?? null]}
      >
        {props.children}
      </View>
    </OrientationContext.Provider>
  );
}

/**
 * A word inside a group — a path, a unit, a count — on the ground its buttons wear, with their
 * edge and shade, as tall as the buttons beside it. Join it as a button would be joined
 * (`buttonGroupItem(...)`).
 */
export function ButtonGroupText(props: ButtonGroupTextProps) {
  const [, rest] = split(props, ["style", "class", "classList", "children"]);
  const frame = () => buttonGroupLook.textFrame();
  const text = () => buttonGroupLook.text();
  return (
    <View
      {...rest}
      class={joinClass(frame().class, props.class)}
      classList={props.classList}
      style={[frame().rest, props.style ?? null]}
    >
      <AsText class={text().class} style={text().rest}>
        {props.children}
      </AsText>
    </View>
  );
}

/**
 * The divider inside a group: a hairline down a row (or across a column), the whole way across
 * it. `orientation` overrides the group's; unset, the line is perpendicular to the group.
 */
export function ButtonGroupSeparator(props: ButtonGroupSeparatorProps) {
  const [, rest] = split(props, ["orientation", "style", "class", "classList"]);
  const group = OrientationContext();
  const orientation = () =>
    props.orientation ?? (group() === "vertical" ? "horizontal" : "vertical");
  const look = () => separatorLook(orientation());
  return (
    <Separator
      {...rest}
      orientation={orientation()}
      class={joinClass(look().class, props.class)}
      classList={props.classList}
      style={[look().rest, props.style ?? null]}
    />
  );
}

/**
 * The corners and the edge a control gives up to join the one beside it. `position` is where it
 * sits (`first`, `middle`, `last`). `orientation` defaults to the surrounding `ButtonGroup`;
 * outside one it is a row. Outer corners stay, the sides that touch are squared, and each join
 * keeps one edge (the one before it), and the control drops its shadow so the seams stay clean. In
 * a column the outer corners clamp to `shape.container`.
 *
 * The join is `class` on the control (an app's own `class` comes after it and wins) and `style`
 * for what a class cannot say (a column's shadow).
 */
export function buttonGroupItem(
  position: ButtonGroupPosition,
  orientation?: ButtonGroupOrientation,
): ButtonGroupItem {
  const join = buttonGroupLook.item(orientation ?? OrientationContext()(), position);
  return { class: join.class, style: join.rest };
}

/** A join: the class a control wears and the style the class cannot say. */
export interface ButtonGroupItem {
  /** The corners and the edge given up: squared on the sides that touch, one edge per join. */
  class: string;
  /** What a class cannot say (the shadow the control drops); `undefined` when there is nothing. */
  style: ViewStyle | undefined;
}

// Private helpers. The look is not exported: a caller joins with `buttonGroupItem`.

/**
 * The group the parts under a `ButtonGroup` sit in: the join is the buttons' own, but the
 * separator turns with the group, so the root hands its orientation down.
 */
const OrientationContext = context<() => ButtonGroupOrientation>(() => "horizontal");

/** A look part as the class it wears and the style a class cannot say. */
interface Part {
  class: string;
  rest: ViewStyle | undefined;
}

/** A group's parts as the classes and styles they wear. Private: the shells spread them. */
interface ButtonGroupLook {
  /** The group: its children touching, in a row or a column, as narrow as they are. */
  root(orientation: ButtonGroupOrientation): ViewStyle;
  /**
   * The corners and the edge a button gives up to be joined to the one beside it: its outer sides
   * keep their corners, the sides that touch are squared, and each join keeps one edge (the one
   * before it), as shadcn's does, and the button drops its shadow (a raised face's lit edge with it),
   * which would otherwise draw under each seam.
   */
  item(orientation: ButtonGroupOrientation, position: ButtonGroupPosition): Part;
  /** A word inside the group: its buttons' ground behind the control's corners. */
  textFrame(): Part;
  /** That word's type. */
  text(): { class: string; rest: TextStyle | undefined };
  /** The hairline between buttons (`ButtonGroupSeparator`). */
  separator(): Part;
}

/**
 * A button group's look, after shadcn/ui's `ButtonGroup`: the children touching (`gap: 0`) in a
 * row or a column, as narrow as its children and as tall as the tallest, so a row of buttons
 * reads as one control. `item` is the join: the corners on the sides that touch are squared and
 * one edge kept per join, the outer sides keeping the corners and the edge they came with.
 */
const buttonGroupLook: ButtonGroupLook = {
  root: (orientation: ButtonGroupOrientation): ViewStyle => ({
    flexDirection: orientation === "vertical" ? "column" : "row",
    alignItems: "stretch",
    alignSelf: "flex-start",
    flexShrink: 0,
    gap: 0,
  }),
  item: (orientation: ButtonGroupOrientation, position: ButtonGroupPosition): Part => {
    const before = position !== "first";
    const after = position !== "last";
    // Joined buttons drop their own shadow in a row and a column alike: one shade per button would
    // draw under each seam, and the group reads as one control.
    if (orientation === "horizontal") {
      return lookClasses({
        boxShadow: "none",
        ...(before
          ? { borderTopStartRadius: 0, borderBottomStartRadius: 0, borderStartWidth: 0 }
          : {}),
        ...(after ? { borderTopEndRadius: 0, borderBottomEndRadius: 0 } : {}),
      });
    }
    // A column clamps its outer corners to `shape.container` so capsule buttons do not arch into
    // domes.
    const cap = Math.min(buttonCorner("default"), shape.container);
    return lookClasses({
      boxShadow: "none",
      ...(before
        ? {
            borderTopLeftRadius: 0,
            borderTopRightRadius: 0,
            borderTopWidth: 0,
          }
        : { borderTopLeftRadius: cap, borderTopRightRadius: cap }),
      ...(after
        ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
        : { borderBottomLeftRadius: cap, borderBottomRightRadius: cap }),
    });
  },
  /** A word inside the group: the muted fill behind the control's corners. */
  textFrame: (): Part =>
    lookClasses({
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      // A word takes the least height its text needs; the frame grows with a larger system text size.
      minHeight: controlHeight.md,
      paddingHorizontal: terminal ? TERMINAL_COLUMN : 12,
      backgroundColor: colors.muted,
      borderWidth: terminal ? 0 : stroke.control,
      borderColor: control("button").outlineEdge,
      // The group's word sits between its buttons: one control, one corner.
      ...rounded(terminal ? 0 : buttonCorner("default")),
    }),
  text: (): { class: string; rest: TextStyle | undefined } =>
    lookClasses({
      fontSize: density.body,
      fontWeight: font.weight("label"),
      color: colors.foreground,
      numberOfLines: 1,
    }),
  separator: (): Part =>
    lookClasses({
      // Above the neighbouring fills, so a `default` accent face cannot paint across the seam.
      zIndex: 1,
      flexShrink: 0,
      alignSelf: "stretch",
      backgroundColor: control("button").outlineEdge,
    }),
};

function rootStyle(orientation: ButtonGroupOrientation): ViewStyle {
  return buttonGroupLook.root(orientation);
}

/**
 * The group's hairline at `stroke.hairline` on the axis that divides the buttons. The other axis
 * stays the one `Separator` stretches, so a vertical line cannot grow to the row's width.
 */
function separatorLook(orientation: ButtonGroupOrientation): Part {
  const line = stroke.hairline;
  const edge = stroke.control;
  const look = buttonGroupLook.separator();
  return {
    class: look.class,
    rest: {
      // `Separator` paints its own line from `style`, and a `style` beats a `class`: the seam says
      // the group's edge colour here too, or the theme's divider colour would cover it.
      backgroundColor: control("button").outlineEdge,
      ...look.rest,
      ...(orientation === "vertical" ? { width: line } : { height: line }),
      // The line is the seam: it lies over the edge the button before it keeps (one edge per join),
      // so a seam with a separator is one line in every theme, not that edge and the line side by side.
      ...(terminal
        ? {}
        : orientation === "vertical"
          ? { marginStart: -edge }
          : { marginTop: -edge }),
    },
  };
}
