// Dock area: tabs, splits and edge docks. `DockTab` draws a tab; `DockArea` spreads the chrome.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX, StyleProp, TextStyle, ViewStyle } from "nsh";
import { computed, platform, split, Text, View } from "nsh";
import {
  Button as BaseButton,
  DockArea as BaseDockArea,
  type DockAreaLayout,
  type DockAreaProps as BaseDockAreaProps,
  type DockAreaRef,
  type DockDropIndicator,
  type DockInfo,
  type DockNode,
  type DockPanel,
  type DockPanelOptions,
  type DockPlacement,
  type DockRegion,
  type DockTab as DockTabData,
  type DockTarget,
} from "nsh/base";

import { colors, feedback, font, stroke, surface, terminal } from "../theme";
import { pressedClass } from "./lib/feedback";
import { joinClass, lookClasses, strokeWidthClass, weightClass } from "./lib/look";
import { motionClass } from "./lib/motion";
import { hostSurfaceStyle } from "./lib/surface";
import { dividerLine, handleThumb, RESIZE_HANDLE_LABEL } from "./resizable";

/** A dock's labels — a tab's title, a dragged chip's, an empty area's, the close cross: the body role
 * (13 points with a pointer, 15 on a touch screen). */
function dockLabel(): TextStyle {
  return {
    get fontSize() {
      return font.size("body");
    },
  };
}

/** Every prop of `nsh/base` DockArea. */
export type DockAreaProps = BaseDockAreaProps;

/** The layout of a whole dock area (`layout`, `defaultLayout`, `onLayoutChange`), from `nsh/base`. */
export type { DockAreaLayout };

/** One node of a layout: a split of nodes, or a tab group of panels, from `nsh/base`. */
export type { DockNode };

/** A dock on an edge (`left`, `right`, `bottom`): its layout, size and state, from `nsh/base`. */
export type { DockRegion };

/** Where a dock is: `center` (the area itself), `left`, `right` or `bottom`, from `nsh/base`. */
export type { DockPlacement };

/** A panel as `renderPanel` draws it (its key, `id`), from `nsh/base`. */
export type { DockPanel };

/** What each panel allows (`panels`: closable, zoomable, visible), from `nsh/base`. */
export type { DockPanelOptions };

/** Where a drag would land, as `renderDropIndicator` draws it, from `nsh/base`. */
export type { DockDropIndicator };

/** A dock as `renderDock` draws its chrome, from `nsh/base`. */
export type { DockInfo };

/** Where `movePanel` puts a panel, from `nsh/base`. */
export type { DockTarget };

/** The area's ref: its methods (`addPanel`, `splitAt`, `toggleZoom`…), from `nsh/base`. */
export type { DockAreaRef };

/**
 * A tab as `renderTab` and `renderDragPreview` draw it: `nsh/base`'s `DockTab`, under another name
 * because the tab this library draws is the `DockTab` component.
 */
export type DockTabValue = DockTabData;

/**
 * A dock's tab (what `renderTab` returns): its
 * title sized to it, as wide on either side, muted until the pointer is on
 * it; the shown tab's title in the text color, underlined in the primary
 * color, with the close button `onClose` asks for. `children` follow the
 * title (a badge, a count).
 */
export function DockTab(props: {
  /** The tab's title. */
  title: string;
  /** The tab that is showing. */
  active: boolean;
  /** The test id on the tab. */
  testID?: string;
  /**
   * The tab can be closed: it draws a close button that calls this. With a pointer it sits over
   * the tab's end, faded in while the pointer is on the tab; a touch screen keeps it beside the
   * title, on the shown tab alone; a terminal sets it beside the title, shown while the pointer is
   * on the tab (`dockTabCloseClass` spells the three out).
   */
  onClose?: () => void;
  /** What screen readers say for the close button.
   * @default `Close ${title}` */
  closeAccessibilityLabel?: string;
  /** After the title, before the close button (a badge, a count). */
  children?: JSX.Element;
  /** Over the tab's own classes. */
  class?: string;
  /** Classes toggled on the tab. `null` turns one off. */
  classList?: Record<string, boolean | null | undefined>;
  /** Over the tab's box. */
  style?: StyleProp<ViewStyle>;
}) {
  const [, rest] = split(props, [
    "title",
    "active",
    "testID",
    "onClose",
    "closeAccessibilityLabel",
    "children",
    "class",
    "classList",
    "style",
  ]);
  return (
    <View
      {...rest}
      testID={props.testID}
      class={joinClass("h-9 flex-row items-center gap-1 px-3", props.class)}
      classList={props.classList}
      style={props.style}
    >
      <Text
        style={[dockLabel(), { numberOfLines: 1 }]}
        class={`max-w-40 ${weightClass(font.weight("label"))} ${motionClass("colors")} ${props.active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"}`}
      >
        {props.title}
      </Text>
      {props.children}
      {/* Every tab's close button with a pointer, the shown tab's alone on a touch screen: a tap on
          another tab should select it, not close it by accident. */}
      <If when={props.onClose != null && (platform.desktop || props.active)}>
        <BaseButton
          accessibilityLabel={props.closeAccessibilityLabel ?? `Close ${props.title}`}
          class={dockTabCloseClass()}
          // 20: the close button's `size-5`, so a finger gets the full touch target.
          hitSlop={feedback.touchSlop(20)}
          focusVisibleStyle={feedback.focusRing()}
          onPress={() => props.onClose?.()}
        >
          <Text class="text-muted-foreground" style={dockLabel()}>
            ×
          </Text>
        </BaseButton>
      </If>
      <If when={props.active}>
        <View
          style={{ pointerEvents: "none" }}
          class="bg-primary absolute right-3 bottom-0 left-3 h-0.5 rounded-full"
        />
      </If>
    </View>
  );
}

