// A combobox: `Combobox` and its parts. The field, chip and chips looks are private.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import type { InputStyle, JSX, StyleProp, TextStyle, ViewProps, ViewStyle } from "nsh";
import {
  cleanup,
  context,
  createMotion,
  effect,
  platform,
  reduceMotion,
  signal,
  type Signal,
  split,
  Text,
  View,
} from "nsh";
import {
  Button as BaseButton,
  Combobox as BaseCombobox,
  type ComboboxProps as BaseComboboxProps,
  type OpenChangeReason,
  type SelectEntry,
  type SelectGroup,
  type SelectItem as SelectItemData,
} from "nsh/base";
import { t } from "nsh/i18n";

import {
  colors,
  control,
  feedback,
  font,
  motion,
  rounded,
  terminal,
  shape,
  stroke,
} from "../theme";
import { Button, type ButtonProps } from "./button";
import { disabledFade, disabledStyle } from "./lib/feedback";
import {
  wellEdgeClasses,
  fieldCorners,
  fieldEdgeThickness,
  fieldEdgeWidths,
  fieldDrawn,
  fieldFocusEdge,
  fieldFocusFace,
  fieldFocusTone,
  fieldHasUniformEdge,
  fieldRestEdge,
  fieldRing,
} from "./lib/field-edge";
import {
  buttonTriggerEdge,
  buttonTriggerFace,
  fieldSize,
  insetShade,
  triggerIsButton,
} from "./lib/field-look";
import { joinFieldState, type JoinedFieldState, useFieldControl } from "./lib/field-state";
import { Icon, X } from "./lib/icons";
import {
  Chevron,
  clearButtonLook,
  listboxProps,
  ListboxEmpty,
  ListboxHeader,
  OptionRow,
  triggerPadding,
} from "./lib/listbox";
import { inkClass, joinClass, lookClasses, strokeWidthClass, type LookState } from "./lib/look";
import { cssMotion } from "./lib/motion";
import { itemSpacing, type PopupPositioning } from "./lib/popup";
import { BAR_TEXT_CAP, capsuleHeight, narrowWindow } from "./lib/sizes";
import {
  baseChange,
  createItemRegistry,
  createOpenState,
  createSlot,
  type ChangeDetails,
  type ItemRegistry,
  type OpenState,
  type Slot,
} from "./lib/state";
import { typeClass } from "./lib/typography";
import { type Live, pointer, read } from "./lib/utils";

/** Why a combobox's list closed (`onOpenChange`'s `details.reason`): `nsh/base`'s `OpenChangeReason`, under this part's name. */
export type ComboboxOpenChangeReason = OpenChangeReason;

/** An option of the list (`items`): `nsh/base`'s `SelectItem`, under this part's name. */
export type ComboboxSelectItem = SelectItemData;

/** What every combobox root takes, apart from the value `multiple` decides. */
type ComboboxSharedProps = {
  /** The id a `Label htmlFor` or a `FieldLabel` presses to open this combobox. */
  id?: string;
  /** Controlled; leave it out and the root keeps the state (`defaultOpen`). */
  open?: boolean | null;
  defaultOpen?: boolean;
  /** It does not open, and the trigger takes the disabled look. */
  disabled?: boolean;
  /** A clear button while an item is chosen. */
  cleanable?: boolean;
  /** The input's prompt while nothing is chosen. */
  placeholder?: string;
  children?: JSX.Element;
  onOpenChange?: (open: boolean, details: ChangeDetails<ComboboxOpenChangeReason>) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onCancel?: () => void;
};

/**
 * One value, shadcn's combobox without `multiple`: `value` is the chosen item or `null`.
 * An empty string is not a value.
 */
export type ComboboxSingleProps = ComboboxSharedProps & {
  /** Leave it out (or `false`): one value, and a choice replaces it and closes the list. */
  multiple?: false;
  /** The chosen item (controlled); leave it out and the root keeps it (`defaultValue`). */
  value?: string | null;
  defaultValue?: string | null;
  /** The user chose an item, or cleared it: the value, or `null`; `details` says how
   * (`reason: "none"`: `nsh/base` carries no reason for a choice). */
  onValueChange?: (value: string | null, details: ChangeDetails) => void;
};

/**
 * Several values, shadcn's combobox with `multiple`: `value` is the chosen items.
 * A choice toggles an item and the list stays open.
 */
export type ComboboxMultipleProps = ComboboxSharedProps & {
  multiple: true;
  /** The chosen items (controlled); leave it out and the root keeps them (`defaultValue`). */
  value?: string[] | null;
  defaultValue?: string[];
  /** The user chose or toggled items: their values; `details` says how (`reason: "none"`:
   * `nsh/base` carries no reason for a choice). */
  onValueChange?: (value: string[], details: ChangeDetails) => void;
};

/** The root: it owns the open flag, the chosen values and the items its parts register. */
export type ComboboxProps = ComboboxSingleProps | ComboboxMultipleProps;

/**
 * The field. Every prop of `nsh/base`'s Combobox passes through but the ones the root owns;
 * its look's `class` / `style` / `inputClass` / `inputStyle` go under the app's, and
 * `listboxProps` and `OptionRow` fill the popup's defaults; `side`, `align`, `sideOffset` and
 * `collisionPadding` place the popup. Its items are the `ComboboxItem` children unless `items`
 * is given.
 */
