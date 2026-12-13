// An emoji picker panel: the tabs, the skin tone hand, the preview, and the panel that composes
// them, each a part of its own over `nsh/base`'s picker.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { StyleProp, TextStyle, ViewStyle } from "nsh";
import { platform, signal, split, Text, View } from "nsh";
import {
  EmojiPicker,
  Tab,
  Tabs,
  type EmojiEntry,
  type EmojiGroup,
  type EmojiGroupId,
  type EmojiGroupLabels,
  type EmojiPickerRef,
  type EmojiSkinTone,
} from "nsh/base";
import { t } from "nsh/i18n";

import { colors, control, font, rounded, stroke, terminal } from "../theme";
import { focusRingClass } from "./lib/feedback";
import {
  Car,
  Clock,
  Flag,
  Heart,
  Icon,
  Leaf,
  Lightbulb,
  Search,
  Smile,
  User,
  Utensils,
  Volleyball,
  type IconNode,
} from "./lib/icons";
import {
  inkClass,
  joinClass,
  lookClasses,
  stateClass,
  stateProps,
  strokeWidthClass,
} from "./lib/look";
import { compactSinkClass, motionClass } from "./lib/motion";
import { itemRadius } from "./lib/popup";
import { typeClass } from "./lib/typography";
import { tooltipBubble } from "./tooltip";

/** An emoji as the picker hands it over (`onSelect`, `renderItem`), from `nsh/base`. */
export type { EmojiEntry };

/** A section of the picker's tabs, from `nsh/base`. */
export type { EmojiGroup };

/** A section's id, from `nsh/base`. */
export type { EmojiGroupId };

/** The app's names for the sections, from `nsh/base`. */
export type { EmojiGroupLabels };

/** The picker's ref, from `nsh/base`. */
export type { EmojiPickerRef };

/** A skin tone of the picker, from `nsh/base`. */
export type { EmojiSkinTone };

/** A group's heading: quiet semibold, as Slack's. */
export function EmojiHeading(props: {
  group: EmojiGroup;
  /** Tailwind classes on the heading. */
  class?: string;
  /** Tailwind classes toggled on the heading. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the heading. `style` wins over `class`. */
  style?: StyleProp<TextStyle>;
}) {
  const [, rest] = split(props, ["group", "class", "classList", "style"]);
  return (
    <Text
      {...rest}
      class={joinClass(inkClass(colors.mutedForeground), props.class)}
      classList={props.classList}
      style={[
        {
          // The group's heading is the detail role.
          fontSize: font.size("detail"),
          fontWeight: font.weight("title"),
        },
        props.style ?? null,
      ]}
    >
      {props.group.label}
    </Text>
  );
}

/**
 * NSH Gallery's group tabs: the group at the top selected, a press scrolls there. The row is 36
 * points with a pointer and 48 on a touch screen; a tab 32 square with a 17-point glyph with a
 * pointer, 44 tall and sharing the row with a 21-point glyph on touch.
 */
