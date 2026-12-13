// A split view: the columns, the column header and the sidebar button, in the theme's look, over
// `nsh/base`'s SplitView.

import type { JSX, TextStyle, ViewProps, ViewStyle } from "nsh";
import { computed, context, platform, split, Text, View } from "nsh";
import {
  NavPage as BaseNavPage,
  type NavPageProps as BaseNavPageProps,
  SplitView as BaseSplitView,
  type ColumnVisibility,
  type SplitViewProps as BaseSplitViewProps,
} from "nsh/base";

import {
  alpha,
  colors,
  feedback,
  header,
  rounded,
  font,
  shape,
  stroke,
  surface,
  surfaceBorderWidth,
  terminal,
} from "../theme";
import { Icon, PanelLeft } from "./lib/icons";
import { joinClass, lookClasses, stateProps } from "./lib/look";
import { baseChange, type ChangeDetails } from "./lib/state";
import { SurfaceFrame } from "./lib/surface";
import { tooltipBubble } from "./tooltip";

export type { ColumnVisibility };

/** Which column a page or a header belongs to. */
export type SplitViewColumn = "sidebar" | "content" | "detail";

/** What `SplitView` tells its parts: whether it has a `content` column. */
const SplitViewContext = context<{ threeColumns: () => boolean } | null>(null);

/** Every prop of `nsh/base`'s SplitView. `class` and `style` come after the look's. */
export type SplitViewProps = Omit<BaseSplitViewProps, "onColumnVisibilityChange"> & {
  /** The app chose which columns show: the columns, and `details` (`reason: "none"`: the app's
   * own press is the only way it changes; a `SplitViewTrigger` reports its press). */
  onColumnVisibilityChange?: (columnVisibility: ColumnVisibility, details: ChangeDetails) => void;
};

/**
 * The columns. Every prop of `nsh/base`'s [`SplitView`](https://nsh.dev/elements/split-view) passes
 * through; `style` goes over the look's. `sidebar`, `content` and `detail` are each a
 * `NavStack`, as the platform expects — the column's look is the page inside that stack
 * (`SplitViewSidebar`, `SplitViewContent`, `SplitViewDetail`).
 */
export function SplitView(props: SplitViewProps) {
  const [, rest] = split(props, ["class", "style", "onColumnVisibilityChange"]);
  const look = splitViewLook;
  // Whether the app passed a content column, without building it: a column's trigger asks while
  // that column is being built.
  const threeColumns = () => "content" in props;
  const root = computed(() => lookClasses(look.root()));
  return (
    <SplitViewContext.Provider value={{ threeColumns }}>
      <BaseSplitView
        {...rest}
        onColumnVisibilityChange={({ columnVisibility }) =>
          props.onColumnVisibilityChange?.(columnVisibility, baseChange())
        }
        class={joinClass(root().class, props.class)}
        style={[root().rest, props.style ?? null]}
      />
    </SplitViewContext.Provider>
  );
}

/**
 * A column's page: every prop of `nsh/base`'s NavPage, plus the header's `leading` and `trailing`
 * items. On the desktops and the web those items sit in `SplitViewHeader`; on iOS and Android they
 * are the system header's `headerLeft` and `headerRight`. `header` replaces the bar.
 */
export type SplitViewColumnProps = BaseNavPageProps & {
  /** The header's leading item: a way back, or `SplitViewTrigger`. */
  leading?: JSX.Element;
  /** The header's trailing item. */
  trailing?: JSX.Element;
};

/** The sidebar column's page: the frame's fill, and a hairline after it (not on iOS). */
export function SplitViewSidebar(props: SplitViewColumnProps) {
  return columnPage("sidebar", props);
}

/** The content column's page: the page's fill, and a hairline after it (not on iOS). */
export function SplitViewContent(props: SplitViewColumnProps) {
  return columnPage("content", props);
}

/** The detail column's page: the page's fill, with no hairline after it. */
export function SplitViewDetail(props: SplitViewColumnProps) {
  return columnPage("detail", props);
}

/** The bar `SplitViewHeader` draws: its title and the items either side of it, plus every view prop. */
export type SplitViewHeaderProps = Omit<ViewProps, "children"> & {
  /** Which column's bar: the sidebar's has no hairline (default the content column's). */
  column?: SplitViewColumn;
  /** The page's `title`, shown in the bar on the desktops and the web. */
  title?: string;
  /** The bar's leading item. */
  leading?: JSX.Element;
  /** The bar's trailing item. */
  trailing?: JSX.Element;
};

/**
 * The column header the desktops and the web draw. iOS and Android show the system header instead,
 * which takes the page's `title`, `leading` and `trailing` itself; a column page does not draw this
 * bar there.
 */