export type ComboboxContentProps = Omit<
  BaseComboboxProps,
  | "items"
  | "multiple"
  | "value"
  | "defaultValue"
  | "open"
  | "defaultOpen"
  | "placeholder"
  | "cleanable"
  | "disabled"
  | "triggerButton"
  | "onChange"
  | "onOpenChange"
  | "onOpen"
  | "onClose"
  | "onCancel"
  | "children"
  | "placement"
  | "offset"
  | "margin"
> &
  PopupPositioning & {
    /** The rows, when they are not `ComboboxItem` children (a list the app already holds). */
    items?: ComboboxSelectItem[];
    /** Least popup width with a pointer (forwarded to `listboxProps`). */
    minWidth?: number;
    children?: JSX.Element;
  };

/**
 * The disclosure at the field's end: the chevron in a square. A string child is a `Button`'s
 * label; anything else is drawn as given (the default is a `ComboToggle`). An element child
 * keeps its own look and press, so the button props (`variant`, `size`, `icon`, `pending`,
 * `disabled`, `expanded`) do not reach it; `class`, `classList`, `style`, `testID` and the
 * accessibility props land on whichever node the child is.
 */
export type ComboboxTriggerProps = Omit<ButtonProps, "children"> & {
  children?: string | JSX.Element;
};

/** The chosen values as chips, before the input (`prefix`). */
export type ComboboxChipsProps = {
  /** One chip per chosen value; a function draws each (the default is a `ComboboxChip`). */
  children?: (value: string) => JSX.Element;
};

/** One chosen value as a chip: its title, a mark at the start, a remove button at the end. */
export type ComboboxChipProps = Omit<ViewProps, "children"> & {
  /** The value it holds: its remove button takes it from the root's value, its text is the item's title. */
  value: string;
  /** The chip's text (default: the item's title, else the value). */
  children?: string;
  /** A mark at its start (an avatar, a dot). */
  lead?: JSX.Element;
  /** The remove button (default `true`).
   * @default true
   */
  showRemove?: boolean;
};

/** One choice: the string child is the row's title. */
export type ComboboxItemProps = {
  value: string;
  disabled?: boolean;
  /** Its section, when it is not inside a `ComboboxGroup`. */
  group?: string;
  children?: string;
};

/** What the list shows while no item does; the string is the message. */
export type ComboboxEmptyProps = {
  children?: string;
};

/** A section of options under `ComboboxLabel`'s name (the list's header). */
export type ComboboxGroupProps = Omit<ViewProps, "children"> & {
  children?: JSX.Element;
};

/** A section's name. It draws nothing itself: the list's header shows it. */
export type ComboboxLabelProps = {
  children?: string;
};

/** A toggle's square: as tall as a step (`controlSize.check`) sits, 24 points with a pointer and a touch screen. */
const toggleSide = 24;

/** A combobox's toggle (`triggerButton`): the chevron in a square that lights under the pointer. */
export function ComboToggle(props: {
  open: boolean;
  id?: string;
  label?: string;
  /** Tailwind classes on the square, after its look's (its corner). */
  class?: string;
  /** Tailwind classes toggled on the square. */
  classList?: Record<string, boolean | null | undefined>;
  /** Over the square's look. `style` wins over `class`. */
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      testID={props.id}
      accessibilityLabel={props.label}
      class={joinClass(
        joinClass(toggleLook().class, splitLook(feedback.hoverStyle(), "hover").class),
        props.class,
      )}
      classList={props.classList}
      style={[
        {
          width: toggleSide,
          height: toggleSide,
          alignItems: "center",
          justifyContent: "center",
        },
        // A step inside a control's corners (`radius-md`), in the look's class.
        toggleLook().rest,
        props.style ?? null,
      ]}
      hoverStyle={splitLook(feedback.hoverStyle()).rest}
    >
      <Chevron open={props.open} />
    </View>
  );
}

/** The root of a combobox's parts. */
export function Combobox(props: ComboboxProps) {
  const state = createOpenState<OpenChangeReason>({
    get open() {
      return props.open;
    },
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
  });
  const items = createItemRegistry<SelectItemData>([]);
  const trigger = createSlot<JSX.Element>();
  const chips = createSlot<() => JSX.Element>();
  const empty = createSlot<() => JSX.Element>();
  const picked = signal(false);
  const chosen = signal<string[]>([]);
  // `nsh/base` always stores a list. Without `multiple` the root's value is one string or null,
  // and the list holds that one item.
  const value = (): string[] => {
    if (props.multiple === true) {
      if (props.value !== undefined) return props.value ?? [];
      if (picked()) return chosen();
      return props.defaultValue ?? [];
    }
    if (props.value !== undefined) return listed(props.value);
    if (picked()) return chosen();
    return listed(props.defaultValue);
  };
  const change = (event: { value: string[] }) => {
    if (props.multiple === true) {
      if (props.value === undefined) {
        picked.set(true);
        chosen.set(event.value);
      }
      props.onValueChange?.(event.value, baseChange());
      return;
    }
    const next = event.value.find((item) => item !== "") ?? null;
    if (props.value === undefined) {
      picked.set(true);
      chosen.set(next == null ? [] : [next]);
    }
    props.onValueChange?.(next, baseChange());
  };
  const filled = () => value().length > 0;
  const field = joinFieldState({ disabled: () => !!props.disabled });
  const ctx: ComboboxContextValue = {
    ...state,
    items,
    trigger,
    chips,
    empty,
    value,
    change,
    prompt: () => promptOf(ctx),
    filled,
    field,
    root: props,
  };
  return <ComboboxContext.Provider value={ctx}>{props.children}</ComboboxContext.Provider>;
}

