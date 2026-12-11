import { effect, mount } from "nsh";
import { Tray } from "nsh/desktop";
import {
  canRestart,
  canStart,
  canStop,
  check,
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

void check();

effect(() => {
  const s = status();
  Tray.set({
    tooltip: `AirComfy — ${s}`,
    menu: [
      {
        label: canStop() ? "ComfyUI running" : "Start ComfyUI",
        disabled: !canStart(),
        onSelect: () => void start(),
      },
      {
        label: "Restart ComfyUI",
        disabled: !canRestart(),
        onSelect: () => restart(),
      },
      {
        label: "Stop ComfyUI",
        disabled: !canStop(),
        onSelect: () => stop(),
      },
      { type: "separator" },
      { label: "Quit", role: "quit" },
    ],
  });
});

mount(() => <Canvas />);
