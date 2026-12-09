import { effect, mount, signal } from "nsh";
import { Menu, Tray } from "nsh/desktop";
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
import type { TabId } from "./src/components/Root";
import { Root } from "./src/components/Root";

const tab = signal<TabId>("comfyui");

effect(() => {
  void loadSettings();
});

effect(() => {
  const s = status();
  Tray.set({
    tooltip: `AirComfy — ${s}`,
    menu: [
      {
        label: canStart() ? "Start ComfyUI" : "ComfyUI running",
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

effect(() => {
  Menu.setApplicationMenu([
    {
      label: "File",
      submenu: [
        {
          label: "Start ComfyUI",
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
    },
    {
      label: "View",
      submenu: [
        { label: "ComfyUI", onSelect: () => tab.set("comfyui") },
        { label: "Models", onSelect: () => tab.set("models") },
        { label: "Settings", onSelect: () => tab.set("settings") },
      ],
    },
    {
      label: "Edit",
      submenu: [{ role: "copy" }, { role: "paste" }],
    },
  ]);
});

mount(() => <Root tab={tab} />);