/**
 * The disclosure at the field's end: a `ComboToggle` unless the app gives another (a string is drawn
 * as a `Button`). It registers with the root and draws nothing itself.
 */
export function ComboboxTrigger(props: ComboboxTriggerProps) {
  const ctx = useCombobox();
  // The trigger is an element, as an app hands one to `nsh/base` (`trigger={<View …>}`, the shape
  // upstream's demos use): built once, here, and placed by the field without building it again
  // on every layout. The kind is read once, here — it picks the host, and never changes; a
  // string child is read where it is drawn (the `Button`'s own read, through the spread's getter,
  // so a child that reads a signal stays live), and an element is handed as it is.
  const kids = props.children;
  ctx.trigger.set(
    typeof kids === "string" ? (
      <Button
        {...props}
        variant={props.variant ?? "secondary"}
        disabled={props.disabled ?? ctx.field.disabled()}
      />
    ) : (
      (kids ?? (
        <ComboToggle
          open={ctx.open()}
          id={props.testID}
          label={props.accessibilityLabel ?? undefined}
          class={props.class}
          classList={props.classList}
          style={props.style}
        />
      ))
    ),
  );
  return null;
}

/**
 * The chosen values as chips. It registers with the root and draws nothing itself, as
 * `ComboboxTrigger` does: `ComboboxContent` hands it to the field's `prefix`, where NSH puts the
 * chips of a multiple combobox (the input keeps the query). Without children every value gets a
 * `ComboboxChip`; a function draws each value's chip instead.
 */
export function ComboboxChips(props: ComboboxChipsProps) {
  const ctx = useCombobox();
  // The render prop itself, read once: the chips draw it per value when the field lays them out.
  const render = props.children;
  ctx.chips.set(() => {
    // A loop rather than `.map`, which the linter reads as a keyed list: NSH rebuilds these by
    // position, so no chip needs a key.
    const chips: JSX.Element[] = [];
    for (const value of ctx.value()) {
      chips.push(render ? render(value) : <ComboboxChip value={value} />);
    }
    return <View style={chipsLook()}>{chips}</View>;
  });
  return null;
}

/**
 * One chosen value as a chip, on `chipLook`: its title (or the app's string), an optional `lead`,
 * and a remove button whose label is `Remove <title>` — a press hands the root its value without
 * this one. It pops in when it appears (still, with reduced motion). While the root is disabled
 * the chip dims and the button takes no press.
 */
export function ComboboxChip(props: ComboboxChipProps) {
  const ctx = useCombobox();
  const [, rest] = split(props, [
    "value",
    "children",
    "lead",
    "showRemove",
    "class",
    "classList",
    "style",
  ]);
  const label = props.children;
  const title = () => label ?? titleOf(ctx, props.value);
  const showRemove = () => props.showRemove ?? true;
  const look = chipLook({
    disabled: () => ctx.field.disabled(),
    hasLead: () => props.lead != null,
    removable: showRemove,
  });
  const pop = chipPop();
  cleanup(() => pop?.stop());
  const remove = () => ctx.change({ value: ctx.value().filter((value) => value !== props.value) });
  return (
    <View
      {...rest}
      class={joinClass(look.class, props.class)}
      classList={props.classList}
      style={[look.style, pop?.style ?? null, props.style ?? null]}
    >
      {props.lead ?? null}
      <Text style={look.textStyle} maxFontSizeMultiplier={BAR_TEXT_CAP}>
        {title()}
      </Text>
      <If when={showRemove()}>
        <BaseButton
          accessibilityLabel={`Remove ${title()}`}
          disabled={ctx.field.disabled()}
          class={look.removeClass}
          style={look.removeStyle}
          focusVisibleStyle={look.focusVisibleStyle}
          onPress={remove}
        >
          {terminal ? (
            // structural: a terminal draws its mark as text, since it draws no icons.
            terminalChipRemove(look.removeGlyph.tint)
          ) : (
            <Icon icon={X} size={look.removeGlyph.size} tint={look.removeGlyph.tint} />
          )}
        </BaseButton>
      </If>
    </View>
  );
}

/**
 * The field and its list: `nsh/base`'s Combobox with `comboboxLook`, `listboxProps` and
 * `OptionRow` by default. Its children are the `ComboboxGroup`s, `ComboboxItem`s and the
 * `ComboboxEmpty`.
 */
