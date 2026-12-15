import { effect, mount, untracked, View } from "nsh";
import { Tray, Window } from "nsh/desktop";
import { t } from "nsh/i18n";
import {
  canRestart,
  canStart,
  canStop,
  checkUpdate,
  comfyDir,
  createUpdateState,
  loadSettings,
  restart,
  scanNodes,
  start,
  status,
  stop,
  UpdateContext,
} from "./src/comfy";
import { ComfyUI } from "./src/pages/ComfyUI";
import { loadPrompts } from "./src/features/prompts";
import { loadTheme } from "./src/features/theme";
import { loadLanguage } from "./src/features/language";
import { loadLogHeight } from "./src/components/LogView";

const updateState = createUpdateState();

effect(() => {
  // Settings carry the ComfyUI folder, so scan plugins only once it is loaded
  // (and configured) — the list is then ready before the Plugins dialog opens.
  void loadSettings().then(() => {
    if (comfyDir()) void scanNodes();
  });
});

effect(() => {
  void loadPrompts();
  void loadTheme();
  void loadLanguage();
  void loadLogHeight();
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
    minSize={{ width: 900, height: 600 }}
    defaultSize={{ width: 1200, height: 800 }}
    titleBar={{ style: "hidden", height: 32, controlsOffset: { x: 8, y: 4 } }}
    backdrop="window"
    restoreBounds
  >
    <UpdateContext.Provider value={updateState}>
      <ComfyUI />
    </UpdateContext.Provider>
  </Window>
));
