// A collapsing header: a page's header, a picture behind its title, that shrinks into a bar as the
// page scrolls.

import type {
  AnimatedNode,
  AnimatedValue,
  JSX,
  TextProps,
  TextStyle,
  ViewProps,
  ViewStyle,
} from "nsh";
import { computed, context, effect, reduceMotion, split, Text, untracked, View } from "nsh";

import { alpha, colors, font, stroke, surface, terminal, TERMINAL_ROW } from "../theme";
import { joinClass, lookClasses } from "./lib/look";
import { density } from "./lib/sizes";
import { baseChange, type ChangeDetails } from "./lib/state";
import { AsText } from "./lib/utils";

/** A collapsing header's heights as it draws them, and the scroll it collapses over. */
export interface CollapsingHeaderHeights {
  /** The header open. */
  open: number;
  /** The bar it collapses to. */
  bar: number;
  /** How far the page scrolls while it collapses: `open - bar`. */
  range: number;
}

/**
 * A collapsing header's props. Besides these, every `nsh` view prop passes through; `style` goes
 * over the look's.
 */
export type CollapsingHeaderProps = ViewProps & {
  /** The `AnimatedValue` the page's scroll view feeds through `scrollValue`: the header collapses
   * over the first `expandedHeight - collapsedHeight` points of it. */
  scroll: AnimatedValue;
  /** How tall the header is open, in points: the room its picture keeps. Read once, when the
   * header is made. */
  expandedHeight: number;
  /** The height of the bar it collapses to: where the title comes to rest and where the page's
   * headings stick. Read once, when the header is made. */
  collapsedHeight: number;
  /** Called once, when the header is made, with the heights it draws: a terminal has a character
   * grid and no half rows, so its `open` and `bar` are whole rows rather than the numbers passed
   * in. Feed `heights.bar` to a `List`'s `stickyHeaderOffset` so headings meet the bar it draws. */
  onHeightsChange?: (heights: CollapsingHeaderHeights, details: ChangeDetails) => void;
};

/**
 * A page's header that collapses to a bar as the page scrolls, after NSH Gallery's scene: the
 * picture behind the title travels at half the scroll and stretches when the page is pulled past
 * its top, a surface of the header's fill closes over it, the title shrinks into the bar, and a
 * description over the bar fades out. All of it an animated style, so no code of the app's runs
 * per frame; the scroll link is `nsh`'s (`scrollValue`, `interpolate`).
 *
 * Put it first in the scroll view it follows, and give that scroll view the same value:
 *
 * ```tsx
 * const scroll = createAnimatedValue(0);
 * <Scroll scrollValue={scroll}>
 *   <CollapsingHeader scroll={scroll} expandedHeight={220} collapsedHeight={56}>
 *     <CollapsingHeaderBackdrop>{picture}</CollapsingHeaderBackdrop>
 *     <CollapsingHeaderDescription>160 entries, by week</CollapsingHeaderDescription>
 *     <CollapsingHeaderBar>
 *       <CollapsingHeaderTitle>Recent</CollapsingHeaderTitle>
 *     </CollapsingHeaderBar>
 *   </CollapsingHeader>
 *   {page}
 * </Scroll>;
 * ```
 *
 * The header keeps the page's room for the bar: a list under it sticks its headings below the bar
 * with `stickyHeaderOffset`.
 */
export function CollapsingHeader(props: CollapsingHeaderProps) {
  const [mine, rest] = split(props, [
    "scroll",
    "expandedHeight",
    "collapsedHeight",
    "onHeightsChange",
    "class",
    "classList",
    "style",
    "children",
  ]);
  const look = collapsingHeaderLook();
  const heights = look.heights(mine.expandedHeight, mine.collapsedHeight);
  // The heights are the header's to draw (a terminal rounds them), so the page learns them from
  // the header rather than from the look that draws it.
  effect(() => untracked(() => mine.onHeightsChange?.(heights, baseChange())));
  const collapsed = mine.scroll.interpolate({
    inputRange: [0, Math.max(1, heights.range)],
    outputRange: [0, 1],
  });
  const root = computed(() => lookClasses(look.root(heights)));
  return (
    <CollapsingHeaderContext.Provider value={{ scroll: mine.scroll, heights, collapsed }}>
      <View
        {...rest}
        class={joinClass(root().class, mine.class)}
        classList={mine.classList}
        style={[root().rest, mine.style ?? null]}
      >
        {props.children}
      </View>
    </CollapsingHeaderContext.Provider>
  );
}

/** The header's backdrop: the picture behind the title, plus every view prop. */
export type CollapsingHeaderBackdropProps = Omit<ViewProps, "children"> & {
  children?: JSX.Element;
};

/** The line over the bar: a string is drawn in the look's type, anything else is laid out as given, plus every view prop. */
export type CollapsingHeaderDescriptionProps = Omit<ViewProps, "children"> & {
  children?: string | JSX.Element;
};

/** The bar's row: every view prop. */
export type CollapsingHeaderBarProps = Omit<ViewProps, "children"> & {
  children?: JSX.Element;
};