export function ComboboxContent(props: ComboboxContentProps) {
  const ctx = useCombobox();
  // A touch list opens with the chosen row highlighted by the base, as if a pointer were on it.
  // The first opening stays quiet; typing moves the highlight and turns its look on.
  const moved = signal(false);
  // Whether the keys are in the field, for its hover (`comboboxLook`).
  const hasKeys = signal(false);
  // The field's one control: its label's text is the input's name, and a press on the label opens
  // the list, whose query input takes the keys then. `nsh/base` gives no focusable ref to reach
  // the input from here.
  const control = useFieldControl(
    props,
    {
      press: () => {
        if (!ctx.field.disabled()) ctx.setOpen(true);
      },
    },
    () => ctx.root.id,
  );
  const [, rest] = split(props, [
    "children",
    "items",
    "minWidth",
    "class",
    "style",
    "hoverStyle",
    "focusWithinStyle",
    "inputClass",
    "inputStyle",
    "popupStyle",
    "backdropStyle",
    "itemClass",
    "itemStyle",
    "side",
    "align",
    "sideOffset",
    "collisionPadding",
    "renderItem",
    "renderGroup",
    "empty",
    "clearButtonClass",
    "clearButtonStyle",
    "clearButton",
    "onQueryChange",
    "accessibilityLabel",
  ]);
  const look = comboboxLook(ctx.open, {
    hasKeys: () => hasKeys(),
    filled: ctx.filled,
    hasChips: () => Boolean(ctx.chips.get()) && ctx.value().length > 0,
    invalid: () => ctx.field.invalid(),
    disabled: () => ctx.field.disabled(),
  });
  const chrome = listboxProps({
    get minWidth() {
      return props.minWidth;
    },
    // On a touch screen a press opens the list with a selected row highlighted as if a
    // pointer were on it. There is no pointer to move it, so keep the first row quiet until
    // the query moves the highlight; pointer behavior stays as it is.
    highlight: () => platform.desktop || moved(),
  });
  // The clear button of a cleanable field: in the row, after the input.
  const clear = clearButtonLook();
  return (
    <View onFocusIn={() => hasKeys.set(true)} onFocusOut={() => hasKeys.set(false)}>
      {props.children}
      <BaseCombobox
        {...rest}
        accessibilityLabel={control.label()}
        accessibilityDescribedBy={control.describedBy()}
        items={props.items ?? ctx.items.items()}
        multiple={ctx.root.multiple === true}
        value={ctx.value()}
        open={ctx.open()}
        // Chips hold the chosen values: the input keeps the query, and its prompt is
        // the empty field's alone (NSH's convention for a multiple combobox).
        placeholder={ctx.chips.get() && ctx.value().length > 0 ? "" : ctx.prompt()}
        prefix={ctx.chips.get() ? () => ctx.chips.get()?.() : props.prefix}
        disabled={ctx.field.disabled()}
        cleanable={ctx.root.cleanable}
        clearButtonClass={joinClass(clear.clearButtonClass, props.clearButtonClass)}
        clearButtonStyle={[clear.clearButtonStyle, props.clearButtonStyle ?? null]}
        clearButton={props.clearButton ?? clear.clearButton}
        class={joinClass(look.class, props.class)}
        style={[look.style, props.style ?? null]}
        hoverStyle={[look.hoverStyle ?? null, props.hoverStyle ?? null]}
        focusWithinStyle={[look.focusWithinStyle, props.focusWithinStyle ?? null]}
        inputClass={joinClass(look.inputClass, props.inputClass)}
        inputStyle={[look.inputStyle, props.inputStyle ?? null]}
        triggerButton={triggerOf(ctx)}
        placement={props.side}
        align={props.align}
        offset={props.sideOffset ?? chrome.offset}
        margin={props.collisionPadding ?? chrome.margin}
        popupClass={joinClass(chrome.popupClass, props.popupClass)}
        popupStyle={[chrome.popupStyle, props.popupStyle ?? null]}
        popupStartingStyle={[chrome.popupStartingStyle, props.popupStartingStyle ?? null]}
        backdropClass={joinClass(chrome.backdropClass, props.backdropClass)}
        backdropStyle={[chrome.backdropStyle, props.backdropStyle ?? null]}
        itemClass={joinClass(chrome.itemClass, props.itemClass)}
        itemStyle={[chrome.itemStyle, props.itemStyle ?? null]}
        footerClass={joinClass(comboboxFooterLook().class, props.footerClass)}
        footerStyle={[comboboxFooterLook().style, props.footerStyle ?? null]}
        renderItem={props.renderItem ?? ((item) => <OptionRow item={item} />)}
        renderGroup={props.renderGroup ?? ((group) => <ListboxHeader group={group} />)}
        empty={ctx.empty.get()?.() ?? props.empty ?? <ListboxEmpty label={t("ui.noResults")} />}
        onChange={ctx.change}
        onQueryChange={(event) => {
          moved.set(true);
          props.onQueryChange?.(event);
        }}
        onOpenChange={({ open, reason }) => {
          if (!open) moved.set(false);
          ctx.setOpen(open, { reason });
        }}
        onOpen={ctx.root.onOpen}
        onClose={ctx.root.onClose}
        onCancel={ctx.root.onCancel}
      />
    </View>
  );
}

/**
 * What the list shows while the query matches nothing, as `empty` draws it, or as a child of
 * `ComboboxContent` (`ctx.empty`, which the content prefers over its `empty` prop).
 */
export function ComboboxEmpty(props: ComboboxEmptyProps) {
  const ctx = useCombobox();
  const label = props.children ?? t("ui.noResults");
  ctx.empty.set(() => <ListboxEmpty label={label} />);
  return null;
}

