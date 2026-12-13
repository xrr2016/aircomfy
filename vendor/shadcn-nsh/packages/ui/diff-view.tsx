// Diff view: the `DiffView` that wears the diff look, `DiffHunkActions`, and `diffHunkTone`.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { StyleProp, TextStyle, ViewStyle } from "nsh";
import { split, Text, View } from "nsh";
import {
  DiffView as BaseDiffView,
  type DiffChange,
  type DiffViewClasses,
  type DiffViewProps as BaseDiffViewProps,
  type DiffViewStyles,
} from "nsh/base";
import { t } from "nsh/i18n";

/** A diff's added and removed line counts, from `nsh/base`. */
export type { DiffStats } from "nsh/base";

/** One change of a diff, from `nsh/base`. */
export type { DiffChange } from "nsh/base";

/** A diff view's ref, from `nsh/base`. */
export type { DiffViewRef } from "nsh/base";

import { alpha, colors, isDark, terminal, toneColor, type Tone } from "../theme";
import { Button, buttonGlyph, buttonLabel, type ButtonVariant } from "./button";
import { Check, Icon, Undo2, type IconNode } from "./lib/icons";
import { inkClass, joinClass, lookClasses } from "./lib/look";
import { baseChange, type ChangeDetails } from "./lib/state";
import { read, type Live } from "./lib/utils";

/** Theme layer on `nsh/base` DiffView. Diffing stays in base. */
export type DiffViewProps = Omit<BaseDiffViewProps, "onChange"> & {
  /** A change was reverted or kept: the texts now, as `oldValue` and `newValue`; `details` says
   * how (`reason: "none"`: `nsh/base` carries no reason for the press). */
  onChange?: (change: DiffChange, details: ChangeDetails) => void;
};

/**
 * A `DiffView`'s actions on a change (what `renderHunkActions` returns):
 * Revert, secondary, and Keep, the primary citrus, as compact chips over
 * the end of the change's first row, so they cover as little code as they
 * can (gpui-component's diff); `iconOnly`, for a narrow view, shows their
 * icons (undo, check), named for screen readers (`ui.diffView.change`, the
 * action and the change's number).
 */
export type DiffHunkActionsProps = {
  index: number;
  iconOnly?: boolean;
  /** The tone of the row it sits on (`diffHunkTone` says which), usual `up` / `down`; a function is read where the backing is drawn. */
  tone?: Live<Tone>;
  onRevert: () => void;
  onKeep: () => void;
  /** Tailwind classes on the action row. The row's look is style, so these stand alone. */
  class?: string;
  /** Tailwind classes toggled on the action row. */
  classList?: Record<string, boolean | null | undefined>;
  /** Over the row's look. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
};

/** The styles of a diff's parts, from `nsh/base`. */
export type { DiffViewStyles };

/** Two texts, or a patch. `classes` and `styles` override the diff look part by part. */
export function DiffView(props: DiffViewProps) {
  const [, rest] = split(props, ["styles", "class", "classList", "style", "onChange"]);
  // The look is made in the JSX, not in the body: its getters then read the theme where the
  // view reads them, so a page that starts in light and switches to dark draws the dark tints.
  return (
    <BaseDiffView
      {...rest}
      onChange={(event) => props.onChange?.(event.change, baseChange())}
      class={props.class}
      classList={props.classList}
      style={props.style}
      classes={mergeClasses(diffViewClasses(), props.classes)}
      styles={mergeStyles(diffViewStyles(), props.styles)}
    />
  );
}

/** Revert and Keep, as compact chips over the end of a change's first row. */
export function DiffHunkActions(props: DiffHunkActionsProps) {
  const [, rest] = split(props, [
    "index",
    "iconOnly",
    "tone",
    "onRevert",
    "onKeep",
    "class",
    "classList",
    "style",
  ]);
  // On a backing of the row's own color (`tone`: the change's first row, an
  // added or a deleted line as the diff look tints them; the card's
  // otherwise) that fades in from the left, so the code they cover ends in a
  // fade instead of a cut glyph, and nothing shows between the chips or
  // after them: it reaches the row's right edge, past the 8 points the view
  // keeps free there.
  const backing = () => {
    const tone = read(props.tone);
    return tone ? solidTint(tone) : colors.card;
  };
  return (
    <View
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[hunkActionsStyle(backing), props.style ?? null]}
    >
      <HunkAction
        variant="secondary"
        label={t("ui.diffView.revert")}
        icon={Undo2}
        index={props.index}
        iconOnly={props.iconOnly}
        onPress={props.onRevert}
      />
      <HunkAction
        variant="default"
        label={t("ui.diffView.keep")}
        icon={Check}
        index={props.index}
        iconOnly={props.iconOnly}
        onPress={props.onKeep}
      />
    </View>
  );
}

// Shared diff view primitives

/**
 * The tone of the row a change's actions sit on (`DiffHunkActions`'s `tone`): split, the change's
 * first row on the new side, an added line unless the change only deletes (a filler there, on the
 * card); unified, its first line, a deleted one unless it only adds.
 */
export function diffHunkTone(
  hunk: { oldLines: number; newLines: number },
  layout: "split" | "unified",
): "success" | "destructive" | undefined {
  if (layout === "unified") return hunk.oldLines > 0 ? "destructive" : "success";
  return hunk.newLines > 0 ? "success" : undefined;
}

// Private helpers & looks