export function EmojiTabs(props: {
  group: string;
  groups: typeof emojiGroups;
  onPress: (id: EmojiGroupId) => void;
  /** Tailwind classes on the tab row, after its own. */
  class?: string;
  /** Tailwind classes toggled on the tab row. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the tab row. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}) {
  const [, rest] = split(props, ["group", "groups", "onPress", "class", "classList", "style"]);
  return (
    <Tabs
      {...rest}
      class={joinClass(
        `flex-row justify-between ${platform.desktop ? "mx-2 mt-1.5 h-9 items-start" : `${strokeWidthClass("top", stroke.hairline)} border-line mx-1 h-12 items-end`}`,
        props.class,
      )}
      classList={props.classList}
      style={props.style}
      indicatorClass={
        platform.desktop
          ? "bottom-0 mx-2 h-0.5 rounded-full bg-foreground"
          : "top-0 mx-3 h-0.5 rounded-full bg-foreground"
      }
    >
      <Each of={props.groups} key={(g) => g.id}>
        {(g) => (
          <Tab
            selected={props.group === g().id}
            onPress={() => props.onPress(g().id)}
            accessibilityLabel={g().label()}
            tooltip={tooltipBubble(g().label())}
            class={`${control("list").hoverClass} ${control("list").highlightClass(false)} items-center justify-center rounded-(--radius-md) ${focusRingClass()} ${platform.desktop ? "h-8 w-8 shrink" : "h-11 flex-1"}`}
          >
            {terminal ? (
              <Text>{g().emoji}</Text>
            ) : (
              <Icon
                icon={g().icon}
                size={platform.desktop ? 17 : 21}
                tint={props.group === g().id ? colors.foreground : colors.mutedForeground}
              />
            )}
          </Tab>
        )}
      </Each>
    </Tabs>
  );
}

/**
 * NSH Gallery's skin tone hand beside the search field: a press lays the six tones
 * out beside it, a press on one takes it (Slack's). A tone is a 24-point
 * well with a 15-point hand with a pointer, 32 with a 19-point hand on a
 * touch screen.
 */
export function EmojiTones(props: {
  tone: EmojiSkinTone;
  onChange: (tone: EmojiSkinTone) => void;
  /** Tailwind classes on the root (the hand while closed, the row while open), after its own. */
  class?: string;
  /** Tailwind classes toggled on that root. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over that root. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}) {
  const [, rest] = split(props, ["tone", "onChange", "class", "classList", "style"]);
  const open = signal(false);
  const current = () => tones.find((skin) => skin.tone === props.tone) ?? tones[0];
  // One hand: the chosen one sits on the page's fill, cut out of the panel — a `selected:` class,
  // the same state it announces (`accessibilityState.selected`). A chosen hand takes no hover
  // wash: the variant would otherwise repaint it under the pointer.
  const hand = (
    skin: (typeof tones)[number],
    onPress: () => void,
    selected = false,
    root = false,
  ) => (
    <View
      {...(root ? rest : {})}
      role="button"
      accessibilityLabel={skin.label()}
      {...stateProps({ selected })}
      onPress={onPress}
      class={joinClass(
        `${selected ? "" : control("list").hoverClass} items-center justify-center rounded-(--radius-md) ${motionClass("transform")} ${compactSinkClass()} ${platform.desktop ? "size-6" : "size-8"} ${lookClasses({ backgroundColor: colors.background }, "selected").class}`,
        root ? props.class : undefined,
      )}
      classList={root ? props.classList : undefined}
      style={root ? props.style : undefined}
    >
      <Text
        style={{
          // font: a skin-tone glyph is sized to its row, not a type role.
          fontSize: platform.desktop ? 15 : 19,
        }}
      >
        {skin.hand}
      </Text>
    </View>
  );
  return (
    <If when={open()} else={hand(current(), () => open.set(true), false, true)}>
      <View
        {...rest}
        class={props.class}
        classList={props.classList}
        style={[{ flexDirection: "row", gap: 1 }, props.style ?? null]}
      >
        {tones.map((skin) =>
          hand(
            skin,
            () => {
              props.onChange(skin.tone);
              open.set(false);
            },
            skin.tone === props.tone,
          ),
        )}
      </View>
    </If>
  );
}

/** The emoji under the pointer or the keys, named; a hint while none is. */
export function EmojiPreview(props: {
  entry: EmojiEntry | null;
  hint: string;
  /** Tailwind classes on the preview, after its own. */
  class?: string;
  /** Tailwind classes toggled on the preview. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the preview. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}) {
  const [, rest] = split(props, ["entry", "hint", "class", "classList", "style"]);
  return (
    <View
      {...rest}
      class={joinClass(
        `${strokeWidthClass("top", stroke.hairline)} border-line h-12 flex-row items-center gap-2.5 px-3`,
        props.class,
      )}
      classList={props.classList}
      style={props.style}
    >
      <If
        when={props.entry}
        else={
          <Text class={inkClass(colors.mutedForeground)} style={{ fontSize: font.size("detail") }}>
            {props.hint}
          </Text>
        }
      >
        {(entry) => (
          <>
            <Text
              style={{
                // font: a preview's emoji is a glyph sized to the row, not text.
                fontSize: 26,
              }}
            >
              {entry().emoji}
            </Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                class={inkClass(colors.foreground)}
                style={{
                  numberOfLines: 1,
                  fontSize: font.size("body"),
                  fontWeight: font.weight("label"),
                }}
              >
                {capitalized(entry().label)}
              </Text>
              <Text
                class={inkClass(colors.mutedForeground)}
                style={{ numberOfLines: 1, fontSize: font.size("caption") }}
              >
                {emojiGroups.find((g) => g.id === entry().group)?.label()}
              </Text>
            </View>
          </>
        )}
      </If>
    </View>
  );
}

/**
 * The whole picker: tabs, search with the skin tone hand, the grid, the
 * preview on a desktop (the tabs at the bottom on a phone, `fill`ing the
 * sheet). `recent` leads; the skin tone is kept for the app's session.
 */
export function EmojiPanel(props: {
  onSelect: (e: { emoji: string; base: string }) => void;
  onCancel?: () => void;
  recent?: string[];
  fill?: boolean;
  /** Tailwind classes on the picker, after its size. */
  class?: string;
  /** Tailwind classes toggled on the picker. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the picker. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
  /** The picker's test id. */
  testID?: string;
  /** What screen readers call the grid and its search field: `ui.emojiPicker.label` (`Emoji`,
   * in the app's language) without one.
   */
  accessibilityLabel?: string;
}) {
  const [, rest] = split(props, [
    "onSelect",
    "onCancel",
    "recent",
    "fill",
    "class",
    "classList",
    "style",
    "testID",
    "accessibilityLabel",
  ]);
  const tone = signal<EmojiSkinTone>("none");
  const group = signal<string>("");
  const active = signal<EmojiEntry | null>(null);
  let picker: EmojiPickerRef | undefined;
  const groups = () =>
    emojiGroups.filter((g) => g.id !== "recent" || (props.recent?.length ?? 0) > 0);
  // One tabs element for the panel's life. The `header` slot is a builder that runs again whenever
  // a signal it read changes, and a `tabs()` called there read `group()`: every group the grid
  // reported built a new row, so the indicator's move started over and the keyboard focus on a tab
  // was lost. Built here, once, its `group` is read where the tabs draw it and the selection still
  // follows the grid.
  const tabs = (
    <EmojiTabs
      group={group() || groups()[0].id}
      groups={groups()}
      // Jump: a group can be thousands of rows away, and an animated scroll builds every row between
      // the tab's group and the one it leaves. A tab is a jump, as Slack's, so the picker stays
      // responsive on the way to Flags.
      onPress={(id) => picker?.scrollToGroup(id, false)}
    />
  );
  return (
    <EmojiPicker
      {...rest}
      ref={(r) => (picker = r)}
      // In the terminal as wide as its grid: twelve cells of three columns and the rows' padding.
      // Elsewhere 342 points, or the container's width when that is narrower: the cells share it.
      class={joinClass(
        props.fill ? "flex-1" : terminal ? "h-[392px] w-[304px]" : "h-[392px] w-[342px] max-w-full",
        props.class,
      )}
      classList={props.classList}
      style={props.style}
      recent={props.recent ?? []}
      skinTone={tone()}
      groupLabels={emojiGroupLabels()}
      // density: nine emoji a row with a pointer, eight on touch.
      columns={terminal ? 12 : platform.desktop ? 9 : 8}
      emojiVersion="15.1"
      autoFocus={platform.desktop}
      placeholder={t("ui.emojiPicker.search")}
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel ?? t("ui.emojiPicker.label")}
      searchAccessibilityLabel={t("ui.emojiPicker.search")}
      onSelect={({ emoji, base }) => props.onSelect({ emoji, base })}
      onCancel={props.onCancel}
      onGroupChange={({ group: next }) => group.set(next)}
      onHighlightChange={({ highlighted }) => active.set(highlighted)}
      searchBarClass={emojiPickerClasses.searchBar}
      searchClass={emojiPickerClasses.search}
      listClass={emojiPickerClasses.list}
      rowClass={emojiPickerClasses.row}
      groupClass={emojiPickerClasses.group}
      itemClass={emojiPickerClasses.item}
      searchPrefix={
        // density: NSH Gallery's 14-point search glyph with a pointer, 16 on touch.
        <Icon icon={Search} size={platform.desktop ? 14 : 16} tint={colors.mutedForeground} />
      }
      searchSuffix={<EmojiTones tone={tone()} onChange={(next) => tone.set(next)} />}
      header={props.fill ? undefined : tabs}
      footer={props.fill ? tabs : <EmojiPreview entry={active()} hint={t("ui.emojiPicker.hint")} />}
      empty={
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            paddingBottom: 24,
          }}
        >
          <Text
            style={{
              // font: the empty state's magnifier is a glyph, not text.
              fontSize: 28,
            }}
          >
            🔍
          </Text>
          <Text class={inkClass(colors.mutedForeground)} style={{ fontSize: font.size("body") }}>
            {t("ui.emojiPicker.empty")}
          </Text>
        </View>
      }
      loading={
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Text class={inkClass(colors.mutedForeground)} style={{ fontSize: font.size("body") }}>
            {t("ui.emojiPicker.loading")}
          </Text>
        </View>
      }
      renderGroup={(g) => <EmojiHeading group={g} />}
    />
  );
}

// Private helpers & looks

/**
 * The groups, their names and their tabs' icons; in the terminal, which draws no icons, an emoji of
 * the group (two Cells, no variation selector, whose width terminals disagree on). A name is a
 * function: `t` reads the language where the tab or the heading draws it.
 */
const emojiGroups: { id: EmojiGroupId; label: () => string; icon: IconNode; emoji: string }[] = [
  { id: "recent", label: () => t("ui.emojiPicker.frequentlyUsed"), icon: Clock, emoji: "🕘" },
  {
    id: "smileysEmotion",
    label: () => t("ui.emojiPicker.smileysEmotion"),
    icon: Smile,
    emoji: "😀",
  },
  { id: "peopleBody", label: () => t("ui.emojiPicker.peopleBody"), icon: User, emoji: "👋" },
  { id: "animalsNature", label: () => t("ui.emojiPicker.animalsNature"), icon: Leaf, emoji: "🐻" },
  { id: "foodDrink", label: () => t("ui.emojiPicker.foodDrink"), icon: Utensils, emoji: "🍔" },
  { id: "travelPlaces", label: () => t("ui.emojiPicker.travelPlaces"), icon: Car, emoji: "🚗" },
  { id: "activities", label: () => t("ui.emojiPicker.activities"), icon: Volleyball, emoji: "⚽" },
  { id: "objects", label: () => t("ui.emojiPicker.objects"), icon: Lightbulb, emoji: "💡" },
  { id: "symbols", label: () => t("ui.emojiPicker.symbols"), icon: Heart, emoji: "🔣" },
  { id: "flags", label: () => t("ui.emojiPicker.flags"), icon: Flag, emoji: "🏁" },
];

/** The groups' headings, read where the picker draws them, so a language change lands. */
const emojiGroupLabels = () =>
  Object.fromEntries(emojiGroups.map((g) => [g.id, g.label()])) as EmojiGroupLabels;

/** The skin tones in the hand's order, and the hand that shows each. */
const tones: { tone: EmojiSkinTone; hand: string; label: () => string }[] = [
  { tone: "none", hand: "✋", label: () => t("ui.emojiPicker.toneDefault") },
  { tone: "light", hand: "✋🏻", label: () => t("ui.emojiPicker.toneLight") },
  { tone: "mediumLight", hand: "✋🏼", label: () => t("ui.emojiPicker.toneMediumLight") },
  { tone: "medium", hand: "✋🏽", label: () => t("ui.emojiPicker.toneMedium") },
  { tone: "mediumDark", hand: "✋🏾", label: () => t("ui.emojiPicker.toneMediumDark") },
  { tone: "dark", hand: "✋🏿", label: () => t("ui.emojiPicker.toneDark") },
];

/**
 * The classes of NSH Gallery's picker. With a pointer the search bar is 32 points high with the
 * `label` role's 14-point text, a group's heading the detail role; on a touch screen 40 and 15. A
 * cell is 36 points with a 22-point glyph with a pointer, 48 and 28 on touch.
 */
const emojiPickerClasses = {
  searchBar: `flex-row items-center gap-2 rounded-(--radius-md) bg-secondary ${platform.desktop ? "mx-2.5 mt-2 h-8 pl-2.5 pr-1" : "mx-3 mt-1 h-10 pl-3 pr-1.5"}`,
  search: `flex-1 ${typeClass("label", "body")} text-foreground placeholder:text-muted-foreground`,
  list: "mt-1 flex-1",
  /** Eight points each side: some glyphs (🫡) reach past their cell. */
  row: "px-2",
  group: platform.desktop ? "px-3 pt-2.5 pb-1" : "px-3.5 pt-3 pb-1.5",
  /**
   * A cell: quiet until the pointer or the keys are on it (the list's hover wash and highlight, one
   * gray for both, as Slack's), sunk while pressed; in the terminal three Cells, the emoji's two
   * and a column between them. On touch a press is the wash (`active:`), since the cell never
   * hovers. Its corner is the list row's (`itemRadius`, concentric with the panel), not the fixed
   * `radius-md` of the square glyph buttons above: a glyph cell stretches with its column.
   */
  get item(): string {
    const corner = lookClasses(rounded(itemRadius())).class;
    const activeHover = stateClass(
      lookClasses({ backgroundColor: control("list").hover }).class,
      "active",
    );
    return terminal
      ? `w-6 h-4 items-center justify-center ${control("list").highlightClass(false)}`
      : platform.desktop
        ? // font: an emoji is a glyph sized to its cell, not text.
          `h-9 flex-1 items-center justify-center ${corner} text-[22px] ${motionClass("colors")} ${motionClass("transform")} ${control("list").hoverClass} ${control("list").highlightClass(false)} ${compactSinkClass()}`
        : // font: an emoji is a glyph sized to its cell, not text.
          `h-12 flex-1 items-center justify-center ${corner} text-[28px] ${activeHover} ${control("list").highlightClass(false)}`;
  },
};

/** A label's first letter up: the emoji's name as a sentence. */
const capitalized = (s: string) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);