// List parts
// The rows, the group headers and the empty note: `renderItem`, `renderGroup` and `empty`, without
// reaching `lib/`.

/** The props of `ComboboxOption`: the fields of a row's content. */
export type ComboboxOptionProps = {
  /** The entry the list hands `renderItem`: its `title` is the row's label, bolder while
   * chosen. */
  item: SelectEntry;
  /** A trailing note (a count, a shortcut), in the note's type and color. */
  note?: string;
  /** Drawn before the title: a flag, a dot, a face, an `Icon`. */
  lead?: JSX.Element;
  /** A second line under the title, the row taller for it. */
  detail?: string;
};

/**
 * A row of the list, as `renderItem` draws it by default: the title, bolder while chosen
 * (`group-selected:`), `lead` before it, `detail` under it and `note` after it.
 *
 * ```tsx
 * <ComboboxContent renderItem={(item) => <ComboboxOption item={item} detail={places[item.value]} />} />
 * ```
 */
export function ComboboxOption(props: ComboboxOptionProps) {
  return <OptionRow item={props.item} note={props.note} lead={props.lead} detail={props.detail} />;
}

/** The props of `ComboboxGroupLabel`. */
export type ComboboxGroupLabelProps = {
  /** The group the list hands `renderGroup`, named as `ComboboxLabel` named it. */
  group: SelectGroup;
};

/** A group's header, as `renderGroup` draws it by default. */
export function ComboboxGroupLabel(props: ComboboxGroupLabelProps) {
  return <ListboxHeader group={props.group} />;
}

/** A section of options: its items take `ComboboxLabel`'s name as their group. */
export function ComboboxGroup(props: ComboboxGroupProps) {
  const group: ComboboxGroupValue = { label: signal<string | undefined>(undefined) };
  const [, rest] = split(props, ["children", "class", "classList", "style"]);
  // The children sit in a `View`: an nsh web-target bug drops a `context()` provider's value for
  // children that reach it through a nested array (items from a `.map()` beside the
  // `ComboboxLabel`), and a real element between the provider and the array keeps the scope.
  return (
    <ComboboxGroupContext.Provider value={group}>
      <View {...rest} class={props.class} classList={props.classList} style={props.style ?? null}>
        {props.children}
      </View>
    </ComboboxGroupContext.Provider>
  );
}

/** A section's name: the list's header. It draws nothing itself. */
export function ComboboxLabel(props: ComboboxLabelProps) {
  const group = ComboboxGroupContext();
  effect(() => {
    // children-lint: a string for the group's rows, never drawn; re-read when it changes.
    group?.label.set(props.children);
  });
  return null;
}

/** One choice of the list. The string child is the row's title. */
export function ComboboxItem(props: ComboboxItemProps) {
  const ctx = useCombobox();
  const group = ComboboxGroupContext();
  // Registered here, in the order the app writes the rows (effects run in another order); the
  // effect below puts the title. `previous` is the value it is registered under.
  let previous = props.value;
  ctx.items.register({
    value: previous,
    title: previous,
    disabled: props.disabled,
    group: props.group ?? group?.label(),
  });
  cleanup(() => ctx.items.unregister(previous));
  effect(() => {
    const value = props.value;
    if (value !== previous) ctx.items.unregister(previous);
    previous = value;
    const item: SelectItemData = {
      value,
      // children-lint: a string the list shows, never drawn; re-read when it changes.
      title: props.children ?? value,
      disabled: props.disabled,
      group: props.group ?? group?.label(),
    };
    ctx.items.register(item);
  });
  return null;
}

// Private helpers

type ComboboxContextValue = OpenState<OpenChangeReason> & {
  items: ItemRegistry<SelectItemData>;
  trigger: Slot<JSX.Element>;
  chips: Slot<() => JSX.Element>;
  empty: Slot<() => JSX.Element>;
  value: () => string[];
  change: (event: { value: string[] }) => void;
  /** The input's text: the chosen titles, or the root's placeholder. */
  prompt: () => string;
  filled: () => boolean;
  /** The wrapping `Field`'s state, joined with the root's `disabled`: its `invalid` colours the
   * field, its `disabled` dims and stops it, and its label names it. */
  field: JoinedFieldState;
  root: ComboboxProps;
};

const ComboboxContext = context<ComboboxContextValue | null>(null);

/** A group's name, which its items take as their group. */
type ComboboxGroupValue = { label: Signal<string | undefined> };

const ComboboxGroupContext = context<ComboboxGroupValue | null>(null);

function useCombobox() {
  const ctx = ComboboxContext();
  if (!ctx) throw new Error("Combobox parts must be used within <Combobox>");
  return ctx;
}

/** One controlled value as the list `nsh/base` keeps: a string is one item, and null or "" is none. */
function listed(value: string | readonly string[] | null | undefined): string[] {
  if (typeof value === "string") return value === "" ? [] : [value];
  return value == null ? [] : [...value];
}

/** The title an item gives its value: a chip's text when the app gives none. */
function titleOf(ctx: ComboboxContextValue, value: string): string {
  return ctx.items.items().find((item) => item.value === value)?.title ?? value;
}

