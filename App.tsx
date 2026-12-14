import { effect, mount, untracked, View } from "nsh";
import { Tray, Window } from "nsh/desktop";
import { t } from "nsh/i18n";
import {
  canRestart,
  canStart,
  canStop,
  checkUpdate,
  createUpdateState,
  loadSettings,
  restart,
  start,
  status,
  stop,
  UpdateContext,
} from "./src/comfy";
import { ComfyUI } from "./src/pages/ComfyUI";
import { loadPrompts } from "./src/features/prompts";
import { loadTheme } from "./src/features/theme";
import { loadLanguage } from "./src/features/language";

const updateState = createUpdateState();

effect(() => {
  void loadSettings();
});

effect(() => {
  void loadPrompts();
  void loadTheme();
  void loadLanguage();
});

const STATUS_KEYS = {
  idle: "status.idle",
  starting: "status.starting",
  ready: "status.ready",
  stopping: "status.stopping",
  stopped: "status.stopped",
  error: "status.error",
} as const;

effect(() => {
  // The boot check reads the state's signals; untracked keeps this effect
  // from following them (and running the check again).
  void untracked(() => checkUpdate(updateState));
});

effect(() => {
  const s = status();
  Tray.set({
    tooltip: t("status.tooltip", { status: t(STATUS_KEYS[s]) }),
    menu: [
      {
        label: canStop() ? t("status.running") : t("status.start"),
        disabled: !canStart(),
        onSelect: () => void start(),
      },
      {
        label: t("status.restart"),
        disabled: !canRestart(),
        onSelect: () => restart(),
      },
      {
        label: t("status.stop"),
        disabled: !canStop(),
        onSelect: () => stop(),
      },
      { type: "separator" },
      {
        label: t("status.checkUpdates"),
        onSelect: () => void checkUpdate(updateState),
      },
      { label: t("status.quit"), role: "quit" },
    ],
  });
});

mount(() => (
  <Window
    id="main"
    title="AirComfy"
    minSize={{ width: 960, height: 720 }}
    defaultSize={{ width: 1280, height: 800 }}
    titleBar={{ style: "hidden", height: 32, controlsOffset: { x: 8, y: 4 } }}
    backdrop="window"
    restoreBounds
  >
    <UpdateContext.Provider value={updateState}>
      <ComfyUI />
    </UpdateContext.Provider>
  </Window>
));
