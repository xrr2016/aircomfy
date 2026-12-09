import { effect, mount, signal } from "nsh";
import { Menu, Tray, GlobalShortcut } from "nsh/desktop";
import { Shell } from "./src/components/Shell";
import type { TabId } from "./src/components/Shell";
import { canStart, canStop, loadSettings, start, status, stop } from "./src/comfy";

const tab = signal<TabId>("dashboard");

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
  void (async () => {
    const ok = await GlobalShortcut.register("mod+shift+c", () => {
      tab.set(tab() === "web" ? "dashboard" : "web");
    });
    if (ok) console.log("[shortcut] mod+shift+c registered");
  })();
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
        { label: "Dashboard", onSelect: () => tab.set("dashboard") },
        { label: "Web", onSelect: () => tab.set("web") },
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

mount(() => <Shell tab={tab} />);