/** What the input shows: the chosen titles, or the placeholder while there are none. */
function promptOf(ctx: ComboboxContextValue): string {
  const values = ctx.value();
  if (values.length === 0) return ctx.root.placeholder ?? t("ui.combobox.placeholder");
  return values.map((value) => titleOf(ctx, value)).join(", ");
}

/** The toggle the base root draws: the app's `ComboboxTrigger`, or a `ComboToggle`. */
function triggerOf(ctx: ComboboxContextValue): JSX.Element {
  const trigger = ctx.trigger.get();
  if (trigger) return trigger;
  return <ComboToggle open={ctx.open()} />;
}

// Private helpers & looks

/** Options of `comboboxLook`. */
interface ComboboxLookOptions {
  /** Layout over the look, or a function reading it. */
  style?: Live<ViewStyle>;
  /** The placeholder sums up the chosen values (`"Layout, iOS"`, `"2
   * people"`): drawn in the text color, as a value, rather than quiet as
   * an empty field's prompt. */
  filled?: Live<boolean>;
  /** The field currently renders chips at its start (`ComboboxChips`): slightly tighter start padding so chips balance inside the frame. */
  hasChips?: Live<boolean | undefined>;
  /** Rejected by the app or by a wrapping `Field`: the edge and the focus ring take the danger tone. */
  invalid?: Live<boolean>;
  /** A box that rests as a standard button takes that button's disabled box; a disabled box takes no hover. */
  disabled?: Live<boolean>;
  /**
   * The keys are in the field: no hover that repaints the box, since nsh ranks a view's hover over
   * its focus-within.
   */
  hasKeys?: Live<boolean>;
}

/** As wide as a select's trigger with a pointer, and no narrower than its rows. */
const fieldWidth = 260; // fixed: a pointer's width; a narrow window stretches the field
const fieldMinWidth = 160; // fixed: the least width beside a row's label, in a wide window

/**
 * A combobox's field, shadcn's input group (spread it on `Combobox`): the root draws the well, its edge
 * stronger under the pointer and while the list is open, the fields' focus edge while its input has the
 * keys; the input types inside it in the label size, the toggle (`ComboToggle`) at its end. As wide as a
 * select's trigger with a pointer, the row's on a touch screen and in a narrow window (`narrowWindow`),
 * where the row puts it under the label. A placeholder that sums up the chosen values (`filled`)
 * reads as a value, in the text color.
 *
 * Where the theme rests a picker as a standard button (`field.trigger`), the box rests and hovers as
 * that button, and shows the field's edge and focus line only while its input has the keys.
 */
function comboboxLook(open: Live<boolean>, o?: ComboboxLookOptions) {
  // The hover fill and edge: none while the keys are in the field or the box is drawn disabled.
  const hover = (): ViewStyle | undefined => {
    const field = control("field");
    const button = triggerIsButton();
    const { hoverFace } = fieldDrawn(field);
    if ((button || hoverFace) && read(o?.hasKeys)) return undefined;
    if (button && !read(o?.invalid)) {
      return read(o?.disabled) ? undefined : feedback.hoverSurface();
    }
    const face = hoverFace && !read(o?.disabled) ? { backgroundColor: hoverFace } : undefined;
    const edge = read(o?.invalid)
      ? { borderColor: colors.destructive }
      : fieldHasUniformEdge(field)
        ? { borderColor: colors.mutedForeground }
        : undefined;
    return face ? { ...face, ...edge } : edge;
  };
  return {
    get class(): string {
      // A terminal draws the field's edge as a class already (`wellEdgeClasses`) and the rest in style.
      if (terminal)
        return wellEdgeClasses({
          rest: read(open) ? "border-muted-foreground" : "border-input",
          hover: true,
        });
      return [
        splitLook(comboboxFrame(open, o)).class,
        splitLook(hover(), "hover").class,
        splitLook(comboboxFocusWithin(o), "focus-within").class,
      ]
        .filter(Boolean)
        .join(" ");
    },
    get style(): ViewStyle {
      const field = control("field");
      const button = triggerIsButton();
      return {
        ...(terminal
          ? { ...comboboxFrame(open, o), ...comboboxFocusWithin(o), ...disabledFade() }
          : {
              ...splitLook(comboboxFrame(open, o)).rest,
              ...splitLook(comboboxFocusWithin(o)).rest,
            }),
        ...focusOutline(field.focusLine, fieldFocusTone(field, !!read(o?.invalid))),
        // The fade is the look's, over the whole field (the prompt and the chips too): the root is
        // `nsh/base`'s view, whose `disabled` state is not ours to set, so a `disabled:` class in it
        // would never apply.
        ...(read(o?.disabled) && !feedback.disabled.replaceFace ? disabledStyle() : {}),
        transitionProperty: reduceMotion()
          ? "none"
          : button
            ? "border-color, background-color, outline-color, opacity"
            : "border-color, outline-color, opacity",
        ...cssMotion(motion.state),
        // A list of styles is flattened into the look's one object: the app's still lands last.
        ...read(o?.style),
      };
    },
    get hoverStyle(): ViewStyle | undefined {
      return splitLook(hover()).rest;
    },
    // The focus line's outline; its edge and face are the `focus-within:` classes.
    get focusWithinStyle(): ViewStyle | undefined {
      return splitLook(comboboxFocusWithin(o)).rest;
    },
    get inputClass(): string {
      // The field's text is the `label` role, 14 with a pointer and 15 on touch.
      const size = typeClass("label", "body");
      const prompt = read(o?.filled)
        ? "placeholder:text-foreground"
        : "placeholder:text-muted-foreground";
      // A theme that turns a field it cannot use over to its own brushes inks the input (its prompt
      // too) with them; its `color` is style, which would beat every class, so it is a class.
      if (read(o?.disabled) && feedback.disabled.replaceFace) {
        const ink = inkClass(feedback.disabled.ink);
        return `${size} ${ink} placeholder:${ink}`;
      }
      return `${size} text-foreground ${prompt}`;
    },
    get inputStyle(): InputStyle {
      // A least width for the query, so a row of chips leaves it room at the row's end.
      return {
        flex: 1,
        minWidth: 40,
        height: fieldSize.height - fieldEdgeThickness(control("field")),
        ...inputOutline(),
      };
    },
  };
}