/** A dragged tab's preview (what `renderDragPreview` returns): its title on a raised chip. */
export function DockDragPreview(props: {
  /** The dragged tab's title. */
  title: string;
  /** Over the chip's own classes. */
  class?: string;
  /** Classes toggled on the chip. `null` turns one off. */
  classList?: Record<string, boolean | null | undefined>;
  /** Over the raised surface. */
  style?: StyleProp<ViewStyle>;
}) {
  const [, rest] = split(props, ["title", "class", "classList", "style"]);
  const chip = computed(() => lookClasses(hostSurfaceStyle(surface("raised"))));
  return (
    <View
      {...rest}
      class={joinClass(
        `${strokeWidthClass("all", stroke.control)} border-border rounded-(--radius-md) px-3 py-1.5`,
        joinClass(chip().class, props.class),
      )}
      classList={props.classList}
      style={[chip().rest, props.style ?? null]}
    >
      <Text
        class={joinClass("text-foreground", weightClass(font.weight("label")))}
        style={dockLabel()}
      >
        {props.title}
      </Text>
    </View>
  );
}

/** A dockable workspace: tabs, splits and edge docks. */
export function DockArea(props: DockAreaProps) {
  const [, rest] = split(props, [
    "class",
    "style",
    "groupClass",
    "groupStyle",
    "tabBarClass",
    "tabBarStyle",
    "tabClass",
    "tabStyle",
    "contentClass",
    "contentStyle",
    "handleClass",
    "handleStyle",
    "handleThumbClass",
    "handleThumbStyle",
    "handleAccessibilityLabel",
    "dockClass",
    "dockStyle",
    "dropIndicatorClass",
    "dropIndicatorStyle",
    "drawerClass",
    "drawerStyle",
    "sheetClass",
    "sheetStyle",
    "backdropClass",
    "backdropStyle",
    "renderTab",
    "renderDragPreview",
    "renderEmpty",
  ]);
  return (
    <BaseDockArea
      {...rest}
      class={props.class}
      style={props.style}
      handleAccessibilityLabel={props.handleAccessibilityLabel ?? RESIZE_HANDLE_LABEL}
      // The app's class follows the look's, and a later background utility replaces `bg-muted`.
      groupClass={joinClass(dockClasses.groupClass, props.groupClass)}
      groupStyle={props.groupStyle}
      tabBarClass={joinClass(dockClasses.tabBarClass, props.tabBarClass)}
      tabBarStyle={[lookClasses(dockTabBarEdge()).rest, props.tabBarStyle ?? null]}
      tabClass={joinClass(dockClasses.tabClass, props.tabClass)}
      tabStyle={props.tabStyle}
      contentClass={joinClass(dockClasses.contentClass, props.contentClass)}
      contentStyle={props.contentStyle}
      handleClass={joinClass(dividerLine("flexBasis").class, props.handleClass)}
      handleStyle={[dividerLine("flexBasis").style, props.handleStyle ?? null]}
      handleThumbClass={joinClass(dockClasses.handleThumbClass, props.handleThumbClass)}
      handleThumbStyle={props.handleThumbStyle}
      dockClass={joinClass(dockClasses.dockClass, props.dockClass)}
      dockStyle={props.dockStyle}
      dropIndicatorClass={joinClass(dockClasses.dropIndicatorClass, props.dropIndicatorClass)}
      dropIndicatorStyle={props.dropIndicatorStyle}
      drawerClass={joinClass(dockClasses.drawerClass, props.drawerClass)}
      drawerStyle={props.drawerStyle}
      sheetClass={joinClass(dockClasses.sheetClass, props.sheetClass)}
      sheetStyle={props.sheetStyle}
      backdropClass={joinClass(dockClasses.backdropClass, props.backdropClass)}
      backdropStyle={props.backdropStyle}
      renderTab={props.renderTab ?? defaultTab}
      renderDragPreview={props.renderDragPreview ?? defaultPreview}
      renderEmpty={props.renderEmpty ?? defaultEmpty}
    />
  );
}

