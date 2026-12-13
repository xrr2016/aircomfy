// A refresh indicator: the round chip a pull-to-refresh draws over the top of a scroll view.

import type { AnimatedValue, ViewProps, ViewStyle } from "nsh";
import { split, View } from "nsh";

import { colors, controlHeight, iconSize, stroke, surface } from "../theme";
import { ArrowDown, Icon } from "./lib/icons";
import { joinClass, lookClasses } from "./lib/look";
import { hostSurfaceStyle } from "./lib/surface";
import { Spinner } from "./spinner";

/** A refresh indicator's props. */
export type RefreshIndicatorProps = Omit<ViewProps, "children"> & {
  /** The `AnimatedValue` the scroll view feeds through `pullValue`: how far it is pulled past its top. */
  pull: AnimatedValue;
  /** The refresh is running: the arrow gives way to a ring that spins (it stands still with reduced motion). */
  refreshing: boolean;
  /**
   * The same height the scroll view is given in `refreshIndicator={{ height }}`: the pull at which
   * the chip is home and the arrow has turned. Read once, when the indicator is made. 72 by default.

    * @default 72
   */
  height?: number;
  /** The chip's test id. It names the chip (the painted surface), not the strip around it. */
  testID?: string;
  /** The chip's own classes, after the look's (its face, edge and corners). */
  chipClass?: string;
};

/**
 * The chip a pull-to-refresh draws: it travels in with the pull, grows and fades in, turns its arrow
 * over once the pull is past half of `height`, and shows a spinning ring while `refreshing`. It owns
 * the look and the motion only: the scroll view keeps `onRefresh`, `refreshing`, `pullValue` and
 * `refreshIndicator`. Put it over the scroll view, in a parent both fill; it takes no presses.
 */
export function RefreshIndicator(props: RefreshIndicatorProps) {
  const [mine, rest] = split(props, [
    "pull",
    "refreshing",
    "height",
    "testID",
    "chipClass",
    "style",
  ]);
  const look = refreshIndicatorLook;
  const height = mine.height ?? REFRESH_INDICATOR_HEIGHT;
  const pull = mine.pull;
  // The chip's face, edge and corners are classes, so an app's `chipClass` restyles them; its place,
  // size, fade and travel stay styles.
  const chip = () => lookClasses(look.chip(pull, height));
  return (
    <View {...rest} style={[look.root(height), mine.style ?? null]}>
      <View
        testID={mine.testID}
        class={joinClass(chip().class, mine.chipClass)}
        style={chip().rest}
      >
        <View style={look.arrow(pull, height, mine.refreshing)}>
          <Icon icon={ArrowDown} size={look.glyph()} tint={look.tint()} />
        </View>
        <If when={mine.refreshing}>
          <View style={look.ring()}>
            <Spinner diameter={look.glyph()} tint={look.tint()} />
          </View>
        </If>
      </View>
    </View>
  );
}

// Shared refresh-indicator primitive

/** How tall the indicator is unless told otherwise: where a pull refreshes, and the room it keeps. */
export const REFRESH_INDICATOR_HEIGHT = 72;

// Private helpers & looks

/**
 * A refresh indicator's look: a chip on the raised surface at least 40 points, its opacity, travel
 * and scale driven by `pull` (all of it on the UI thread), the arrow and the ring in the primary's
 * color. The chip takes its size from the theme's mid control height, read where it is drawn.
 */
const refreshIndicatorLook: RefreshIndicatorLook = {
  root: (height) => ({
    pointerEvents: "none",
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height,
    alignItems: "center",
    justifyContent: "center",
  }),
  chip: (pull, height) => {
    const chip = Math.max(controlHeight.md, CHIP_FLOOR);
    return {
      width: chip,
      height: chip,
      borderRadius: chip / 2,
      borderWidth: stroke.hairline,
      borderColor: colors.border,
      ...hostSurfaceStyle(surface("raised")),
      alignItems: "center",
      justifyContent: "center",
      opacity: pull.interpolate({ inputRange: [0, FADE_IN], outputRange: [0, 1] }),
      transform: [
        {
          translateY: pull.interpolate({
            inputRange: [0, height],
            outputRange: [FROM_ABOVE, 0],
          }),
        },
        { scale: pull.interpolate({ inputRange: [0, height], outputRange: [FROM_SCALE, 1] }) },
      ],
    };
  },
  arrow: (pull, height, refreshing) => ({
    position: "absolute",
    opacity: refreshing ? 0 : 1,
    transform: [
      {
        rotate: pull.interpolate({
          inputRange: [height / 2, height],
          outputRange: ["0deg", "180deg"],
        }),
      },
    ],
  }),
  ring: () => ({ position: "absolute" }),
  glyph: () => iconSize.lg,
  tint: () => colors.primary,
};

/** A refresh indicator's parts as the styles they wear. */
interface RefreshIndicatorLook {
  /** The strip the chip is centered in: over the top of the scroll view, taking no presses. */
  root(height: number): ViewStyle;
  /** The round chip: a raised face with a hairline edge (face, edge and corners as classes). It fades,
   * grows and travels in with `pull`. */
  chip(pull: AnimatedValue, height: number): ViewStyle;
  /** The arrow's box: it turns over once the pull is past half of `height`, and is gone while refreshing. */
  arrow(pull: AnimatedValue, height: number, refreshing: boolean): ViewStyle;
  /** The ring's box, stacked over the arrow's. */
  ring(): ViewStyle;
  /** The arrow's side and the ring's, in points. */
  glyph(): number;
  /** The ink of the arrow and the ring. */
  tint(): string;
}

/** How far, in points, the pull must go before the chip is fully opaque. */
const FADE_IN = 24;

/** How far above its place the chip starts, and how small it is there. */
const FROM_ABOVE = -28;
const FROM_SCALE = 0.6;

/** The least side of the chip, in points: it is a mark rather than a control, and stays this size
 * where a theme's mid control is smaller. */
const CHIP_FLOOR = 40;