export function SplitViewHeader(props: SplitViewHeaderProps) {
  const look = splitViewHeaderLook(props.column ?? "content");
  const [, rest] = split(props, [
    "column",
    "title",
    "leading",
    "trailing",
    "class",
    "classList",
    "style",
  ]);
  const leading = props.leading;
  const trailing = props.trailing;
  const bar = computed(() => lookClasses(look.bar()));
  const title = computed(() => lookClasses(look.title()));
  return (
    <View
      {...rest}
      class={joinClass(
        joinClass(
          bar().class,
          // The ink on the bar, not the title: the title's own class would beat an app's `text-…`.
          lookClasses({ color: colors.foreground } as TextStyle).class,
        ),
        props.class,
      )}
      classList={props.classList}
      style={[bar().rest, props.style ?? null]}
    >
      {leading}
      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: leading ? 0 : 4,
        }}
      >
        <Text class={title().class} style={title().rest}>
          {props.title ?? ""}
        </Text>
      </View>
      {trailing}
    </View>
  );
}

/** The sidebar button. Pressing it hides the sidebar, or shows every column. */
export type SplitViewTriggerProps = Omit<ViewProps, "children"> & {
  /**
   * Which columns show. The sidebar is showing for `"automatic"` and `"all"` (and when this is
   * left out), and for `"doubleColumn"` in a split of two columns. A press hides it with
   * `"detailOnly"` in two columns and `"doubleColumn"` in three, and reports `"all"` when it
   * is hidden.
   */
  columnVisibility?: ColumnVisibility;
  /** The press chose which columns show: the columns, and `details` (`reason: "none"`: the press
   * is the only way it changes). The app owns the value, as `SplitView` does. */
  onColumnVisibilityChange?: (columnVisibility: ColumnVisibility, details: ChangeDetails) => void;
  /** Runs on the press, before `onColumnVisibilityChange`. */
  onPress?: () => void;
  /** What screen readers say. Defaults to "Hide the sidebar" or "Show the sidebar". */
  accessibilityLabel?: string;
};

/**
 * The button that hides and shows the sidebar. It does not change what the split shows: the app
 * sets `columnVisibility` from `onColumnVisibilityChange`, the same value `SplitView` takes. iOS
 * draws the system's sidebar button, so a page leaves this one out there.
 */
export function SplitViewTrigger(props: SplitViewTriggerProps) {
  const parent = SplitViewContext();
  const threeColumns = () => parent?.threeColumns() ?? false;
  const shown = () => sidebarShown(props.columnVisibility, threeColumns());
  const label = () =>
    props.accessibilityLabel ?? (shown() ? "Hide the sidebar" : "Show the sidebar");
  const look = splitViewTriggerLook;
  const [, rest] = split(props, [
    "columnVisibility",
    "onColumnVisibilityChange",
    "onPress",
    "accessibilityLabel",
    "class",
    "classList",
    "style",
  ]);
  const face = computed(() => lookClasses(look.style()));
  return (
    <View
      {...rest}
      class={joinClass(
        joinClass(
          joinClass(face().class, lookClasses(look.hoverStyle(), "hover").class),
          lookClasses(look.activeStyle(), "active").class,
        ),
        props.class,
      )}
      classList={props.classList}
      onPress={() => {
        props.onPress?.();
        props.onColumnVisibilityChange?.(
          shown() ? (threeColumns() ? "doubleColumn" : "detailOnly") : "all",
          baseChange(),
        );
      }}
      role="button"
      accessibilityLabel={label()}
      tooltip={props.tooltip ?? tooltipBubble(label())}
      {...stateProps(() => ({ selected: shown() }))}
      hitSlop={6}
      hoverStyle={lookClasses(look.hoverStyle()).rest}
      activeStyle={lookClasses(look.activeStyle()).rest}
      focusVisibleStyle={look.focusVisibleStyle()}
      style={[face().rest, props.style ?? null]}
    >
      <Icon icon={PanelLeft} size={look.glyph().size} tint={look.glyph().tint} />
    </View>
  );
}

// Private helpers & looks

/** The system draws the header on iOS and Android; everywhere else the app's bar does. */
const systemHeader = platform.os === "ios" || platform.os === "android";

/**
 * The split view's own surface: it fills its parent, on the page's fill, and shrinks instead of
 * forcing the columns' widths on the parent. The columns' widths stay the platform's.
 */
const splitViewLook = {
  root: (): ViewStyle => ({
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.background,
  }),
};

/**
 * A column's page: the sidebar on the window's frame (`surface("chrome")`), the other columns on the
 * page's fill. The page itself is `nsh/base`'s, which paints its content over the page view, so the
 * look states the layout there and the fill on the content view the page draws.
 */
