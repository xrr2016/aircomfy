import { Image, View } from "nsh";
import type { Signal } from "nsh";
import { t } from "nsh/i18n";
import { Button as ButtonBase, TitleBar as TitleBarBase } from "nsh/base";
import { colors, isDark } from "shadcn-nsh/theme";
import { Button, Icon } from "../ui";
import { NAV } from "./ComfyControls";
import type { TabId } from "./ComfyControls";

/**
 * The "aircomfy" wordmark for the title bar — the app name set in a lowercase
 * geometric sans (Century Gothic Bold outlines, baked to vectors), matching the
 * app icon. Letters flip between near-black and near-white with the light/dark
 * scheme (read reactively through `isDark`). The `i` carries no dot in the
 * outlines; the square dot is a separate view so it rides the theme's primary
 * accent and follows theme switches. Coordinates come from the mark's own grid
 * (viewBox 48 -1576 8781 2014 at 78.5×18).
 */
const AIRCOM_LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="48 -1576 8781 2014"><g fill="__INK__" fill-rule="evenodd" transform="scale(1 -1)"><path transform="translate(0 0)" d="M942 1088H1214V0H942V115Q862 39 781.5 5.5Q701 -28 607 -28Q396 -28 242.0 135.5Q88 299 88 542Q88 794 237.0 955.0Q386 1116 599 1116Q697 1116 783.0 1079.0Q869 1042 942 968ZM655 864Q528 864 444.0 774.5Q360 685 360 545Q360 404 445.5 313.0Q531 222 656 222Q785 222 870.0 311.5Q955 401 955 546Q955 688 870.0 776.0Q785 864 655 864Z"/><path transform="translate(1352 0)" d="M108 1088H382V0H108Z"/><path transform="translate(1843 0)" d="M74 1088H308V951Q346 1032 409.0 1074.0Q472 1116 547 1116Q600 1116 658 1088L573 853Q525 877 494 877Q431 877 387.5 799.0Q344 721 344 493L345 440V0H74Z"/><path transform="translate(2498 0)" d="M1203 868 976 743Q912 810 849.5 836.0Q787 862 703 862Q550 862 455.5 770.5Q361 679 361 536Q361 397 452.0 309.0Q543 221 691 221Q874 221 976 346L1191 199Q1016 -28 697 -28Q410 -28 247.5 142.0Q85 312 85 540Q85 698 164.0 831.0Q243 964 384.5 1040.0Q526 1116 701 1116Q863 1116 992.0 1051.5Q1121 987 1203 868Z"/><path transform="translate(3809 0)" d="M649 1116Q803 1116 938.5 1039.0Q1074 962 1150.0 830.0Q1226 698 1226 545Q1226 391 1149.5 257.0Q1073 123 941.0 47.5Q809 -28 650 -28Q416 -28 250.5 138.5Q85 305 85 543Q85 798 272 968Q436 1116 649 1116ZM653 859Q526 859 441.5 770.5Q357 682 357 544Q357 402 440.5 314.0Q524 226 652 226Q780 226 865.0 315.0Q950 404 950 544Q950 684 866.5 771.5Q783 859 653 859Z"/><path transform="translate(5120 0)" d="M136 1088H410V963Q480 1040 565.5 1078.0Q651 1116 752 1116Q854 1116 936.0 1066.0Q1018 1016 1068 920Q1133 1016 1227.5 1066.0Q1322 1116 1434 1116Q1550 1116 1638.0 1062.0Q1726 1008 1764.5 921.0Q1803 834 1803 638V0H1528V552Q1528 737 1482.0 802.5Q1436 868 1344 868Q1274 868 1218.5 828.0Q1163 788 1136.0 717.5Q1109 647 1109 491V0H834V527Q834 673 812.5 738.5Q791 804 748.0 836.0Q705 868 644 868Q576 868 520.5 827.5Q465 787 437.5 714.0Q410 641 410 484V0H136Z"/><path transform="translate(7045 0)" d="M8 1088H105Q106 1302 112 1341Q123 1431 187.5 1483.5Q252 1536 370 1536Q455 1536 562 1497V1289Q503 1306 465 1306Q417 1306 395 1286Q379 1271 379 1224L378 1088H551V856H378V0H105V856H8Z"/><path transform="translate(7618 0)" d="M17 1088H296L579 405L891 1088H1171L489 -398H207L431 81Z"/></g></svg>`;
function aircomfyLogo(ink: string) {
  return `data:image/svg+xml,${encodeURIComponent(AIRCOM_LOGO.replace("__INK__", ink))}`;
}
const LOGO_LIGHT = aircomfyLogo("#1b1b1f");
const LOGO_DARK = aircomfyLogo("#ededed");

// Round dot over the `i`, mapped from the outlines' own grid: the `i` glyph
// sits at x offset 1352 and its stem spans local x 108..382, y 1222..1496, so
// in mark coordinates the dot covers x 1460..1734 against viewBox
// 48 -1576 8781 2014 at 78.5×18. Enlarged and rounded per the wordmark design.
const DOT = { left: 12.30, top: -1.2, size: 4.0 };

function Logo() {
  return (
    <View class="relative" style={{ width: 78.5, height: 18 }}>
      <Image
        src={isDark() ? LOGO_DARK : LOGO_LIGHT}
        class="object-contain"
        style={{ width: 78.5, height: 18 }}
      />
      <View
        class="absolute bg-primary"
        style={{
          left: DOT.left,
          top: DOT.top,
          width: DOT.size,
          height: DOT.size,
          borderRadius: DOT.size / 2,
        }}
      />
    </View>
  );
}

type Props = {
  openPanel: Signal<TabId | null>;
  showSettings: Signal<boolean>;
};

/** The app's own title bar: the window frame is hidden, this row drags it.
 *  Left: the AirComfy wordmark. Center: section nav. Right: settings, kept
 *  clear of the system window controls by the base TitleBar's padding. */
export function TitleBar(props: Props) {
  return (
    <View class="w-full">
      <TitleBarBase class="select-none px-3 h-8">
        <View class="grid w-full grid-cols-3 items-center">
          <View class="h-full flex-row items-center">
            <Logo />
          </View>

          <View
            class="h-full justify-self-center flex-row items-center gap-1"
            accessibilityLabel={t("title.sections")}
          >
            {NAV.map((item) => (
              <Button
                icon={item.icon}
                size="sm"
                textSize="xs"
                variant="bar"
                onPress={() =>
                  props.openPanel.set(props.openPanel() === item.id ? null : item.id)
                }
                selected={props.openPanel() === item.id}
                accessibilityLabel={t(item.labelKey)}
                testID={`nav-${item.id}`}
              >
                {t(item.labelKey)}
              </Button>
            ))}
          </View>

          <View
            class="h-full justify-self-end flex-row items-center"
            style={{ paddingRight: 150 }}
          >
            <ButtonBase
              onPress={() => props.showSettings.set(!props.showSettings())}
              selected={props.showSettings()}
              accessibilityLabel={t("title.settings")}
              testID="nav-settings"
              class={`size-7 items-center justify-center rounded-md transition-colors duration-150 hover:bg-foreground/10 active:bg-foreground/15 focus-visible:ring-2 focus-visible:ring-ring ${
                props.showSettings() ? "bg-foreground/10" : ""
              }`}
            >
              <Icon name="settings" size={16} tint={colors.mutedForeground} />
            </ButtonBase>
          </View>
        </View>
      </TitleBarBase>
    </View>
  );
}