/** The header's title: every text prop. An element child is drawn as given, so the text props do not reach it. */
export type CollapsingHeaderTitleProps = Omit<TextProps, "children"> & {
  children?: string | JSX.Element;
};

/**
 * The header's backdrop: the picture behind the title, and the surface of the header's fill that
 * fades in over it as the header collapses. The picture moves and stretches as the page scrolls;
 * draw it in `surface("primary").ink`, or in a color of the app's that reads on the accent. A
 * terminal draws no picture (nothing is drawn, and the space is the header's own).
 */
export function CollapsingHeaderBackdrop(props: CollapsingHeaderBackdropProps) {
  const state = collapsingHeaderState();
  const look = collapsingHeaderLook();
  const [, rest] = split(props, ["class", "classList", "style", "children"]);
  if (terminal) return null;
  const cover = computed(() => lookClasses(look.cover(state.collapsed)));
  return (
    <>
      <View
        {...rest}
        class={props.class}
        classList={props.classList}
        style={[look.backdrop(state.scroll, state.heights), props.style ?? null]}
      >
        {props.children}
      </View>
      <View class={cover().class} style={cover().rest} />
    </>
  );
}

/**
 * The line over the bar: a count, a subtitle, anything that says what the page holds. A string is
 * drawn in the look's type and ink; anything else is laid out as given. It fades out over the
 * first half of the collapse, and is gone by the time the bar stands on its own.
 */
export function CollapsingHeaderDescription(props: CollapsingHeaderDescriptionProps) {
  const state = collapsingHeaderState();
  const look = collapsingHeaderLook();
  const [, rest] = split(props, ["class", "classList", "style", "children"]);
  const text = computed(() => lookClasses(look.descriptionText()));
  return (
    <View
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[look.description(state.collapsed, state.heights), props.style ?? null]}
    >
      <AsText class={text().class} style={text().rest}>
        {props.children}
      </AsText>
    </View>
  );
}

/**
 * The bar the header collapses to: a row at its foot, `collapsedHeight` points tall, the page's
 * gutter either side. The title comes to rest in it, and so does whatever stays in reach of the
 * page — an action, a search button. Its content is centered in the bar, so it does not move as
 * the header collapses.
 */
export function CollapsingHeaderBar(props: CollapsingHeaderBarProps) {
  const state = collapsingHeaderState();
  const look = collapsingHeaderLook();
  const [, rest] = split(props, ["class", "classList", "style", "children"]);
  return (
    <View
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[look.bar(state.heights), props.style ?? null]}
    >
      {props.children}
    </View>
  );
}

/**
 * The header's title: the page's display size while the header is open, shrinking to the size of a
 * bar's title as it collapses, its scale anchored at the edge it starts at. It takes the room the
 * bar's other content leaves (`flexGrow`), and stays on one line.
 */
export function CollapsingHeaderTitle(props: CollapsingHeaderTitleProps) {
  const state = collapsingHeaderState();
  const look = collapsingHeaderLook();
  const [mine, rest] = split(props, ["style", "class", "classList", "children"]);
  const title = computed(() => lookClasses(look.title(state.collapsed)));
  return (
    <Text
      {...rest}
      class={joinClass(look.titleClass, joinClass(title().class, mine.class))}
      classList={mine.classList}
      style={[title().rest, mine.style ?? null]}
    >
      {props.children}
    </Text>
  );
}

// Shared collapsing-header primitives

/** A collapsing header's parts as the styles they wear: spread each one. */
interface CollapsingHeaderLook {
  /**
   * The two heights the header draws itself with. A terminal has a character grid and no half
   * rows, so there the heights are whole rows of `TERMINAL_ROW` (the ones the app gave, rounded),
   * and the bar is never taller than the header.
   */
  heights(expandedHeight: number, collapsedHeight: number): CollapsingHeaderHeights;
  /**
   * The frame: sticky in its scroll view so the page slides under it, its picture's room and no
   * more than that, clipped, on the accent surface with the theme's inset edge under it.
   */
  root(heights: CollapsingHeaderHeights): ViewStyle;
  /**
   * The picture behind the title: `PARALLAX` of the collapse as it travels, `STRETCH` times its
   * size when the page is pulled past its top, all of it anchored at its bottom edge. Still with
   * reduced motion.
   */
  backdrop(scroll: AnimatedValue, heights: CollapsingHeaderHeights): ViewStyle;
  /** The surface that closes over the picture: the header's own fill, opaque at the bar. */
  cover(collapsed: AnimatedNode): ViewStyle;
  /** The line over the bar: it sits `DESCRIPTION_LIFT` points above it and fades out over the
   * first `DESCRIPTION_FADE` of the collapse. */
  description(collapsed: AnimatedNode, heights: CollapsingHeaderHeights): ViewStyle;
  /** The description's type: the detail's size, the label's weight, in the ink at two thirds. */
  descriptionText(): TextStyle;
  /** The bar: the header's foot, its content a row, the page's gutter either side. */
  bar(heights: CollapsingHeaderHeights): ViewStyle;
  /** The class that keeps the title's scale at the edge it reads from: the left one, or the right
   * one in a right-to-left layout. */
  readonly titleClass: string;
  /** The title: the display's size open, scaled down to the label's as the header collapses (no
   * scale in a terminal, where the size is the grid's). */
  title(collapsed: AnimatedNode): TextStyle;
  /** The ink of what stands on the header: the title, the description, and the picture's own
   * strokes. */
  ink(): string;
}

