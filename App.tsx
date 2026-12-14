import { effect, mount, untracked, View } from "nsh";
import { Tray, Window } from "nsh/desktop";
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

const updateState = createUpdateState();

effect(() => {
  void loadSettings();
});

effect(() => {
  void loadPrompts();
  void loadTheme();
});

effect(() => {
  // The boot check reads the state's signals; untracked keeps this effect
  // from following them (and running the check again).
  void untracked(() => checkUpdate(updateState));
});

effect(() => {
  const s = status();
  Tray.set({
    tooltip: `AirComfy — ${s}`,
    menu: [
      {
        label: canStop() ? "Running" : "Start",
        disabled: !canStart(),
        onSelect: () => void start(),
      },
      {
        label: "Restart",
        disabled: !canRestart(),
        onSelect: () => restart(),
      },
      {
        label: "Stop",
        disabled: !canStop(),
        onSelect: () => stop(),
      },
      { type: "separator" },
      {
        label: "Check for updates",
        onSelect: () => void checkUpdate(updateState),
      },
      { label: "Quit", role: "quit" },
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
