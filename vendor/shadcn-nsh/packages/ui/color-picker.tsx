// A color picker: the fields, panel, trigger and popover, the area and slider a custom layout puts
// together, and the values a custom layout reads (`formatColor`, `inkOn`).
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type {
  AccessibilityState,
  InputStyle,
  JSX,
  StyleProp,
  TextStyle,
  ViewRef,
  ViewStyle,
} from "nsh";
import { Clipboard, reduceMotion, signal, split, Text, token, View } from "nsh";
import {
  type ColorChannel,
  ColorArea as BaseColorArea,
  type ColorAreaProps as BaseColorAreaProps,
  ColorEyeDropper,
  ColorField,
  type ColorFormat,
  ColorPicker,
  ColorSlider as BaseColorSlider,
  type ColorSliderProps as BaseColorSliderProps,
  type ColorSpace,
  ColorSwatch,
  Menu,
  MenuItem,
  Popover,
} from "nsh/base";
import { t, type TranslationKey } from "nsh/i18n";

import {
  colors,
  feedback,
  motion,
  rounded,
  terminal,
  TERMINAL_COLUMN,
  TERMINAL_ROW,
  font,
  shape,
  stroke,
} from "../theme";
import { IconButton, iconButtonLook } from "./button";
import { fieldLook, fieldSize, fieldText, fieldTextClass } from "./lib/field-look";
import { controlAccessibilityState, joinFieldState, useFieldControl } from "./lib/field-state";
import { Check, ChevronDown, Copy, Icon, Pipette } from "./lib/icons";
import { inkClass, joinClass, lookClasses, strokeWidthClass } from "./lib/look";
import { cssMotion } from "./lib/motion";
import { MenuMark, menuIndicator, PopIn, popoverSurface } from "./lib/popup";
import { baseChange, useCopied, type ChangeDetails } from "./lib/state";
import { type Live, pointer, read } from "./lib/utils";
import { menuItemLabel, menuItemLook, menuItemNote, menuItemSize, menuPopup } from "./menu";
import { Picker } from "./select";

