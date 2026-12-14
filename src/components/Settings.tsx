import { Scroll, Text, View } from "nsh";
import { Button as ButtonBase, Switch } from "nsh/base";
import { t, type TranslationKey } from "nsh/i18n";
import { Badge, Button, Card, CardTitle, Field, Segmented, TextInput } from "../ui";
import { chooseTheme, THEME_OPTIONS, themeId } from "../features/theme";
import type { ThemeOption } from "../features/theme";
import { appLanguage, chooseLanguage, languageOptions } from "../features/language";
import type { AppLanguage } from "../features/language";
import {
  checkDir,
  chooseComfyDir,
  dirCheck,
  dirInput,
  hfMirror,
  normalizeProxyUrl,
  openDir,
  portInput,
  proxyEnabled,
  proxyInput,
  resetComfyDir,
  saveHfMirror,
  saveProxyAddress,
  saveProxyEnabled,
  saveSettings,
} from "../comfy";
import type { DirCheck } from "../comfy";

const CHECK_TONE: Record<DirCheck, "neutral" | "warning" | "destructive" | "success"> = {
  unchecked: "neutral",
  checking: "neutral",
  ok: "success",
  "missing-dir": "neutral",
  unavailable: "destructive",
  "missing-python": "destructive",
  "missing-main": "warning",
};

const CHECK_KEY: Record<DirCheck, TranslationKey> = {
  unchecked: "settings.check.unchecked",
  checking: "settings.check.checking",
  ok: "settings.check.ok",
  "missing-dir": "settings.check.missingDir",
  unavailable: "settings.check.unavailable",
  "missing-python": "settings.check.missingPython",
  "missing-main": "settings.check.missingMain",
};

function proxyError() {
  const value = proxyInput().trim();
  if (normalizeProxyUrl(value) === null) return t("settings.proxyInvalid");
  if (proxyEnabled() && !value) return t("settings.proxyEmpty");
  return undefined;
}

