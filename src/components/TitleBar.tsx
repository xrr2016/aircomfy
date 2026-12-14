import { Image, View } from "nsh";
import type { Signal } from "nsh";
import { t } from "nsh/i18n";
import { Button as ButtonBase, TitleBar as TitleBarBase } from "nsh/base";
import { colors } from "shadcn-nsh/theme";
import { Button, Icon } from "../ui";
import { NAV } from "./ComfyControls";
import type { TabId } from "./ComfyControls";

/**
 * The "AirComfy" wordmark, drawn for the 18-pt title bar it lives in: a single
 * monoline alphabet on a 30-unit grid (x-height 12, cap 18, stroke 3) so every
 * stroke stays near 2 px and letter counters stay open at that size. One skew
 * on the whole group keeps both halves on the same slant; one ink (`#000`
 * template, recoloured by `tintColor`) keeps the mark on the theme foreground.
 */
const WORDMARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="30" viewBox="0 0 128 30"><g transform="translate(5 0) skewX(-8)" fill="none" stroke="#000000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M0.8 22 L7 4 L13.2 22"/><path d="M4 15.5 H10"/><path d="M20 10 V22"/><circle cx="20" cy="5.2" r="2" fill="#000000" stroke="none"/><path d="M27.5 10 V22"/><path d="M27.5 15.2 C27.5 12.2 29.1 10.4 31.4 10.4 C32.4 10.4 33.2 10.6 33.8 11"/><path d="M50.2 11.8 A6.3 6.3 0 1 0 50.2 20.2"/><circle cx="62.2" cy="16" r="6.2"/><path d="M74.1 10 V22"/><path d="M74.1 15.6 C74.1 12.1 76 10.2 78.5 10.2 C81 10.2 82.6 12.1 82.6 15.6 V22"/><path d="M82.6 15.6 C82.6 12.1 84.5 10.2 87 10.2 C89.5 10.2 91.1 12.1 91.1 15.6 V22"/><path d="M98.4 11.8 H104.2"/><path d="M100.6 22 V9.2 C100.6 6.4 102 5 104.4 5 C105 5 105.5 5.1 105.9 5.3"/><path d="M109.4 10 L115.4 22"/><path d="M121.2 10 L115.2 23.4 C114.4 25.4 112.8 26.4 110.6 26.2"/></g></svg>`;

function Logo() {
  return (
    <Image
      src={`data:image/svg+xml,${encodeURIComponent(WORDMARK_SVG)}`}
      class="object-contain"
      style={{ width: 76.8, height: 18, tintColor: colors.foreground }}
    />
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
