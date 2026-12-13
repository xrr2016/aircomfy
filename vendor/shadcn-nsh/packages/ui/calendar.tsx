// A calendar: the parts (`CalendarItem`) and `Calendar` that wears the look in `lib/calendar-look`.
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import { computed, split, Text, View } from "nsh";
import {
  Calendar as BaseCalendar,
  type CalendarEntry,
  type CalendarValue,
  type CalendarProps as BaseCalendarProps,
} from "nsh/base";
import { t } from "nsh/i18n";

import {
  buttonCorner,
  colors,
  control,
  cornerCurve,
  rounded,
  terminal,
  font,
  stroke,
} from "../theme";
import {
  calendarCell,
  calendarLook,
  calendarMonthGap,
  calendarQuietFill,
  calendarQuietHover,
  listHighlightEdge,
  listHighlightFill,
} from "./lib/calendar-look";
import { disabledClass } from "./lib/feedback";
import { ChevronRight, Icon } from "./lib/icons";
import { joinClass, lookClasses, weightClass } from "./lib/look";
import { motionClass } from "./lib/motion";
import { controlSize } from "./lib/sizes";
import { baseChange, type ChangeDetails } from "./lib/state";
import { pointer } from "./lib/utils";

/** Options of `CalendarItem`. */
export interface CalendarItemProps {
  item: CalendarEntry;
  /** Months side by side (`numberOfMonths`): each month's title over its month. */
  months?: number;
  /**
   * The calendar's `firstDayOfWeek` (`0` Sunday, the default): a range's band
   * rounds at its weeks' ends. The week's first day is the app's call, from its
   * locale (`1` Monday in much of Europe), as in shadcn; a calendar left alone
   * starts on Sunday.
   * @default 0
   */
  firstDayOfWeek?: number;
}

/** `nsh/base`'s Calendar with `calendarLook` defaults. Every base prop passes through over the look's. */
export type CalendarProps = Omit<BaseCalendarProps, "onChange" | "onChangeStart"> & {
  /** The value changed: a day, or a range once it is complete; `details` says how
   * (`reason: "none"`: `nsh/base` carries no reason for a pick). */
  onValueChange?: (value: CalendarValue, details: ChangeDetails) => void;
  /** A range started (`[start, null]`): the first press, or a press that starts it again;
   * `details` says how (`reason: "none"`). */
  onValueChangeStart?: (value: CalendarValue, details: ChangeDetails) => void;
};

/** A day as the calendar hands it over (`onSelect`, `renderItem`), from `nsh/base`. */
export type { CalendarEntry };

/** A calendar grid in the shared listbox calendar look. */
export function Calendar(props: CalendarProps) {
  const [, rest] = split(props, [
    "style",
    "headerStyle",
    "bodyStyle",
    "itemClass",
    "renderItem",
    "numberOfMonths",
    "firstDayOfWeek",
    "onValueChange",
    "onValueChangeStart",
  ]);
  return (
    <BaseCalendar
      {...rest}
      onChange={(event) => props.onValueChange?.(event.value, baseChange())}
      onChangeStart={(event) => props.onValueChangeStart?.(event.value, baseChange())}
      numberOfMonths={props.numberOfMonths}
      firstDayOfWeek={props.firstDayOfWeek}
      style={[calendarLook.calendar, props.style ?? null]}
      headerStyle={[calendarLook.header, props.headerStyle ?? null]}
      bodyStyle={[terminal ? null : { gap: calendarMonthGap }, props.bodyStyle ?? null]}
      itemClass={joinClass(calendarLook.itemClass, props.itemClass)}
      renderItem={
        props.renderItem ??
        ((item: CalendarEntry) => (
          <CalendarItem
            item={item}
            months={props.numberOfMonths}
            firstDayOfWeek={props.firstDayOfWeek}
          />
        ))
      }
    />
  );
}

