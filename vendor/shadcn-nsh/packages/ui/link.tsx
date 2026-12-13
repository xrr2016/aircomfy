// A link: the look (`linkLook` and its companions) and the `Link` that wears it.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { JSX, ViewStyle } from "nsh";
import { split, Text, View } from "nsh";
import { Link as BaseLink, type LinkProps as BaseLinkProps } from "nsh/base";

import { alpha, colors, feedback, font } from "../theme";
import { disabledStyle, pressedClass } from "./lib/feedback";
import { ExternalLink, Icon } from "./lib/icons";
import { inkClass, joinClass, lookClasses } from "./lib/look";
import { motionClass } from "./lib/motion";

/**
 * `nsh/base`'s Link in the look of `linkLook` with `LinkText` for a string child.
 * Every base prop passes through; `class` follows the look, `classList` passes through, and the
 * style props go over the look's.
 */
export type LinkProps = Omit<BaseLinkProps, "children"> & {
  /** A quiet footer's link: muted, no static underline. */
  quiet?: boolean;
  /** The page it names is the one shown. */
  current?: boolean;
  /** The app has opened it before (muted). */
  visited?: boolean;
  /** Inline on a paragraph's baseline. */
  inline?: boolean;
  /** External arrow after the label. */
  icon?: boolean;
  /** A string is the label; anything else is drawn as given. What the link draws is its name for
   * screen readers, which `accessibilityLabel` says when the app gives one. */
  children?: string | JSX.Element;
};

/** A text link: its label with the underline and the bar that grows under the pointer, an
 * arrow when it goes outside the app. */
export function Link(props: LinkProps) {
  const [, rest] = split(props, [
    "quiet",
    "current",
    "visited",
    "inline",
    "icon",
    "children",
    "class",
    "classList",
    "style",
    "focusVisibleStyle",
    "disabledStyle",
  ]);
  // Read where used, so the look follows the props and the appearance (light / dark).
  const state = (): LinkState => ({
    disabled: !!props.disabled,
    current: props.current,
    visited: props.visited,
    quiet: props.quiet,
  });
  const look = () => linkLook({ ...state(), inline: props.inline });
  return (
    <BaseLink
      {...rest}
      class={joinClass(look().class, props.class)}
      classList={props.classList}
      style={props.style}
      disabledStyle={[look().disabledStyle, props.disabledStyle ?? null]}
      focusVisibleStyle={[look().focusVisibleStyle, props.focusVisibleStyle ?? null]}
    >
      {(() => {
        // Read once, here where the link is drawn (`marker.tsx` reads in the same shape): a
        // string is `LinkText`, anything else as it is.
        const kids = props.children;
        return typeof kids === "string" ? (
          <LinkText label={kids} {...state()} icon={props.icon} />
        ) : (
          kids
        );
      })()}
    </BaseLink>
  );
}

// Private helpers

/** The text's color, eased over the theme's `motion.state`; none with reduced motion. */
const colorTransition = () => motionClass("colors");

/** The underline's bar and the arrow, eased over the theme's `motion.state`; none with reduced motion. */
const slideTransition = () => motionClass("transform");

/** How much of the label's size the arrow outside the app takes. */
const ARROW_RATIO = 0.85;

/** What a link is, for its color (`linkColor`). */
interface LinkState {
  disabled?: boolean;
  /** The page it names is the one shown. */
  current?: boolean;
  /** The app has opened it before. */
  visited?: boolean;
  /** A quiet link (a footer's): the muted text color, no static underline. */
  quiet?: boolean;
}

/** A link's color: the accent; muted once visited; the text color for the
 * current page; muted when quiet; the muted text color while disabled, its content faded as
 * every disabled control's. */
function linkColor(o?: LinkState): string {
  return o?.disabled
    ? colors.mutedForeground
    : o?.current
      ? colors.foreground
      : o?.visited
        ? colors.mutedForeground
        : o?.quiet
          ? colors.mutedForeground
          : colors.primary;
}

/**
 * A `Link`'s own look: a row of its text and icon, the `group` they follow, its ink (`linkColor`,
 * a state chosen here where no variant spells it) as a class its text inherits, dimmed while
 * pressed, the theme's disabled fade while disabled, the keyboard's focus ring around it;
 * `inline` on a paragraph's baseline, else as wide as its text.
 */
function linkLook(o: LinkState & { inline?: boolean }) {
  return {
    get class(): string {
      return [
        "group flex-row items-center gap-1 rounded-(--radius-md)",
        inkClass(linkColor(o)),
        pressedClass(),
        colorTransition(),
        o.inline ? "align-text-bottom" : "self-start",
      ]
        .filter(Boolean)
        .join(" ");
    },
    get disabledStyle(): ViewStyle | undefined {
      return o.disabled ? disabledStyle() : undefined;
    },
    get focusVisibleStyle(): ViewStyle {
      return feedback.focusRing({ offset: 2 });
    },
  };
}

/** Where a link's rule sits (the `LinkText` covers): under the text, full width. */
// fixed: a link's underline is its own weight (1 point; 1.5 when current) — no theme states it.
const underlineBase = "absolute right-0 bottom-0 left-0 h-px";

/**
 * A link's text (the child of a `Link` in `linkLook`): `label` in the link's ink (which the `Link`
 * states as a class, inherited here and by its covers), medium weight, semibold on the current
 * page; a quiet hairline under it (none when quiet or disabled) and a 1.5-point bar of its ink
 * over that, growing from the left under the pointer and always there on the current page;
 * `icon` an arrow to a site outside the app, which nudges out of its box under the pointer.
 */
function LinkText(props: LinkState & { label: string; size?: number; icon?: boolean }) {
  const size = () => props.size ?? font.size("body");
  const ink = () => linkColor(props);
  return (
    <>
      <View>
        <Text
          class={colorTransition()}
          style={{
            fontSize: size(),
            fontWeight: props.current ? font.weight("title") : font.weight("label"),
          }}
        >
          {props.label}
        </Text>
        <If when={!props.quiet && !props.disabled}>
          <View
            class={`${underlineBase} ${colorTransition()} ${lookClasses({ backgroundColor: alpha(ink(), 0.35) }).class}`}
          />
        </If>
        <If when={!props.disabled}>
          <View
            class={`absolute right-0 bottom-0 left-0 h-[1.5px] origin-left rounded-full ${slideTransition()} ${lookClasses({ backgroundColor: ink() }).class} ${props.current ? "scale-x-[1]" : "scale-x-0 group-hover:scale-x-[1]"}`}
          />
        </If>
      </View>
      <If when={props.icon}>
        <View
          class={`${slideTransition()} group-hover:translate-x-0.5 group-hover:-translate-y-0.5`}
        >
          <Icon icon={ExternalLink} size={Math.round(size() * ARROW_RATIO)} tint={ink()} />
        </View>
      </If>
    </>
  );
}