/** A field's resting frame in style, before `comboboxLook` splits it into classes and the rest. */
function comboboxFrame(open: Live<boolean>, o?: ComboboxLookOptions): ViewStyle {
  const field = control("field");
  const button = triggerIsButton();
  return {
    flexDirection: "row",
    alignItems: "center",
    // Narrower in a narrow window, beside a row's label (`RowLabel` keeps its own least width).
    ...(pointer && !narrowWindow()
      ? { width: fieldWidth, flexShrink: 1, minWidth: fieldMinWidth }
      : { alignSelf: "stretch" }),
    minHeight: fieldSize.height,
    // The query starts where a select's title does (chips start 4 points in), and stops 4 points short of the toggle.
    paddingStart: queryStart(read(o?.hasChips)),
    paddingEnd: 4,
    ...(button
      ? {
          ...buttonTriggerFace(
            read(o?.disabled) && feedback.disabled.replaceFace ? feedback.disabled.style : null,
          ),
          ...(read(o?.invalid) ? buttonTriggerEdge(colors.destructive) : {}),
        }
      : read(o?.disabled) && feedback.disabled.replaceFace
        ? feedback.disabled.style
        : {
            ...fieldCorners(field),
            ...fieldEdgeWidths(field),
            ...(field.face ? { backgroundColor: field.face } : {}),
            ...insetShade(),
            ...(read(open) && !read(o?.invalid) && fieldHasUniformEdge(field)
              ? { borderColor: colors.mutedForeground }
              : read(o?.invalid)
                ? { borderColor: colors.destructive }
                : fieldRestEdge(field, field.shadow)),
          }),
  };
}

/**
 * A field's look while its input has the keys: the fields' focus line on every side (the button's
 * ground and edge too, where the theme rests the field as a button).
 */
function comboboxFocusWithin(o?: ComboboxLookOptions): ViewStyle {
  const field = control("field");
  const tone = fieldFocusTone(field, !!read(o?.invalid));
  if (terminal) return { borderColor: tone };
  if (!triggerIsButton()) return { ...fieldFocusFace(field), ...fieldFocusEdge(field, tone) };
  // The button turns into a text field: its ground, its edge on every side, then the focus line.
  const edge = buttonTriggerEdge(
    read(o?.invalid) ? colors.destructive : (field.sideColor ?? field.bottomColor),
  );
  return {
    ...fieldCorners(field),
    ...fieldEdgeWidths(field),
    backgroundColor: field.focusFace ?? field.face,
    ...edge,
    ...fieldFocusEdge(field, tone),
  };
}

/** The popup's footer (`footer`): the room the field's list gives it, a hairline above its content. */
function comboboxFooterLook() {
  return {
    get class(): string {
      return `${strokeWidthClass("top", stroke.hairline)} border-border`;
    },
    get style(): ViewStyle {
      return {
        marginTop: 6,
        paddingTop: 6,
        paddingHorizontal: itemSpacing.pad,
      };
    },
  };
}

/** Options of `chipLook`. */
interface ChipLookOptions {
  /** The root is disabled: the chip dims, and its remove button takes no press. */
  disabled?: Live<boolean | undefined>;
  /** The chip carries a leading element (`Avatar`, status dot) before its label, keeping tight start padding. */
  hasLead?: Live<boolean | undefined>;
  /** The chip shows a trailing remove button (default `true`); `false` gives the end the start's padding. */
  removable?: Live<boolean | undefined>;
}

/**
 * A chip's height: a badge's own 20 with a pointer, 28 on a touch screen — the library's touch
 * step, since a badge keeps one height in both tiers.
 *
 * density: the library's own chip, 20 / 28; no `metrics.height` step is 20/28.
 */
const chipHeight = pointer ? 20 : 28;

/**
 * A chip's height at the user's text size: the rest height grown by the same step its label is capped
 * at, so the chip never cuts its word.
 */
function chipBoxHeight(): number {
  return capsuleHeight(chipHeight, BAR_TEXT_CAP);
}

/**
 * A chip's look, shadcn/ui's: one chosen value as a badge inside the field (`badge.field`), flat,
 * on the slot's ground and edge, with its corner; the label in the badge's size and weight, stopped
 * at `BAR_TEXT_CAP` with the chip growing to hold it. `lead`
 * goes at the start, the remove button at the end: a square as tall as the chip, its mark in the
 * text color at half strength, whole under the pointer (a terminal's mark is text, so that part
 * draws it). A disabled chip dims to half.
 */