/**
 * An item of the calendar (`renderItem`), shadcn/ui's calendar: drawn once
 * from what it is, its states the item's classes. Previous and Next are
 * ghost buttons of a cell at the header's ends, lit in the quiet fill under
 * the pointer, at half opacity while they take no press; the month and
 * year toggles (or each month's title, with `months` over one) read
 * "November 2026" centered between them, the open view's toggle in the
 * primary color; the weekdays are two letters in the muted color. A day is a
 * square of a cell in the theme's grid-cell corner (`choice.cell`, a disc
 * where it is `"full"`): the quiet fill (shadcn's
 * `accent`) under the pointer and for today, `primary` with its foreground
 * for the selected date and a range's ends, the range's other days on a
 * band of the quiet fill from end to end (`data-range-*`) whose corners
 * round at the weeks' ends, the same band from a half range's start to the
 * day under the pointer or the keyboard while its end is chosen
 * (`data-range-preview-*`), the other months' days muted, the disabled ones
 * muted at half opacity, and the keyboard's day in the primary tint and edge:
 * a list's highlight is the quiet fill, which a day already takes for today
 * and the hover, so the keys' day needs a mark of its own. What draws each kind
 * is a component of its own, below: `Arrow`, `Toggle`, `Weekday`,
 * `MonthOrYear` and `Day`; the terminal's labels are drawn here.
 */
export function CalendarItem(props: CalendarItemProps) {
  const kind = props.item.kind;
  if (terminal) return terminalCalendarItem(props);
  if (kind === "previous" || kind === "next")
    return <Arrow at={kind === "previous" ? "start" : "end"} />;
  if (kind === "monthToggle" || kind === "yearToggle") return <Toggle {...props} kind={kind} />;
  if (kind === "weekday") return <Weekday day={props.item.value} />;
  if (kind === "month" || kind === "year")
    return <MonthOrYear kind={kind} value={props.item.value} />;
  return <Day item={props.item} firstDayOfWeek={props.firstDayOfWeek} />;
}

// Private geometry of the calendar's own parts.

/**
 * The header's arrows: 16 points with a pointer, 18 on a touch screen.
 *
 * density: shadcn/ui's `size-4` with a pointer, NSH Gallery's 18 on touch; `iconSize.md` is 16/20.
 */
const arrowIcon = pointer ? 16 : 18;

/** The gap over each week: rows of a cell plus this (`mt-2` in shadcn's calendar). */
const weekGap = 4;

/** The corners of header arrows and month/year grid buttons (`buttonCorner("default")`). */
const cellRadius = () => buttonCorner("default");

/** A day's corner: the theme's grid-cell corner (`choice.cell`), at most half a cell, so `"full"`
 * draws a disc (Apple, Material and WinUI). A range's band rounds alike where a week starts or ends. */
const dayRadius = () => Math.min(control("choice").cell, calendarCell() / 2);

/** The column of an ISO date in weeks that start on `firstDay` (`0` Sunday). */
function columnOf(date: string, firstDay: number) {
  const day = new Date(
    Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))),
  ).getUTCDay();
  return (day - firstDay + 7) % 7;
}

// Shared calendar primitives, read by `date-picker` and `time-field`; not part of the package's
// app-facing exports.

// Private helpers

// The calendar's words: this package's `ui.calendar.*` keys, so a month and a
// weekday are named in the language the app shows, and again when it changes
// (the keys are read where a cell draws, not once at load). Keys rather than
// `Intl` calls, which the runtime has not.

/** The months' names, from January. Thunks: `t` reads the language where a cell draws. */
const monthWords: readonly (() => string)[] = [
  () => t("ui.calendar.month1"),
  () => t("ui.calendar.month2"),
  () => t("ui.calendar.month3"),
  () => t("ui.calendar.month4"),
  () => t("ui.calendar.month5"),
  () => t("ui.calendar.month6"),
  () => t("ui.calendar.month7"),
  () => t("ui.calendar.month8"),
  () => t("ui.calendar.month9"),
  () => t("ui.calendar.month10"),
  () => t("ui.calendar.month11"),
  () => t("ui.calendar.month12"),
];