/**
 * A collapsing header's look: the accent's fill (`finish.accent`) as the page's header, its picture
 * travelling at half the scroll and stretching on over-scroll, a surface of the same fill closing
 * over it, the title the page's display size shrinking to a bar's, and a description just over the
 * bar fading out as the title comes down.
 *
 * Everything is an animated style: `collapsed` (0 open, 1 at the bar) comes from the scroll view's
 * value through `interpolate`, so the header moves on the UI thread and the app runs no code per
 * frame. With reduced motion the picture stands still; a terminal draws whole rows and no picture.
 */
function collapsingHeaderLook(): CollapsingHeaderLook {
  const ink = (): string => surface("primary").ink;
  return {
    heights: (expandedHeight: number, collapsedHeight: number): CollapsingHeaderHeights => {
      const open = terminal ? wholeRows(expandedHeight) : expandedHeight;
      const bar = Math.min(terminal ? wholeRows(collapsedHeight) : collapsedHeight, open);
      return { open, bar, range: open - bar };
    },
    root: (heights: CollapsingHeaderHeights): ViewStyle => ({
      position: "sticky",
      top: -heights.range,
      height: heights.open,
      overflow: "hidden",
      ...surface("primary").style,
      borderBottomWidth: stroke.hairline,
    }),
    backdrop: (scroll: AnimatedValue, heights: CollapsingHeaderHeights): ViewStyle => ({
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: heights.open,
      transformOrigin: "center bottom",
      transform: reduceMotion()
        ? undefined
        : [
            {
              translateY: scroll.interpolate({
                inputRange: [0, heights.range],
                outputRange: [0, heights.range * PARALLAX],
              }),
            },
            {
              scale: scroll.interpolate({
                inputRange: [-heights.open, 0],
                outputRange: [STRETCH, 1],
              }),
            },
          ],
    }),
    cover: (collapsed: AnimatedNode): ViewStyle => ({
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.primary,
      opacity: collapsed,
    }),
    description: (collapsed: AnimatedNode, heights: CollapsingHeaderHeights): ViewStyle => ({
      position: "absolute",
      start: density.pad,
      end: density.pad,
      bottom: heights.bar - DESCRIPTION_LIFT,
      opacity: collapsed.interpolate({
        inputRange: [0, DESCRIPTION_FADE],
        outputRange: [1, 0],
      }),
    }),
    descriptionText: (): TextStyle => ({
      fontSize: font.size("detail"),
      fontWeight: font.weight("label"),
      color: alpha(ink(), 0.62),
      numberOfLines: 1,
    }),
    bar: (heights: CollapsingHeaderHeights): ViewStyle => ({
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      height: heights.bar,
      flexDirection: "row",
      alignItems: "center",
      gap: density.gap,
      paddingHorizontal: density.pad,
    }),
    // The title shrinks toward the edge it starts at, as a bar's title stands.
    titleClass: "origin-left rtl:origin-right",
    title: (collapsed: AnimatedNode): TextStyle => ({
      flexGrow: 1,
      flexShrink: 1,
      fontSize: terminal ? undefined : font.size("display"),
      fontWeight: font.weight("display"),
      letterSpacing: font.letterSpacing("display"),
      color: ink(),
      numberOfLines: 1,
      scale: terminal
        ? 1
        : collapsed.interpolate({
            inputRange: [0, 1],
            outputRange: [1, font.size("label") / font.size("display")],
          }),
    }),
    ink,
  };
}

// Private helpers & looks

/** How much of the collapse the picture travels: half of it, so the header moves slower than the page. */
const PARALLAX = 0.5;

/** How big the picture is when the page is pulled a whole header past its top. */
const STRETCH = 2;

/** The collapse at which the description over the bar has faded out. */
const DESCRIPTION_FADE = 0.5;

/** How far over the bar the description's last line sits. */
const DESCRIPTION_LIFT = 2;

/** What the parts under a header read. */
interface CollapsingHeaderState {
  scroll: AnimatedValue;
  heights: CollapsingHeaderHeights;
  /** 0 open, 1 at the bar. */
  collapsed: AnimatedNode;
}

const CollapsingHeaderContext = context<CollapsingHeaderState | null>(null);

/** The state the parts under a header wear. */
function collapsingHeaderState(): CollapsingHeaderState {
  const state = CollapsingHeaderContext();
  if (!state) throw new Error("CollapsingHeader parts must be used within <CollapsingHeader>");
  return state;
}

// Terminal

/** A height in whole terminal rows: the character grid has no half rows. */
function wholeRows(points: number): number {
  return Math.max(TERMINAL_ROW, Math.round(points / TERMINAL_ROW) * TERMINAL_ROW);
}
