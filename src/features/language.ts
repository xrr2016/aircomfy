import { locale, Storage } from "nsh";
import { setLocale, t } from "nsh/i18n";

const KEY = "ui.language.v1";

export type AppLanguage = "zh-CN" | "en";

/** The language the app currently shows, reduced to the two the app ships. */
export function appLanguage(): AppLanguage {
  return locale().toLowerCase().startsWith("zh") ? "zh-CN" : "en";
}

export function languageOptions(): { value: AppLanguage; label: string }[] {
  return [
    { value: "zh-CN", label: t("language.zh") },
    { value: "en", label: t("language.en") },
  ];
}

export function chooseLanguage(language: AppLanguage) {
  setLocale(language);
  void Storage.setItem(KEY, language);
}

/** Applies the language saved last run; otherwise the app keeps following the system language. */
export async function loadLanguage() {
  const saved = await Storage.getItem(KEY);
  if (saved === "zh-CN" || saved === "en") setLocale(saved);
}