/**
 * A `DiffView`'s colors of change in the theme's tones (its `classes`): added lines on the up
 * tint, deleted on the down tint, both opaque on the card so what lies over them (the actions
 * on a change) matches them; the words changed within a line take a stronger tint of the tone.
 * The fills are classes, so an app's own class on a part restyles it.
 */
function diffViewClasses(): DiffViewClasses {
  return {
    get lineAdded() {
      return lookClasses({ backgroundColor: solidTint("success") }).class;
    },
    get lineDeleted() {
      return lookClasses({ backgroundColor: solidTint("destructive") }).class;
    },
    get wordAdded() {
      return lookClasses({ backgroundColor: alpha(colors.success, 0.28) }).class;
    },
    get wordDeleted() {
      return lookClasses({ backgroundColor: alpha(colors.destructive, 0.28) }).class;
    },
    get indicatorAdded() {
      return inkClass(colors.success);
    },
    get indicatorDeleted() {
      return inkClass(colors.destructive);
    },
  };
}

/** A `DiffView`'s parts a class cannot say: what selects and what does not. */
function diffViewStyles(): DiffViewStyles {
  return {
    // A line's code is content and selects on its own, so a change can be copied line by line;
    // the numbers and the `+` / `−` beside them mark the rows and stay out of it.
    get line(): TextStyle {
      return { userSelect: "text" };
    },
    get lineNumber(): TextStyle {
      return { userSelect: "none" };
    },
    get indicatorAdded(): TextStyle {
      return { userSelect: "none" };
    },
    get indicatorDeleted(): TextStyle {
      return { userSelect: "none" };
    },
  };
}

/** How much of a tone a solid tint carries: 10 % over a light base, 16 % over a dark one, where the
 * same mix would read quieter. */
const SOLID_TINT = { light: 10, dark: 16 } as const;

/** A tone's tint as `toneTint` shows it on `base` (default the card), but
 * opaque: for what overlaps, such as stacked avatars or the actions over a
 * changed line, where a translucent tint would let what is under it show
 * through. */
const solidTint = (tone: Tone, base: string = colors.card) =>
  tone === "neutral"
    ? colors.secondary
    : `color-mix(in srgb, ${toneColor(tone)} ${isDark() ? SOLID_TINT.dark : SOLID_TINT.light}%, ${base})`;

/** What a `DiffView` keeps free at the right of its rows, where its actions on a change sit. */
const diffPad = 8;

/** One action on a diff's change: a chip 20 points high, its label 11
 * points in the interface's font (the diff's text is monospaced), or only
 * its icon, 20 points square. */
function HunkAction(props: {
  variant: ButtonVariant;
  label: string;
  icon: IconNode;
  index: number;
  iconOnly?: boolean;
  onPress: () => void;
}) {
  // The chip's box over the button's small size: 20 points square, its corners tighter than a
  // control's, and no room beside the glyph when it is the only thing in it.
  const chip = terminal
    ? undefined
    : { height: 20, minWidth: 20, paddingHorizontal: props.iconOnly ? 0 : 6 };
  return (
    <Button
      variant={props.variant}
      size="sm"
      class="rounded-[5px]"
      style={chip}
      onPress={props.onPress}
      accessibilityLabel={t("ui.diffView.change", { label: props.label, index: props.index + 1 })}
    >
      {props.iconOnly && !terminal ? (
        <Icon {...buttonGlyph(props.variant, { size: "sm" })} icon={props.icon} size={11} />
      ) : (
        <Text
          class="font-sans"
          style={{
            ...buttonLabel({ size: "sm" }),
            // No type role has this size: a diff header's compact label is 11.
            fontSize: terminal ? undefined : 11,
          }}
        >
          {props.label}
        </Text>
      )}
    </Button>
  );
}

function mergeClasses(base: DiffViewClasses, consumer?: DiffViewClasses | null): DiffViewClasses {
  if (consumer == null) return base;
  const merged: DiffViewClasses = {};
  for (const part of Object.keys(base) as (keyof DiffViewClasses)[]) {
    Object.defineProperty(merged, part, {
      enumerable: true,
      get: () => joinClass(base[part], consumer[part] ?? ""),
    });
  }
  return merged;
}

function mergeStyles(base: DiffViewStyles, consumer?: DiffViewStyles | null): DiffViewStyles {
  if (consumer == null) return base;
  // Each part is read where the view reads it, never here: spreading the look's getters would
  // capture the colors of the appearance the page first drew in.
  const merged: DiffViewStyles = {};
  for (const part of Object.keys(base) as (keyof DiffViewStyles)[]) {
    Object.defineProperty(merged, part, {
      enumerable: true,
      get: () => consumer[part] ?? base[part],
    });
  }
  return merged;
}

/** The action row: a plain row in the terminal, a left fade over the change's tint elsewhere. */
function hunkActionsStyle(backing: () => string): ViewStyle {
  if (terminal) return { flexDirection: "row", gap: 4 };
  return {
    flexDirection: "row",
    gap: 4,
    // physical: `nsh/base`'s DiffView anchors the actions at the row's right and keeps its free room
    // there, and the fade below is a 90deg gradient; both would need the base to mirror first.
    paddingLeft: 16,
    paddingRight: 4 + diffPad,
    marginRight: -diffPad,
    backgroundImage: `linear-gradient(90deg, ${alpha(backing(), 0)} 0%, ${backing()} 12px)`,
  };
}
