import { effect, mount } from "nsh";
import { Tray } from "nsh/desktop";
import {
  canRestart,
  canStart,
  canStop,
  loadSettings,
  restart,
  start,
  status,
  stop,
} from "./src/comfy";
import { Canvas } from "./src/pages/Canvas";

effect(() => {
  void loadSettings();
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
      { label: "Quit", role: "quit" },
    ],
  });
});

mount(Canvas);