/** The months' short names, a key of its own in each language (no `slice(0, 3)`). */
const monthShortWords: readonly (() => string)[] = [
  () => t("ui.calendar.monthShort1"),
  () => t("ui.calendar.monthShort2"),
  () => t("ui.calendar.monthShort3"),
  () => t("ui.calendar.monthShort4"),
  () => t("ui.calendar.monthShort5"),
  () => t("ui.calendar.monthShort6"),
  () => t("ui.calendar.monthShort7"),
  () => t("ui.calendar.monthShort8"),
  () => t("ui.calendar.monthShort9"),
  () => t("ui.calendar.monthShort10"),
  () => t("ui.calendar.monthShort11"),
  () => t("ui.calendar.monthShort12"),
];

/** The weekdays' full names, for screen readers; the days show `weekdayWords`' two letters. */
const weekdayNameWords: readonly (() => string)[] = [
  () => t("ui.calendar.weekday0"),
  () => t("ui.calendar.weekday1"),
  () => t("ui.calendar.weekday2"),
  () => t("ui.calendar.weekday3"),
  () => t("ui.calendar.weekday4"),
  () => t("ui.calendar.weekday5"),
  () => t("ui.calendar.weekday6"),
];

/** The weekdays over the days, from Sunday: shadcn's two letters. */
const weekdayWords: readonly (() => string)[] = [
  () => t("ui.calendar.weekdayShort0"),
  () => t("ui.calendar.weekdayShort1"),
  () => t("ui.calendar.weekdayShort2"),
  () => t("ui.calendar.weekdayShort3"),
  () => t("ui.calendar.weekdayShort4"),
  () => t("ui.calendar.weekdayShort5"),
  () => t("ui.calendar.weekdayShort6"),
];

/** A month's name (the header's title): `1` is January. */
function month(value: number): string {
  return (monthWords[value - 1] ?? monthWords[0])();
}

/** A month's short name: `1` is Jan. */
function monthShort(value: number): string {
  return (monthShortWords[value - 1] ?? monthShortWords[0])();
}

/** A weekday's two letters over the days: `0` is Sunday. */
function weekday(value: number): string {
  return (weekdayWords[value] ?? weekdayWords[0])();
}

/** A weekday's full name, what its two letters stand for: `0` is Sunday. */
function weekdayName(value: number): string {
  return (weekdayNameWords[value] ?? weekdayNameWords[0])();
}

/**
 * The weekdays over the days: two letters in the muted color, as wide as a day,
 * named in full for screen readers (two `S`s and two `T`s say nothing there).
 */
function Weekday(props: { day: number }) {
  return (
    <Text
      accessibilityLabel={weekdayName(props.day)}
      class="text-muted-foreground"
      style={{
        minWidth: calendarCell(),
        textAlign: "center",
        // density: NSH Gallery's weekday, 12.8 with a pointer and 13 on touch; no type role has either.
        fontSize: pointer ? 12.8 : 13,
      }}
    >
      {weekday(props.day)}
    </Text>
  );
}

/**
 * The header's Previous or Next: a ghost button of a cell at its end of the
 * header, lit in the quiet fill under the pointer, at half opacity while it
 * takes no press.
 */
function Arrow(props: { at: "start" | "end" }) {
  const corner = lookClasses(rounded(cellRadius()));
  return (
    <View
      class={`${motionClass("colors")} ${calendarQuietHover()} group-disabled:bg-transparent ${disabledClass("group-disabled")} ${corner.class}`}
      // At its end of the header, which shares out what the items leave (`calendarLook.itemClass`'s `grow`).
      style={{
        width: calendarCell(),
        height: calendarCell(),
        alignSelf: props.at === "start" ? "flex-start" : "flex-end",
        alignItems: "center",
        justifyContent: "center",
        ...corner.rest,
      }}
    >
      <View style={{ transform: [{ rotate: props.at === "start" ? "180deg" : "0deg" }] }}>
        <Icon icon={ChevronRight} size={arrowIcon} tint={colors.foreground} />
      </View>
    </View>
  );
}

/**
 * The month view's months (rows of 3) and the year view's years (rows of 5), as
 * wide as a month: ghost buttons a week's gap apart, the shown one on
 * `primary`.
 */