function splitViewColumnLook(column: SplitViewColumn) {
  const framed = column === "sidebar";
  return {
    page: (): ViewStyle => {
      const chrome = surface("chrome").style;
      const edge = typeof chrome.borderColor === "string" ? chrome.borderColor : undefined;
      const fill = typeof chrome.backgroundColor === "string" ? chrome.backgroundColor : undefined;
      return {
        flex: 1,
        minWidth: 0,
        backgroundColor: framed ? (fill ?? colors.background) : colors.background,
        ...(platform.os === "ios" || column === "detail"
          ? {}
          : framed
            ? {
                borderEndWidth: surfaceBorderWidth(edge),
                borderEndColor: edge ?? colors.line,
              }
            : {
                borderEndWidth: stroke.hairline,
                borderEndColor: colors.line,
              }),
      };
    },
  };
}

/**
 * The header bar the desktops and the web draw, NSH Gallery's page header: 44 points, the title 15
 * semibold, on the page's fill — the sidebar's on the window's frame. The sidebar's bar carries no
 * hairline; the others have `colors.line` under them.
 */
function splitViewHeaderLook(column: SplitViewColumn = "content") {
  const sidebar = column === "sidebar";
  return {
    bar: (): ViewStyle => ({
      // density: NSH Gallery's 44-point page header; no `metrics.height` step is 44 in both tiers.
      height: 44,
      flexShrink: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
      backgroundColor: sidebar
        ? (surface("chrome").style.backgroundColor ?? colors.background)
        : colors.background,
      borderBottomWidth: sidebar ? 0 : stroke.hairline,
      borderBottomColor: colors.line,
    }),
    title: (): TextStyle => ({
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      minWidth: 0,
      numberOfLines: 1,
      fontSize: font.size("label"),
      fontWeight: font.weight("title"),
    }),
  };
}

/**
 * The sidebar button: a 28-point target, the theme's hover and press, the keyboard's ring. The
 * glyph is `colors.mutedForeground` either way — the button's selected state says whether the
 * sidebar is showing, as NSH Gallery's tool button does.
 */
const splitViewTriggerLook = {
  style: (): ViewStyle => ({
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    ...rounded(shape.control),
  }),
  hoverStyle: () => feedback.hoverStyle(),
  activeStyle: (): ViewStyle => ({ backgroundColor: alpha(colors.foreground, 0.09) }),
  focusVisibleStyle: () => feedback.focusRing(),
  glyph: () => ({ size: 17, tint: colors.mutedForeground }),
};

/**
 * Whether `columnVisibility` leaves the sidebar showing. `"doubleColumn"` shows the last two
 * columns: the sidebar is one of them only when there are two.
 */
function sidebarShown(columnVisibility: ColumnVisibility | undefined, threeColumns: boolean) {
  return (
    columnVisibility == null ||
    columnVisibility === "automatic" ||
    columnVisibility === "all" ||
    (columnVisibility === "doubleColumn" && !threeColumns)
  );
}

/** One column's page: the surface, the hairline, and the header for `column`. */
function columnPage(column: SplitViewColumn, props: SplitViewColumnProps) {
  const look = splitViewColumnLook(column);
  // Read once (`check:ui`); one branch below draws it.
  const kids = props.children;
  const [, rest] = split(props, [
    "leading",
    "trailing",
    "header",
    "headerStyle",
    "headerLeft",
    "headerRight",
    "style",
    "children",
  ]);
  const page = computed(() => lookClasses(look.page()));
  return (
    <BaseNavPage
      {...rest}
      headerStyle={props.headerStyle ?? header.headerStyle}
      headerLeft={systemHeader ? (props.headerLeft ?? props.leading) : props.headerLeft}
      headerRight={systemHeader ? (props.headerRight ?? props.trailing) : props.headerRight}
      header={
        props.header ??
        (systemHeader ? undefined : (
          <SplitViewHeader
            column={column}
            title={props.title}
            leading={props.leading}
            trailing={props.trailing}
          />
        ))
      }
      class={joinClass(page().class, props.class)}
      style={[page().rest, props.style ?? null]}
    >
      {/* The page's own fill stops at the header on the desktop host. The content sits on the
          column's surface, which is what NSH Gallery's column paints under its rows. */}
      <If
        when={column === "sidebar" && platform.desktop}
        else={
          <View
            class={lookClasses({ backgroundColor: look.page().backgroundColor } as ViewStyle).class}
            style={{ flex: 1 }}
          >
            {kids}
          </View>
        }
      >
        <SurfaceFrame
          look={surface("chrome")}
          style={[
            terminal ? null : surface("chrome").style,
            { flex: 1, backgroundColor: look.page().backgroundColor },
          ]}
        >
          {kids}
        </SurfaceFrame>
      </If>
    </BaseNavPage>
  );
}