/** Props of `ColorFields`. */
export interface ColorFieldsProps {
  /** The color as the picker last reported it (`#rrggbbaa`): the menu's previews. */
  value: string;
  /** What the fields' labels start with ("Fill color"): screen readers hear `t("ui.colorPicker.hex")` and `t("ui.colorPicker.channel")` with it. */
  name: string;
  /** The format the fields show: hex, or the channels of its space. */
  format: ColorFormat;
  /** A format chosen from the fields' menu: it, and how it was chosen (`reason: "none"`: `nsh/base`
   * carries no reason for a choice). */
  onFormatChange: (format: ColorFormat, details: ChangeDetails) => void;
  /** A field of the opacity at the end, in percent. */
  alpha?: boolean;
  /** Tailwind classes on the well, after the field look. */
  class?: string;
  /** Tailwind classes toggled on the well. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the well. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}

/** Props of `ColorPanel`. */
export interface ColorPanelProps extends ColorFieldsProps {
  /** Preset swatches under the fields. */
  swatches?: readonly string[];
  /** Tailwind classes on the panel. */
  class?: string;
  /** Tailwind classes toggled on the panel. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the panel. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}

/** A color as the picker hands it over: the color, and the color written as `format` says. */
export interface ColorPickerColor {
  value: string;
  formatted: string;
}

/** Props of `ColorPopover`. */
export interface ColorPopoverProps {
  /** What screen readers call the trigger and the panel's parts; the trigger reads `<name>, <value>`. */
  name: string;
  /** The color, `#rrggbbaa` (controlled). Leave it out and the picker keeps its own. */
  value?: string;
  /** The color at first, while `value` is not set.
   * @default "#000000ff"
   */
  defaultValue?: string;
  /** The format the fields, the trigger and the `formatted` of the callbacks use.
   * @default "hex"
   */
  format?: ColorFormat;
  /** The format at first, while `format` is not set.
   * @default "hex"
   */
  defaultFormat?: ColorFormat;
  /** The opacity too: its slider and field, and a wider popover for the field. */
  alpha?: boolean;
  /** It cannot be opened: the trigger takes the theme's disabled field, where it states one, else 50%. */
  disabled?: boolean;
  /** Tailwind classes on the trigger, after its look. */
  class?: string;
  /** Tailwind classes toggled on the trigger. */
  classList?: Record<string, boolean | null | undefined>;
  /** The trigger's own style (its width), over the look's. */
  style?: StyleProp<ViewStyle>;
  /** Its test id (`ColorTrigger`'s). */
  testID?: string;
  /** What screen readers are told of the trigger's state, over the one its field gives it (a
   * rejected field's `invalid`). */
  accessibilityState?: AccessibilityState;
  /** The user changed the color: it, and it written as `format` says; `details` says how
   * (`reason: "none"`: `nsh/base` carries no reason for a change). */
  onValueChange?: (value: ColorPickerColor, details: ChangeDetails) => void;
  /** The user chose a format from the fields' menu: it; `details` says how (`reason: "none"`). */
  onFormatChange?: (format: ColorFormat, details: ChangeDetails) => void;
  /** The user's change ended (the pointer lifted, a key, a field left or submitted): the color it
   * ended at, written as `format` says. */
  onValueCommit?: (value: ColorPickerColor, details: ChangeDetails) => void;
}

/** What a channel of the panel edits (red, hue, chroma…), from `nsh/base`. */
export type { ColorChannel };

/** How a color is written out (`hex`, `rgb`, `hsl`, `oklch`…), from `nsh/base`. */
export type { ColorFormat };

/** The space the sliders and the plane work in, from `nsh/base`. */
export type { ColorSpace };

/** Props of `ColorArea`: `nsh/base`'s area, with `class` / `style` over the look. */
export interface ColorAreaProps extends BaseColorAreaProps {
  /** Tailwind classes on the area, after the look's. */
  class?: string;
  /** Tailwind classes toggled on the area. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the area's look. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}

/** Props of `ColorSlider`: `nsh/base`'s slider, with `class` / `style` over the look. */
export interface ColorSliderProps extends BaseColorSliderProps {
  /** Tailwind classes on the slider, after the look's. */
  class?: string;
  /** Tailwind classes toggled on the slider. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the slider's look. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}

/**
 * The color's fields joined in one field's well (`fieldLook`): a menu of the formats first, then the hex field or the
 * channels of the format's space, then the opacity, parted by the field's inner line. Each item of the menu shows the
 * color in its format.
 */
export function ColorFields(props: ColorFieldsProps) {
  const [, rest] = split(props, [
    "value",
    "name",
    "format",
    "onFormatChange",
    "alpha",
    "class",
    "classList",
    "style",
  ]);
  const fields = () => FORMAT_FIELDS[props.format];
  const label = () => {
    const format = colorFormats.find((f) => f.value === props.format);
    return format ? t(format.label) : props.format;
  };
  const hasKeys = signal(false);
  const well = colorFieldsLook({ hasKeys: () => hasKeys() });
  return (
    <View
      {...rest}
      {...well}
      onFocusIn={() => hasKeys.set(true)}
      onFocusOut={() => hasKeys.set(false)}
      class={joinClass(well.class, props.class)}
      classList={props.classList}
      style={[well.style, props.style ?? null]}
    >
      <Menu
        align="start"
        offset={4}
        margin={8}
        // fixed: as wide as the longest preview (an HSL with its opacity), which it grows past rather than cutting one short.
        {...menuPopup({ minWidth: 264 })}
        // The menu's root holds the trigger in a column: centered down the well's height, level with the fields' text.
        style={{ justifyContent: "center" }}
        trigger={
          <View
            accessibilityLabel={t("ui.colorPicker.format", {
              name: props.name,
              format: label(),
            })}
          >
            <FormatButton label={label()} />
          </View>
        }
      >
        {colorFormats.map((f) => {
          const note = menuItemNote();
          return (
            <MenuItem
              checked={props.format === f.value}
              role="menuitemradio"
              onSelect={() => props.onFormatChange(f.value, baseChange())}
              indicatorClass={menuIndicator}
              indicator={<MenuMark kind="dot" size={menuItemSize.icon} tint={colors.primary} />}
              {...menuItemLook()}
            >
              <Text style={{ ...menuItemLabel(), flexGrow: 0, width: 52 }}>{t(f.label)}</Text>
              {/* Whole, never ellipsized: the row (and the menu) takes its width. */}
              <Text
                class={note.class}
                style={{ ...note.style, flexShrink: 0, fontVariant: ["tabular-nums"] }}
              >
                {formatColor(props.value, f.value).replace(/^\w+\(|\)$/g, "")}
              </Text>
            </MenuItem>
          );
        })}
      </Menu>
      <Divider />
      <If
        when={fields()}
        else={
          <ColorField
            format="hex"
            accessibilityLabel={t("ui.colorPicker.hex", { name: props.name })}
            class={fieldTextClass()}
            style={joinedText()}
          />
        }
      >
        {(f) => (
          <Each of={f().channels} key={(c) => c.channel}>
            {(c, i) => (
              <>
                <If when={i() > 0}>
                  <Divider />
                </If>
                <ColorField
                  colorSpace={f().space}
                  channel={c().channel}
                  accessibilityLabel={t("ui.colorPicker.channel", {
                    name: props.name,
                    channel: channelName(c().channel),
                  })}
                  class={fieldTextClass()}
                  style={joinedText()}
                />
              </>
            )}
          </Each>
        )}
      </If>
      {props.alpha ? (
        <>
          <Divider />
          <ColorField
            channel="alpha"
            accessibilityLabel={t("ui.colorPicker.opacity", { name: props.name })}
            // Aligned against its suffix, as a number before its unit (a class: the field's style is a view's).
            class={joinClass(fieldTextClass(), "text-end")}
            style={{
              ...joinedText({ width: alphaFieldWidth() }),
              paddingEnd: 0,
            }}
          />
          {/* Percent, as a field's suffix: quiet text inside the well after the number. */}
          <Text class={percentLook().class} style={percentLook().style}>
            %
          </Text>
        </>
      ) : null}
    </View>
  );
}

/** A copy button (this library's ghost icon button): it copies `text()` and shows a check for a moment. */
export function ColorCopy(props: {
  name: string;
  text: () => string;
  /** Tailwind classes on the button, after the icon-button look. */
  class?: string;
  /** Tailwind classes toggled on the button. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the button. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}) {
  const [, rest] = split(props, ["name", "text", "class", "classList", "style"]);
  const { copied, mark } = useCopied();
  const label = () => (copied() ? t("ui.copied") : t("ui.colorPicker.copy", { name: props.name }));
  return (
    <IconButton
      {...rest}
      class={props.class}
      classList={props.classList}
      style={props.style}
      accessibilityLabel={label()}
      onPress={() => {
        void Clipboard.writeText(props.text());
        mark();
      }}
    >
      {terminal ? (
        // structural: a terminal draws its mark as text, no icons.
        <Text class={inkClass(colors.mutedForeground)}>
          {copied() ? t("ui.copied") : t("ui.copy")}
        </Text>
      ) : (
        <Icon
          icon={copied() ? Check : Copy}
          size={16}
          tint={copied() ? colors.primary : colors.mutedForeground}
        />
      )}
    </IconButton>
  );
}

/** The system's eyedropper as NSH Gallery's ghost icon button; hidden where the platform has none. */
export function ColorDropper(props: {
  name: string;
  /** Tailwind classes on the button, after `disabled:hidden`. */
  class?: string;
  /** Tailwind classes toggled on the button. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the icon-button look. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}) {
  const [, rest] = split(props, ["name", "class", "classList", "style"]);
  const look = iconButtonLook();
  return (
    <ColorEyeDropper
      {...rest}
      accessibilityLabel={t("ui.colorPicker.dropper", { name: props.name })}
      {...look}
      class={joinClass(joinClass(look.class, "disabled:hidden"), props.class)}
      classList={props.classList}
      style={[look.style, props.style ?? null]}
    >
      {terminal ? (
        // structural: a terminal draws its mark as text, no icons.
        <Text class={inkClass(colors.mutedForeground)}>{t("ui.colorPicker.dropperShort")}</Text>
      ) : (
        <Icon icon={Pipette} size={16} tint={colors.mutedForeground} />
      )}
    </ColorEyeDropper>
  );
}

/**
 * Preset swatches in a row, spread to its width: 24-point chips with the control's radius less one and a hairline
 * edge, grown under the pointer; the picker's color shows a check in an ink that reads on it. A terminal's are two
 * Cells by a row.
 */
export function ColorSwatches(props: {
  colors: readonly string[];
  /** Tailwind classes on the row. */
  class?: string;
  /** Tailwind classes toggled on the row. */
  classList?: Record<string, boolean | null | undefined>;
  /** Style over the row. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}) {
  const [, rest] = split(props, ["colors", "class", "classList", "style"]);
  const checker = colorChecker();
  const row = colorSwatchesLook();
  const chip = colorSwatchLook();
  return (
    <View
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[row, props.style ?? null]}
    >
      <Each of={props.colors}>
        {(color) => (
          <ColorSwatch
            color={color()}
            class={chip.class}
            hoverStyle={chip.hoverStyle}
            style={chip.style}
            checkerboardColor={checker.checkerboardColor}
            checkerboardSize={checker.checkerboardSize}
          >
            {terminal ? null : (
              // structural: a terminal's chip carries no check (it draws no icons).
              <View class="group-selected:flex hidden">
                <Icon icon={Check} size={14} tint={inkOn(color())} />
              </View>
            )}
          </ColorSwatch>
        )}
      </Each>
    </View>
  );
}

/**
 * The saturation and brightness area, wearing this library's look: 160 points high with a pointer (192 on a touch
 * screen, eight rows of Cells in a terminal), its panel rounded to the control's corner, its thumb filled with the
 * color. Every `nsh/base` prop passes through; `class` / `style` go over the look.
 */
export function ColorArea(props: ColorAreaProps) {
  const [, rest] = split(props, [
    "class",
    "classList",
    "style",
    "panelStyle",
    "thumbClass",
    "thumbStyle",
    "fillThumb",
  ]);
  const look = colorAreaLook();
  return (
    <BaseColorArea
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[look.style, props.style ?? null]}
      panelStyle={[look.panelStyle, props.panelStyle ?? null]}
      thumbClass={joinClass(look.thumbClass, props.thumbClass)}
      thumbStyle={[look.thumbStyle, props.thumbStyle ?? null]}
      fillThumb={props.fillThumb ?? look.fillThumb}
    />
  );
}

/**
 * A slider of one channel (`channel`), wearing this library's look: a round track, half a thumb free at each end, the
 * thumb filled with the color; an alpha slider's track sits on the checkerboard. Every `nsh/base` prop passes
 * through (the look follows `channel`); `class` / `style` go over the look.
 */
export function ColorSlider(props: ColorSliderProps) {
  const [, rest] = split(props, [
    "class",
    "classList",
    "style",
    "trackClass",
    "trackStyle",
    "thumbClass",
    "thumbStyle",
    "fillThumb",
    "checkerboardColor",
    "checkerboardSize",
  ]);
  const look = colorSliderLook({ alpha: () => props.channel === "alpha" });
  return (
    <BaseColorSlider
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[look.style, props.style ?? null]}
      trackClass={joinClass(look.trackClass, props.trackClass)}
      trackStyle={[look.trackStyle, props.trackStyle ?? null]}
      thumbClass={joinClass(look.thumbClass, props.thumbClass)}
      thumbStyle={[look.thumbStyle, props.thumbStyle ?? null]}
      fillThumb={props.fillThumb ?? look.fillThumb}
      checkerboardColor={
        props.checkerboardColor === undefined ? look.checkerboardColor : props.checkerboardColor
      }
      checkerboardSize={props.checkerboardSize ?? look.checkerboardSize}
    />
  );
}

/**
 * The whole picker in place (inside a `ColorPicker`, or a popover in one): the area; the eyedropper, the hue slider
 * (and the opacity's, `alpha`) and the copy button on one row; the joined fields; the swatches. Its parts are named
 * after `name` for screen readers. It has to sit inside `nsh/base`'s `ColorPicker`: outside one, its parts log that
 * they are outside a `ColorPicker` and take no input (`nsh-base`'s `color_picker/mod.rs`), so this shell has no root
 * of its own to fall back on.
 */
export function ColorPanel(props: ColorPanelProps) {
  const [, rest] = split(props, [
    "value",
    "name",
    "format",
    "onFormatChange",
    "alpha",
    "swatches",
    "class",
    "classList",
    "style",
  ]);
  const look = colorPanelLook();
  return (
    <View
      {...rest}
      class={props.class}
      classList={props.classList}
      style={[look.style, props.style ?? null]}
    >
      <View>
        <ColorArea accessibilityLabel={t("ui.colorPicker.area", { name: props.name })} />
        <AreaEdge />
      </View>
      <View style={look.row}>
        <ColorDropper name={props.name} />
        <View style={look.sliders}>
          <ColorSlider
            colorSpace="hsb"
            channel="hue"
            accessibilityLabel={t("ui.colorPicker.hue", { name: props.name })}
          />
          {props.alpha ? (
            <ColorSlider
              channel="alpha"
              accessibilityLabel={t("ui.colorPicker.alpha", { name: props.name })}
            />
          ) : null}
        </View>
        <ColorCopy name={props.name} text={() => formatColor(props.value, props.format)} />
      </View>
      <ColorFields
        value={props.value}
        name={props.name}
        format={props.format}
        onFormatChange={props.onFormatChange}
        alpha={props.alpha}
      />
      {props.swatches ? <ColorSwatches colors={props.swatches} /> : null}
    </View>
  );
}

/**
 * A picker's trigger in a popover: a field, as a select's and a date picker's (`Picker`), led by the picker's
 * color as a chip (a `ColorSwatch` with no color, over the checkerboard), the value as text and the chevron.
 */
export function ColorTrigger(props: {
  open: boolean;
  value: string;
  /** It cannot be opened: takes the theme's disabled field where it states one, else 50%. */
  disabled?: boolean;
  /** Its test id (`Picker`'s). */
  testID?: string;
  /** Tailwind classes on the field (`Picker`). The look is style, so these stand alone. */
  class?: string;
  /** Tailwind classes toggled on the field. */
  classList?: Record<string, boolean | null | undefined>;
  style?: StyleProp<ViewStyle>;
  /** What screen readers are told of the field's state (a rejected field's `invalid`). */
  accessibilityState?: AccessibilityState;
}): JSX.Element {
  const [, rest] = split(props, [
    "open",
    "value",
    "disabled",
    "testID",
    "class",
    "classList",
    "style",
    "accessibilityState",
  ]);
  const checker = colorChecker();
  const chip = colorTriggerChipLook();
  return (
    <Picker
      {...rest}
      title={props.value}
      open={props.open}
      disabled={props.disabled}
      testID={props.testID}
      class={props.class}
      classList={props.classList}
      style={props.style}
      accessibilityState={props.accessibilityState}
      lead={
        <ColorSwatch
          class={chip.class}
          style={chip.style}
          checkerboardColor={checker.checkerboardColor}
          checkerboardSize={checker.checkerboardSize}
        />
      }
    />
  );
}

/**
 * A picker opened from a field's trigger: `ColorTrigger` shows the color and its value in the fields' format, the
 * popover (NSH Gallery's popover surface, popping in under the trigger) the whole `ColorPanel`.
 */
export function ColorPopover(props: ColorPopoverProps): JSX.Element {
  const [, rest] = split(props, [
    "name",
    "value",
    "defaultValue",
    "format",
    "defaultFormat",
    "alpha",
    "disabled",
    "class",
    "classList",
    "style",
    "testID",
    "accessibilityState",
    "onValueChange",
    "onFormatChange",
    "onValueCommit",
  ]);
  const open = signal(false);
  const ownValue = signal(props.defaultValue ?? DEFAULT_COLOR);
  const ownFormat = signal<ColorFormat>(props.defaultFormat ?? "hex");
  const value = () => props.value ?? ownValue();
  const format = () => props.format ?? ownFormat();
  // A wrapping field disables the trigger and every part of the panel.
  const field = joinFieldState({ disabled: () => !!props.disabled });
  const triggerRef = signal<ViewRef | undefined>(undefined);
  // The field's label names the trigger; the app's `name` names it when no label does.
  const control = useFieldControl(
    {},
    {
      focus: () => {
        if (!field.disabled()) triggerRef()?.focus();
      },
    },
    () => undefined,
  );
  return (
    <ColorPicker
      {...rest}
      value={value()}
      format={format()}
      disabled={field.disabled()}
      onChange={({ value: next, formatted }) => {
        if (props.value == null) ownValue.set(next);
        props.onValueChange?.({ value: next, formatted }, baseChange());
      }}
      onChangeEnd={({ value: next, formatted }) => {
        if (props.value == null) ownValue.set(next);
        props.onValueCommit?.({ value: next, formatted }, baseChange());
      }}
    >
      <Popover
        placement="bottom"
        align="start"
        offset={4}
        margin={8}
        onOpenChange={({ open: next }) => open.set(next)}
        trigger={
          <View
            ref={(view) => triggerRef.set(view)}
            disabled={field.disabled()}
            accessibilityLabel={t("ui.colorPicker.trigger", {
              label: control.label() ?? props.name,
              color: formatColor(value(), format()),
            })}
            accessibilityState={controlAccessibilityState(field, props)}
          >
            <ColorTrigger
              open={open()}
              value={formatColor(value(), format())}
              disabled={field.disabled()}
              testID={props.testID}
              class={props.class}
              classList={props.classList}
              style={props.style}
            />
          </View>
        }
      >
        <PopIn side="bottom" style={popoverSurface({ width: props.alpha ? 320 : 288 })}>
          <ColorPanel
            name={props.name}
            value={value()}
            format={format()}
            onFormatChange={(next, details) => {
              if (props.format == null) ownFormat.set(next);
              props.onFormatChange?.(next, details);
            }}
            alpha={props.alpha}
          />
        </PopIn>
      </Popover>
    </ColorPicker>
  );
}

// Shared color picker values

/**
 * A color the picker reported (`value`: `#rrggbbaa`) written as `format` writes it, as the picker writes it: for the
 * copy button, the format menu's previews and a trigger's text, which show any format, not only the picker's own.
 */
export function formatColor(value: string, format: ColorFormat): string {
  const hex = value.replace(/^#/, "").toLowerCase();
  const [r, g, b, a] = channels(value);
  const rgb = [r, g, b];
  const opaque = a >= 1;
  const tail = opaque ? "" : ` / ${numberText(a, 2)}`;
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  const delta = max - min;
  switch (format) {
    case "hex":
      return `#${hex.slice(0, opaque ? 6 : 8)}`;
    case "rgb":
      return `rgb(${rgb.map((c) => Math.round(c * 255)).join(" ")}${tail})`;
    case "hsl": {
      const l = (max + min) / 2;
      const s = delta <= 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
      return `hsl(${numberText(hue(rgb, max, delta), 1)} ${numberText(s * 100, 1)}% ${numberText(l * 100, 1)}%${tail})`;
    }
    case "hsb": {
      const s = max <= 0 ? 0 : delta / max;
      return `hsb(${numberText(hue(rgb, max, delta), 1)} ${numberText(s * 100, 1)}% ${numberText(max * 100, 1)}%${tail})`;
    }
    case "oklch": {
      const [linR, linG, linB] = rgb.map(toLinear);
      const l = Math.cbrt(0.4122214708 * linR + 0.5363325363 * linG + 0.0514459929 * linB);
      const m = Math.cbrt(0.2119034982 * linR + 0.6806995451 * linG + 0.1073969566 * linB);
      const s = Math.cbrt(0.0883024619 * linR + 0.2817188376 * linG + 0.6299787005 * linB);
      const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
      const oa = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
      const ob = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
      const chroma = Math.hypot(oa, ob);
      const h = chroma < 1e-4 ? 0 : ((Math.atan2(ob, oa) * 180) / Math.PI + 360) % 360;
      return `oklch(${numberText(lightness * 100, 1)}% ${numberText(chroma, 3)} ${numberText(h, 1)}${tail})`;
    }
  }
}

/** Ink that reads on `value` (a color the user picks, not the theme's): black on a light one, white on a dark one. */
export function inkOn(value: string): string {
  const [r, g, b] = channels(value).slice(0, 3).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > BLACK_INK_FROM ? "black" : "white"; // color: ink that reads on the user's colour
}

/**
 * A `ColorArea`'s look: 160 high with a pointer, its panel rounded to the control's corner, the thumb filled with
 * the color. A terminal's is eight rows of Cells.
 */
function colorAreaLook(): {
  style: ViewStyle;
  panelStyle?: StyleProp<ViewStyle>;
  thumbClass?: string;
  thumbStyle?: ViewStyle;
  fillThumb?: boolean;
} {
  if (terminal) return { style: { height: 8 * TERMINAL_ROW } };
  return {
    // density: the area's 160 points with a pointer and 192 on a touch screen; no `metrics` step is
    // either, and a terminal's is its eight rows.
    style: { height: pointer ? 160 : 192 },
    get panelStyle(): ViewStyle {
      return { ...rounded(shape.control) };
    },
    thumbClass,
    thumbStyle,
    fillThumb: true,
  };
}

/**
 * A `ColorSlider`'s look: a round track (`alpha`: over the checkerboard), half a thumb free at each end so the thumb
 * stays inside, the thumb filled with the color. A terminal's slider is one row of its colors.
 */
function colorSliderLook(o?: { alpha?: Live<boolean> }): {
  style?: ViewStyle;
  trackClass?: string;
  trackStyle?: ViewStyle;
  thumbClass?: string;
  thumbStyle?: ViewStyle;
  fillThumb?: boolean;
  checkerboardColor?: string;
  checkerboardSize?: number;
} {
  if (terminal) return {};
  const alpha = () => !!read(o?.alpha);
  const checker = colorChecker();
  return {
    style: { height: THUMB, justifyContent: "center", paddingHorizontal: THUMB / 2 },
    get trackClass(): string {
      return `rounded-full ${EDGE}${alpha() ? " bg-background" : ""}`;
    },
    trackStyle: { height: TRACK },
    thumbClass,
    thumbStyle,
    fillThumb: true,
    get checkerboardColor(): string | undefined {
      return alpha() ? checker.checkerboardColor : undefined;
    },
    get checkerboardSize(): number | undefined {
      return alpha() ? checker.checkerboardSize : undefined;
    },
  };
}

/**
 * The well the color's fields join: the field's own well, or one row with no frame in the terminal (a framed
 * well is three rows for one line of numbers).
 */
function colorFieldsLook(o: { hasKeys: Live<boolean> }): { class: string; style: InputStyle } {
  if (terminal) return { class: "", style: { flexDirection: "row", height: TERMINAL_ROW } };
  const well = fieldLook({
    hasKeys: o.hasKeys,
    style: { height: fieldSize.height, alignItems: "stretch", overflow: "hidden" },
  });
  return {
    get class(): string {
      return well.class;
    },
    get style(): InputStyle {
      return well.style;
    },
  };
}

/**
 * The panel's shape: its rows a Cell apart in the terminal (10 points otherwise), the controls in one row, the
 * hue and opacity sliders stacked (level in the terminal, 8 points apart otherwise).
 */
function colorPanelLook(): { style: ViewStyle; row: ViewStyle; sliders: ViewStyle } {
  if (terminal) {
    return {
      style: { gap: TERMINAL_ROW },
      row: { flexDirection: "row", alignItems: "center", gap: TERMINAL_COLUMN },
      sliders: { flex: 1, minWidth: 0, gap: 0 },
    };
  }
  return {
    style: { gap: 10 },
    get row(): ViewStyle {
      return { flexDirection: "row", alignItems: "center", gap: 8 };
    },
    get sliders(): ViewStyle {
      return { flex: 1, minWidth: 0, gap: 8 };
    },
  };
}

/**
 * The row the presets wrap in: spread to the picker's width, or from its start a Cell apart in the terminal.
 */
function colorSwatchesLook(): ViewStyle {
  if (terminal) {
    return {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-start",
      columnGap: TERMINAL_COLUMN,
      rowGap: 6,
    };
  }
  return {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: 4,
    rowGap: 6,
  };
}

/**
 * A preset's chip: 24 points with the control's corner less one, grown under the pointer; two Cells by a row in
 * the terminal.
 */
function colorSwatchLook(): { class?: string; hoverStyle?: ViewStyle; style: ViewStyle } {
  if (terminal) return { style: { width: 2 * TERMINAL_COLUMN, height: TERMINAL_ROW } };
  return {
    class: `group items-center justify-center ${EDGE} bg-background`,
    get hoverStyle(): ViewStyle {
      return { transform: [{ scale: feedback.hoverGrow }] };
    },
    get style(): ViewStyle {
      return {
        width: 24,
        height: 24,
        ...rounded(shape.control, 1),
        transitionProperty: reduceMotion() ? "none" : "transform",
        ...cssMotion(motion.state),
      };
    },
  };
}

/** The trigger's chip: the color in a 16-point square with a hairline; two Cells by a row in the terminal. */
function colorTriggerChipLook(): { class?: string; style: ViewStyle } {
  if (terminal) return { style: { width: 2 * TERMINAL_COLUMN, height: TERMINAL_ROW } };
  // fixed: a swatch's corner is a quarter of its 16-point side, not a theme radius layer.
  return { class: `${EDGE} bg-background`, style: { width: 16, height: 16, borderRadius: 4 } };
}

/** The `%` after the opacity's field: quiet text inside the well, a Cell from the number in the terminal. */
function percentLook(): { class: string; style: TextStyle } {
  const ink = inkClass(colors.mutedForeground);
  if (terminal) {
    return {
      class: ink,
      style: {
        alignSelf: "center",
        paddingStart: 0,
        paddingEnd: 0,
        fontSize: fieldSize.font,
      },
    };
  }
  return {
    class: ink,
    style: {
      alignSelf: "center",
      paddingStart: 2,
      paddingEnd: 8,
      fontSize: fieldSize.font,
    },
  };
}

/** The opacity field's width: 40 points, three Cells for its three digits in the terminal. */
function alphaFieldWidth(): number {
  if (terminal) return 3 * TERMINAL_COLUMN;
  return 40;
}

/** A rule between two of the joined fields: the field's inner line, a Cell of room in a terminal. */
function dividerLook(): { class: string; style: ViewStyle } {
  if (terminal) return { class: "", style: { width: TERMINAL_COLUMN } };
  return {
    class: lookClasses({ backgroundColor: colors.line }).class,
    style: { width: stroke.hairline },
  };
}

/** A joined field's text room: none in the terminal (a Cell already parts the numbers), 8 and 4 points otherwise. */
function joinedPad(): { paddingStart: number; paddingEnd: number } {
  if (terminal) return { paddingStart: 0, paddingEnd: 0 };
  return { paddingStart: 8, paddingEnd: 4 };
}

/**
 * The format menu's button inside the fields' well: a quiet button, its name in a row of the terminal, under the
 * pointer otherwise.
 */
function formatButtonLook(): {
  class?: string;
  hoverStyle: ViewStyle | undefined;
  style: ViewStyle;
} {
  if (terminal) {
    return {
      hoverStyle: undefined,
      style: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "center",
        gap: 2,
        height: TERMINAL_ROW,
        marginStart: 0,
        marginEnd: TERMINAL_COLUMN,
        paddingHorizontal: 0,
        ...rounded(shape.control, 3),
      },
    };
  }
  return {
    get class(): string {
      return lookClasses(feedback.hoverStyle(), "hover").class;
    },
    get hoverStyle(): ViewStyle | undefined {
      return lookClasses(feedback.hoverStyle()).rest;
    },
    get style(): ViewStyle {
      return {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "center",
        gap: 2,
        height: fieldSize.height - 10,
        marginStart: 4,
        marginEnd: 4,
        paddingHorizontal: 6,
        ...rounded(shape.control, 3),
      };
    },
  };
}

// Private helpers & looks

/** `v` to `decimals` places, trailing zeros dropped (as the picker writes its numbers). */
function numberText(v: number, decimals: number): string {
  const text = v.toFixed(decimals);
  const trimmed = text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
  return trimmed === "-0" ? "0" : trimmed;
}

/** The hue of an sRGB color, in degrees: `max` its largest channel, `delta` its largest less its smallest. */
function hue([r, g, b]: number[], max: number, delta: number): number {
  if (delta <= 0) return 0;
  const h =
    max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return (h * 60 + 360) % 360;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** A `#rrggbbaa` color's channels, 0 to 1: red, green, blue, and the alpha (1 when it is left out). */
function channels(value: string): [number, number, number, number] {
  const hex = value.replace(/^#/, "");
  const at = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  return [at(0), at(2), at(4), hex.length >= 8 ? at(6) : 1];
}

/** The relative luminance at which black ink starts to read better than white on a color (sRGB's weights). */
const BLACK_INK_FROM = 0.36;

/** The color a picker starts at, `nsh/base`'s own default (opaque black). */
const DEFAULT_COLOR = "#000000ff"; // color: nsh/base's default color, not a theme role

/** The thumbs' side and the sliders' tracks' height: 16 and 12 with a pointer, 22 and 14 on a touch screen. */
// density: the picker's thumbs and tracks, 16 / 22 and 12 / 14; no theme's `slider.thumb.size` or
// `slider.height` is either pair on the picker's own sliders (they read one value, not a band).
const THUMB = pointer ? 16 : 22;

const TRACK = pointer ? 12 : 14;

/**
 * A thumb: the color in a white ring (2 points, the ring's own weight over any colour) with a
 * hairline outline and a small shadow, so it shows on any color under it (a color the user picks,
 * not the theme's, so the ring is white in either appearance).
 */
// fixed: a thumb's white ring is 2 points on every theme; it sits on a user colour, not on a face.
const thumbClass = `rounded-full border-2 border-white ring-1 ring-black/15 shadow-sm`; // color: edge and ring that read on any user colour

const thumbStyle = { width: THUMB, height: THUMB };

/** A hairline inside the edge of a field of colors, so the area's white corner and a track's light end show on the card. */
const EDGE = `${strokeWidthClass("all", stroke.hairline)} border-foreground/10`;

/**
 * The area's hairline: a frame laid over the colors. A border of the panel itself would show the hue under it (the
 * panel's own fill is the hue, its gradients lie inside the border), a saturated line round a white or black corner.
 */
function AreaEdge() {
  return terminal ? null : (
    // structural: a terminal draws no hairline frame.
    <View
      class={`border-foreground/10 absolute inset-0 ${strokeWidthClass("all", stroke.hairline)}`}
      style={{ pointerEvents: "none", ...rounded(shape.control) }}
    />
  );
}

/**
 * The checkerboard under translucent colors, in the theme's tokens: the muted fill's squares over the page color
 * (spread it on an alpha `ColorSlider` or a `ColorSwatch`).
 */
function colorChecker() {
  return {
    get checkerboardColor(): string {
      return token("muted");
    },
    checkerboardSize: 4,
  };
}

/** The formats the fields' menu offers, each with the key that names it. */
const colorFormats: readonly { value: ColorFormat; label: TranslationKey }[] = [
  { value: "hex", label: "ui.colorPicker.formatHex" },
  { value: "rgb", label: "ui.colorPicker.formatRgb" },
  { value: "hsl", label: "ui.colorPicker.formatHsl" },
  { value: "hsb", label: "ui.colorPicker.formatHsb" },
  { value: "oklch", label: "ui.colorPicker.formatOklch" },
];

/** The channels a format's fields show: every space of the menu names these, and the opacity has a field of its own. */
type FieldChannel = Exclude<ColorChannel, "alpha">;

/** Each field channel's name, as a key: `ui.colorPicker.channelRed` is `Red` in English. */
const CHANNEL_NAMES = {
  red: "ui.colorPicker.channelRed",
  green: "ui.colorPicker.channelGreen",
  blue: "ui.colorPicker.channelBlue",
  hue: "ui.colorPicker.channelHue",
  saturation: "ui.colorPicker.channelSaturation",
  lightness: "ui.colorPicker.channelLightness",
  brightness: "ui.colorPicker.channelBrightness",
  chroma: "ui.colorPicker.channelChroma",
} as const satisfies Record<FieldChannel, TranslationKey>;

/** The fields of a format: the whole color for hex, else the channels of its space. */
const FORMAT_FIELDS: Record<
  ColorFormat,
  { space: ColorSpace; channels: { channel: FieldChannel }[] } | null
> = {
  hex: null,
  rgb: {
    space: "rgb",
    // color: the fields' channels by name, not a colour
    channels: [{ channel: "red" }, { channel: "green" }, { channel: "blue" }],
  },
  hsl: {
    space: "hsl",
    channels: [{ channel: "hue" }, { channel: "saturation" }, { channel: "lightness" }],
  },
  hsb: {
    space: "hsb",
    channels: [{ channel: "hue" }, { channel: "saturation" }, { channel: "brightness" }],
  },
  oklch: {
    space: "oklch",
    channels: [{ channel: "lightness" }, { channel: "chroma" }, { channel: "hue" }],
  },
};

/**
 * A channel's name as the languages say it: the field's label fills it in, after the name it
 * belongs to (`ui.colorPicker.channel`).
 */
function channelName(channel: FieldChannel): string {
  return t(CHANNEL_NAMES[channel]);
}

/** A rule between two of the joined fields: the field's inner line, a Cell of room in a terminal. */
function Divider() {
  return <View class={dividerLook().class} style={dividerLook().style} />;
}

/** A joined field's text: the field's size, no well of its own (the group is the well), tabular figures. Its ink is `fieldTextClass`. */
function joinedText(o?: { width?: number }): InputStyle {
  const { height: _height, flex: _flex, ...text } = fieldText();
  return {
    ...text,
    ...(o?.width ? { width: o.width } : { flex: 1 }),
    minWidth: 0,
    alignSelf: "stretch",
    ...joinedPad(),
    fontVariant: ["tabular-nums"],
  } as InputStyle;
}

/** A joined field's ink as a class, on the input's own text, so an app's `class` restyles it. */
function formatLabel(label: string): string {
  if (terminal) return `${label} ▾`;
  return label;
}

/** The format menu's button inside the fields' well: a quiet button, its name and a chevron. */
function FormatButton(props: { label: string }) {
  const look = formatButtonLook();
  return (
    <View class={look.class} hoverStyle={look.hoverStyle} style={look.style}>
      <Text
        class={fieldTextClass()}
        style={{
          fontSize: font.size("detail"),
          fontWeight: font.weight("label"),
        }}
      >
        {formatLabel(props.label)}
      </Text>
      {terminal ? null : (
        // structural: the terminal's chevron is the glyph in the label, since it draws no icons.
        <Icon icon={ChevronDown} size={12} tint={colors.mutedForeground} />
      )}
    </View>
  );
}