export function Settings() {
  return (
    <Scroll class="flex-1" contentInset={{ bottom: 16 }}>
      <View class="gap-4">
        <Card>
          <CardTitle
            title={t("settings.dirTitle")}
            trailing={<Badge tone={CHECK_TONE[dirCheck()]}>{t(CHECK_KEY[dirCheck()])}</Badge>}
          />
          <View class="gap-3">
            <Field
              label={t("settings.installPath")}
              description={t("settings.installPathDescription")}
              error={
                dirCheck() === "ok" || dirCheck() === "unchecked" || dirCheck() === "checking"
                  ? undefined
                  : t("settings.invalidFolder")
              }
            >
              <View class="flex-row items-center gap-2">
                <TextInput
                  value={dirInput()}
                  readonly
                  onPress={() => void chooseComfyDir()}
                  placeholder={t("settings.selectFolder")}
                  accessibilityLabel={t("settings.installPathA11y")}
                  class="flex-1"
                />
                <Button
                  icon="folder-open"
                  variant="secondary"
                  onPress={() => void chooseComfyDir()}
                  testID="settings-choose-dir"
                >
                  {t("common.choose")}
                </Button>
              </View>
            </Field>
            <View class="flex-row gap-2">
              <Button icon="circle-check" variant="secondary" onPress={() => void checkDir()} disabled={dirCheck() === "checking"}>
                {t("common.check")}
              </Button>
              <Button icon="folder-open" variant="secondary" onPress={() => void openDir()} disabled={!dirInput().trim()}>
                {t("common.openFolder")}
              </Button>
              <Button
                icon="reset"
                variant="secondary"
                onPress={() => void resetComfyDir()}
                disabled={!dirInput().trim()}
                testID="settings-reset-dir"
              >
                {t("common.reset")}
              </Button>
              <Button icon="save" variant="primary" onPress={() => void saveSettings()} disabled={dirCheck() !== "ok"}>
                {t("common.save")}
              </Button>
            </View>
            <Text class="text-xs text-muted-foreground">{t("settings.saveHint")}</Text>
          </View>
        </Card>
        <Card>
          <CardTitle title={t("settings.server")} />
          <Field label={t("settings.port")} description={t("settings.portDescription")}>
            <TextInput
              value={portInput()}
              onChange={(e) => portInput.set(e.value.replace(/[^0-9]/g, ""))}
              accessibilityLabel={t("settings.portA11y")}
              class="w-28"
            />
          </Field>
        </Card>
        <Card>
          <CardTitle title={t("settings.language")} />
          <View class="gap-2">
            <Segmented
              value={appLanguage()}
              onChange={(value) => chooseLanguage(value as AppLanguage)}
              items={languageOptions()}
              accessibilityLabel={t("settings.languageA11y")}
              class="self-start"
            />
            <Text class="text-xs text-muted-foreground">{t("settings.languageDescription")}</Text>
          </View>
        </Card>
        <Card>
          <CardTitle title={t("settings.theme")} />
          <View class="gap-2">
            <View class="flex-row flex-wrap gap-2">
              {THEME_OPTIONS.map((option) => (
                <ThemePill option={option} />
              ))}
            </View>
            <Text class="text-xs text-muted-foreground">{t("settings.themeDescription")}</Text>
          </View>
        </Card>
        <Card>
          <CardTitle title={t("settings.proxyTitle")} />
          <View class="gap-3">
            <Switch
              checked={proxyEnabled()}
              onChange={({ checked }) => void saveProxyEnabled(checked)}
              accessibilityLabel={t("settings.proxyEnableA11y")}
              class="flex-row items-center gap-3"
              trackClass="w-11 rounded-full bg-muted p-0.5 transition-colors checked:bg-primary"
              thumbClass="size-5 rounded-full bg-background shadow-sm transition-transform checked:translate-x-5"
            >
              <Text class="text-sm text-foreground">{t("settings.proxyEnabled")}</Text>
            </Switch>
            <Field
              label={t("settings.proxyAddress")}
              description={t("settings.proxyDescription")}
              error={proxyError()}
            >
              <TextInput
                value={proxyInput()}
                onChange={(e) => void saveProxyAddress(e.value)}
                placeholder={t("settings.proxyPlaceholder")}
                accessibilityLabel={t("settings.proxyAddressA11y")}
              />
            </Field>
          </View>
        </Card>
        <Card>
          <CardTitle title={t("settings.downloadsTitle")} />
          <View class="gap-2">
            <Switch
              checked={hfMirror()}
              onChange={({ checked }) => void saveHfMirror(checked)}
              accessibilityLabel={t("settings.hfMirror")}
              class="flex-row items-center gap-3"
              trackClass="w-11 rounded-full bg-muted p-0.5 transition-colors checked:bg-primary"
              thumbClass="size-5 rounded-full bg-background shadow-sm transition-transform checked:translate-x-5"
            >
              <Text class="text-sm text-foreground">{t("settings.hfMirror")}</Text>
            </Switch>
            <Text class="text-xs text-muted-foreground">
              {t("settings.hfMirrorHint")}
            </Text>
          </View>
        </Card>
      </View>
    </Scroll>
  );
}

/** A theme option: its look follows `themeId` reactively, so switching the
 *  active pill updates in place (ui `Button` reads its variant only once). */
function ThemePill(props: { option: ThemeOption }) {
  const active = () => themeId() === props.option.id;
  return (
    <ButtonBase
      onPress={() => chooseTheme(props.option.id)}
      accessibilityLabel={t("settings.themeA11y", { name: props.option.label })}
      selected={active()}
      testID={`theme-${props.option.id}`}
      class={`h-7 flex-row items-center justify-center rounded-(--radius) px-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background ${
        active() ? "bg-primary" : "bg-secondary hover:bg-secondary/80 active:bg-secondary/70"
      }`}
    >
      <Text
        class={`text-sm font-medium ${active() ? "text-primary-foreground" : "text-secondary-foreground"}`}
      >
        {props.option.label}
      </Text>
    </ButtonBase>
  );
}