function chipLook(o?: ChipLookOptions) {
  return {
    get class(): string {
      // A terminal draws the chip's look in style, as it did.
      if (terminal) return "";
      return joinClass("text-foreground", splitLook(chipFrame(o)).class);
    },
    get style(): ViewStyle {
      return (terminal ? chipFrame(o) : splitLook(chipFrame(o)).rest) ?? {};
    },
    get textStyle(): TextStyle {
      return {
        fontSize: font.size("detail"),
        fontWeight: font.weight("label"),
        // A terminal draws the chip's ink in style, as it did.
        ...(terminal ? { color: colors.foreground } : {}),
      };
    },
    get removeClass(): string {
      if (terminal) return "";
      return `items-center justify-center opacity-[${feedback.passive.restOpacity}] enabled:hover:opacity-100`;
    },
    get removeStyle(): ViewStyle | undefined {
      // Its mark sits 4 points nearer the label than the chip's gap.
      if (terminal) return undefined;
      const boxHeight = chipBoxHeight();
      return { width: boxHeight, height: boxHeight, marginStart: -4 };
    },
    get focusVisibleStyle(): ViewStyle {
      return feedback.focusRing();
    },
    get removeGlyph(): { size: number; tint: string } {
      // density: 12 with a pointer, 14 on touch — the chip's own label size grown a step;
      // `iconSize.sm` is 12/16.
      return { size: pointer ? 12 : 14, tint: colors.foreground };
    },
  };
}

/** A chip's frame in style, before `chipLook` splits it into classes and the rest. */
function chipFrame(o?: ChipLookOptions): ViewStyle {
  const chip = control("badge").field;
  const hasLead = !!read(o?.hasLead);
  const removable = read(o?.removable) ?? true;
  const face: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: chip.face ?? "transparent",
    ...(chip.edge ? { borderColor: chip.edge } : {}),
    opacity: read(o?.disabled) ? feedback.disabled.contentOpacity : 1,
  };
  if (terminal) {
    // The terminal's chip is its text in the field's row: no height, no corner, a Cell's edge.
    return { ...face, paddingStart: 0, paddingEnd: 0, borderWidth: stroke.control };
  }
  // density: the badge's own 6-point text room with a pointer, 8 on touch.
  const textPad = pointer ? 6 : 8;
  const boxHeight = chipBoxHeight();
  return {
    ...face,
    height: boxHeight,
    paddingStart: hasLead ? 2 : textPad,
    paddingEnd: removable ? 0 : textPad,
    ...rounded(Math.min(chip.corner, boxHeight / 2)),
    borderWidth: chip.edge ? stroke.control : 0,
  };
}

/** A look split in two: classes on desktop and touch screens, the whole look in style in the terminal. */
function splitLook(
  style: ViewStyle | undefined,
  state?: LookState,
): { class: string; rest: ViewStyle | undefined } {
  return terminal ? { class: "", rest: style } : lookClasses(style, state);
}

/** The toggle's look: a step inside a control's corners (`radius-md`), as a class. */
function toggleLook(): { class: string; rest: ViewStyle | undefined } {
  return splitLook(rounded(shape.control, 1));
}

/**
 * A chips row's look: the chosen values wrapped inside the field's start, so a field with more
 * chips than fit grows down instead of hiding them, and the input keeps its own width beside them.
 * A row of chips sits as far from the field's top and bottom as the field's start, so one row is
 * centred in a resting field.
 */
function chipsLook(): ViewStyle {
  return {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    flexShrink: 1,
    minWidth: 0,
    paddingVertical: chipsPad(),
    paddingEnd: 4,
  };
}

// Terminal

/** A chip's remove mark in a terminal, which draws no icons. */
function terminalChipRemove(tint: string) {
  return <Text style={{ color: tint }}>×</Text>;
}

/** A chip's entrance: it pops in on the theme's `motion.default`, a popup's pace; a terminal draws
 * no transitions, so a chip appears still. */
function chipPop() {
  if (terminal || reduceMotion()) return null;
  return createMotion({ enter: "popIn", duration: motion.default.duration });
}

/** Where the query starts: 4 points in beside chips, the field's own padding otherwise (and in a terminal). */
function queryStart(hasChips: boolean | undefined): number {
  if (terminal || !hasChips) return triggerPadding();
  return 4;
}

/** The field's resting focus line: the theme's own line clears the outline, else the ring; a terminal draws neither. */
function focusOutline(focusLine: boolean | undefined, tone: string): ViewStyle {
  if (terminal) return {};
  return focusLine ? { outlineStyle: "none", outlineWidth: 0 } : fieldRing(tone);
}

/** The input's own outline, taken off where the field draws its edge; a terminal has none. */
function inputOutline(): ViewStyle {
  if (terminal) return {};
  return { outlineStyle: "none" };
}

/** A chips row's vertical room: the field's spare height each side, none in the terminal. */
function chipsPad(): number {
  if (terminal) return 0;
  const inner = fieldSize.height - fieldEdgeThickness(control("field"));
  return Math.max((inner - chipHeight) / 2, 0);
}