// Private helpers & looks

/**
 * A `DockTab`'s close button (`class`), its glyph `×` in the muted text color. Where it goes and
 * when it shows follow the platform's own tab strips:
 *
 * - With a pointer, it sits over the tab's trailing edge (`absolute right-1 top-2`) and fades in
 *   while the pointer is on the tab (`opacity-0 group-hover:opacity-100`, the tab being the
 *   hover group). Absolute, so the button takes no room in the row: the title keeps its full
 *   width, the fade moves nothing, and a tab is as wide with the pointer on it as without. Its
 *   own `hover:bg-secondary` reads against the tab's fill as the tab does.
 * - A touch screen has no hover to bring a faded button in, so it sits in the row beside the
 *   title (`-mr-1.5` pulls it out to the tab's edge) and is always visible.
 * - A terminal has no room past the title, so its button is in the row too; there a pointer can
 *   arrive (a mouse in a terminal emulator), so it fades in on the tab's hover as the pointer's
 *   does, with no fill of its own.
 *
 * Which tabs draw it is the other half of the convention (`DockTab`'s `onClose`): a pointer shows
 * every tab's, since one can be closed without looking at it first; a touch screen shows only the
 * active tab's, so a tap on any other tab selects it instead of closing it by accident.
 */
const dockTabCloseClass = (): string =>
  terminal
    ? "size-5 items-center justify-center opacity-0 group-hover:opacity-100"
    : platform.desktop
      ? `absolute right-1 top-2 size-5 items-center justify-center rounded-(--radius-md) bg-muted opacity-0 ${motionClass("opacity")} group-hover:opacity-100 hover:bg-secondary`
      : `-mr-1.5 size-5 items-center justify-center rounded-(--radius-md) ${pressedClass()}`;

/**
 * A `DockArea`'s parts (spread it): groups and docks on the inset, a tab
 * bar (its tabs drawn by `DockTab`, a margin apart: they scroll in a row of
 * their own, which the bar's `gap` does not space; its edge's colour is a class
 * (`dockTabBarEdge` through `lookClasses`), the handles' hairlines classes too,
 * `dividerLine`), the handles' thumbs, a drop target edged and tinted in the primary color, the
 * compact presentation's drawer and sheet on the card's surface over the
 * theme's `scrim`, every modal's backdrop.
 */
const dockClasses = {
  groupClass: "flex-1 bg-muted",
  get tabBarClass(): string {
    return joinClass("flex-row", lookClasses(dockTabBarEdge()).class);
  },
  tabClass: "group ml-1 first:ml-0",
  contentClass: "flex-1",
  get handleThumbClass(): string {
    return handleThumb();
  },
  dockClass: "bg-muted",
  // fixed: a drop target's frame is 2 points, its own weight; no theme slot states it.
  dropIndicatorClass: "rounded-(--radius-lg) border-2 border-primary bg-primary/15",
  drawerClass: `${strokeWidthClass("right", stroke.hairline)} border-border bg-card`,
  sheetClass: `rounded-t-(--radius-xl) ${strokeWidthClass("top", stroke.hairline)} border-border bg-card`,
  backdropClass: "bg-scrim",
};

/** The tab bar's bottom edge: `Separator`'s hairline (`stroke.hairline`, `colors.line`). */
function dockTabBarEdge(): ViewStyle {
  return { borderBottomWidth: stroke.hairline, borderColor: colors.line };
}

/** A tab's chrome: its title, with no close button. */
function defaultTab(tab: DockTabData) {
  return <DockTab title={tab.panel} active={tab.active} />;
}

/** A dragged tab, as a chip under the pointer (`DockDragPreview`). */
function defaultPreview(tab: DockTabData) {
  return <DockDragPreview title={tab.panel} />;
}

/** An area with no panels: a quiet line in the middle. */
function defaultEmpty(): JSX.Element {
  return (
    <View class="flex-1 items-center justify-center p-2">
      <Text class="text-muted-foreground" style={dockLabel()}>
        No panels
      </Text>
    </View>
  );
}