function MonthOrYear(props: { kind: "month" | "year"; value: number }) {
  const corner = lookClasses(rounded(cellRadius()));
  return (
    <View
      style={{
        width: (7 * calendarCell()) / (props.kind === "month" ? 3 : 5),
        minWidth: 0,
        paddingTop: weekGap,
        paddingHorizontal: 2,
      }}
    >
      <View
        class={`${motionClass("colors")} ${calendarQuietHover()} group-aria-selected:bg-primary ${disabledClass("group-disabled")} ${corner.class}`}
        style={{
          height: calendarCell(),
          alignItems: "center",
          justifyContent: "center",
          ...corner.rest,
        }}
      >
        <Text
          class="text-foreground group-aria-selected:text-primary-foreground"
          style={{ fontSize: controlSize.label }}
        >
          {props.kind === "month" ? monthShort(props.value) : String(props.value)}
        </Text>
      </View>
    </View>
  );
}

/**
 * The month and year toggles, which say "November 2026" between the arrows
 * (the open view's in the primary color): one month's are as wide as their words
 * and grow alike with the arrows (`grow`), the month's name at the end of its
 * share and the year at the start of its, so the two meet a word space apart
 * and the title is centered however wide the popup is. `months` over one
 * (each month's title) takes no press.
 */
function Toggle(props: CalendarItemProps & { kind: "monthToggle" | "yearToggle" }) {
  const words = heading(props);
  const title = props.kind === "monthToggle" && (props.months ?? 1) > 1;
  return (
    <Text
      class="text-foreground group-selected:text-primary"
      style={{
        minWidth: title ? 6 * calendarCell() + calendarMonthGap / 2 : undefined,
        paddingHorizontal: title ? 0 : 2,
        textAlign: title ? "center" : props.kind === "monthToggle" ? "right" : "left",
        fontSize: controlSize.label,
        fontWeight: font.weight("label"),
      }}
    >
      {words}
    </Text>
  );
}

/**
 * A day, as wide as its column (the calendar's columns share its width; a
 * column narrower than a cell, as on a narrow phone, narrows the square with
 * it), a week's gap over it. The band spans a range's middle days and reaches
 * from its ends' middles (a range of one day has none), rounded where a week
 * starts or ends. The square takes the quiet fill under the pointer and for
 * today, `primary` for the selected date and a range's ends (`aria-selected`,
 * which ranks over the hover; a range's middle days keep the band). A disabled
 * day takes no hover fill, unless it is today. The keyboard's day takes the
 * list's transient highlight: its fill and, where the theme draws one, its edge.
 */
