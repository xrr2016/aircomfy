import { signal } from "nsh";
import { Storage } from "nsh";
import { selectTheme, type AppTheme } from "shadcn-nsh/theme";
import { ALL_THEMES } from "shadcn-nsh/themes";

const KEY = "ui.theme.v1";

export type ThemeOption = { id: string; label: string; theme: AppTheme | null };

export const THEME_OPTIONS: ThemeOption[] = [
  { id: "aircomfy", label: "AirComfy", theme: null },
  ...ALL_THEMES.map((t) => ({ id: t.id, label: THEME_LABELS[t.id] ?? t.id, theme: t })),
];

const THEME_LABELS: Record<string, string> = {
  "nsh-gallery": "NSH Gallery",
  shadcn: "shadcn",
  "solid-glass": "Solid Glass",
  apple: "Apple",
  material: "Material 3",
  winui: "Fluent 2",
};

export const themeId = signal<string>("aircomfy");

/** Applies the theme saved last run; safe to call once at startup. */
export async function loadTheme() {
  const raw = await Storage.getItem(KEY);
  const option = THEME_OPTIONS.find((t) => t.id === raw);
  apply(option ?? THEME_OPTIONS[0]);
}

export function chooseTheme(id: string) {
  const option = THEME_OPTIONS.find((t) => t.id === id) ?? THEME_OPTIONS[0];
  apply(option);
  void Storage.setItem(KEY, option.id);
}

function apply(option: ThemeOption) {
  selectTheme(option.theme);
  themeId.set(option.id);
}