function Day(props: { item: CalendarEntry; firstDayOfWeek?: number }) {
  const own = () => (props.item.outside ? "text-muted-foreground" : "text-foreground");
  // Read four times by the band's corners below, on every cell of a month: one conversion each.
  // Owned by this cell, so it goes when the cell does, and it follows the first day of the week.
  const column = computed(() =>
    props.item.date ? columnOf(props.item.date, props.firstDayOfWeek ?? 0) : -1,
  );
  // The theme's today: the class its fill is drawn in and the role its number is inked in. Today
  // takes no hover fill.
  const today = () => ({ face: "bg-primary/15", ink: "text-primary" });
  const boxClass = () => {
    const restBase = props.item.today
      ? `${today().face} border-transparent`
      : "border-transparent group-disabled:bg-transparent";
    const hoverCls = props.item.today ? "" : calendarQuietHover();
    const focusFill = listHighlightFill("group-focus-visible");
    const focusEdge = listHighlightEdge("group-focus-visible");
    return `${restBase} ${disabledClass("group-disabled")} ${motionClass("colors")} ${hoverCls} group-aria-selected:bg-primary group-aria-selected:border-transparent group-aria-selected:group-focus-visible:bg-primary ${focusEdge} ${focusFill} group-data-range-middle:${focusFill} group-data-range-middle:bg-transparent group-data-range-preview-middle:bg-transparent group-data-range-preview-middle:${focusFill}`;
  };
  const textClass = () =>
    // A range's middle days are selected too but sit on the band, not `primary`: they keep their own ink.
    `${props.item.today ? today().ink : own()} ${weightClass(font.weight("body"))} group-aria-selected:text-primary-foreground group-data-range-middle:${props.item.today ? today().ink : own()} group-disabled:text-muted-foreground`;
  // The band's corners and the cover's are classes, so a state class or the app's own can win; the
  // curve stays the theme's view setting. The day's square keeps its corner in style: a continuous
  // curve reads a radius given by a class a little differently and redraws the disc's outline.
  const bandCorner = lookClasses({
    borderTopStartRadius: column() === 0 ? dayRadius() : 0,
    borderBottomStartRadius: column() === 0 ? dayRadius() : 0,
    borderTopEndRadius: column() === 6 ? dayRadius() : 0,
    borderBottomEndRadius: column() === 6 ? dayRadius() : 0,
    ...cornerCurve,
  });
  const coverCorner = lookClasses(rounded(dayRadius()));
  return (
    <View style={{ minWidth: 0, paddingTop: weekGap }}>
      <View style={{ height: calendarCell(), alignItems: "center", justifyContent: "center" }}>
        <View
          class={
            `absolute inset-y-0 start-0 end-0 hidden ${calendarQuietFill} group-data-range-middle:flex group-data-range-start:start-1/2 group-data-range-start:flex ` +
            "group-data-range-end:end-1/2 group-data-range-end:flex group-data-range-start:group-data-range-end:hidden " +
            "group-data-range-preview-middle:flex group-data-range-preview-start:start-1/2 group-data-range-preview-start:flex " +
            "group-data-range-preview-end:end-1/2 group-data-range-preview-end:flex group-data-range-preview-start:group-data-range-preview-end:hidden " +
            bandCorner.class
          }
          style={bandCorner.rest}
        />
        {/* Under the end of a previewed range, the popup's own color: the band reaches the end's
            middle, as a picked end's `primary` square covers it, and the end's quiet fill (the
            pointer's, or the keyboard's tint) shows as on any other day, not on the band too. */}
        <View
          class={`${
            pointer
              ? "group-data-range-preview-end:bg-secondary"
              : "group-data-range-preview-end:bg-card"
          } ${coverCorner.class}`}
          style={{ maxWidth: "100%", ...coverCorner.rest }}
        >
          <View
            class={boxClass()}
            style={{
              width: calendarCell(),
              maxWidth: "100%",
              // A column narrower than a cell narrows the disc with it, not into an oval.
              aspectRatio: 1,
              // The stroke is the theme's hairline and the square's geometry: a class rounds it.
              borderWidth: stroke.control,
              ...rounded(dayRadius()),
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              class={textClass()}
              style={{
                // density: NSH Gallery's day, 14 with a pointer and 16 on touch.
                fontSize: pointer ? 14 : 16,
                fontVariant: ["tabular-nums"],
              }}
            >
              {String(props.item.value)}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * What a month, a year or a title says: each month's title in a calendar of
 * several ("November 2026"), else the month's name, else the number.
 */
function heading(props: CalendarItemProps) {
  return props.item.kind === "monthToggle" && (props.months ?? 1) > 1
    ? `${month(props.item.value)} ${props.item.year}`
    : props.item.kind === "monthToggle"
      ? month(props.item.value)
      : String(props.item.value);
}

// Terminal

/**
 * A terminal calendar's labels: plain text on its grid of two-Cell columns. The painter bands
 * the open view's toggle from its state. Days, years and arrows are the grid's own.
 */
function terminalCalendarItem(props: CalendarItemProps) {
  const kind = props.item.kind;
  if (kind === "weekday")
    return <Text style={{ color: colors.mutedForeground }}>{weekday(props.item.value)}</Text>;
  if (kind === "month") return <Text>{monthShort(props.item.value)}</Text>;
  return <Text style={{ fontWeight: font.weight("title") }}>{heading(props)}</Text>;
}
