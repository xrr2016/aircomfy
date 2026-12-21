import {
  Clipboard,
  effect,
  keymap,
  signal,
  Storage,
  Text,
  untracked,
  View,
  windowSize,
} from "nsh";
import { t } from "nsh/i18n";
import { ResizablePanel, ResizablePanelGroup, Terminal } from "nsh/base";
import type { TerminalRef } from "nsh/base";
import { IconButton } from "../ui";
import { lines, onLog } from "../comfy";

const HEIGHT_KEY = "log.height.v1";
const DEFAULT_HEIGHT = 320;
const MIN_HEIGHT = 160;
const SPACE_ABOVE = 96;
const KEYBOARD_STEP = 32;
const COPIED_MS = 1500;

const height = signal(DEFAULT_HEIGHT);
let changed = false;

function clampHeight(value: number): number {
  const max = Math.max(MIN_HEIGHT, Math.floor(windowSize().height - SPACE_ABOVE));
  return Math.round(Math.min(Math.max(value, MIN_HEIGHT), max));
}

/** The log window height in points. */
export const logHeight = () => height();

/** Restores the last height chosen by the user. */
export async function loadLogHeight() {
  const raw = await Storage.getItem(HEIGHT_KEY);
  if (!raw || changed) return;
  const saved = Number(raw);
  if (!Number.isFinite(saved)) return;
  height.set(clampHeight(saved));
}

/** Keeps the height of the log window after a resize. */
export function setLogHeight(value: number) {
  changed = true;
  const next = clampHeight(value);
  height.set(next);
  void Storage.setItem(HEIGHT_KEY, String(next));
}

export function LogView() {
  let term: TerminalRef | undefined;
  effect(() => {
    for (const line of untracked(() => lines())) term?.write(line + "\r\n");
    return onLog((text) => term?.write(text));
  });
  return (
    <Terminal
      ref={(r) => {
        term = r;
      }}
      accessibilityLabel={t("log.label")}
      class="flex-1 overflow-hidden rounded-lg border border-border bg-background px-3 py-2"
    />
  );
}

/**
 * The terminal panel, docked under the content: the content panel above it
 * shrinks while it is open. The grip above it resizes it; the chevron in its
 * top-right corner collapses it.
 */
export function TerminalPanel(props: { visible: boolean; onCollapse: () => void }) {
  keymap.bind(
    {
      "ctrl+up": () => setLogHeight(logHeight() + KEYBOARD_STEP),
      "ctrl+down": () => setLogHeight(logHeight() - KEYBOARD_STEP),
    },
    { when: "notEditing", repeat: true, overFocused: true },
  );
  const copied = signal(false);
  const copyLog = async () => {
    const text = lines().join("\n");
    const result = await Clipboard.writeText(text);
    if (result === "failed") return;
    copied.set(true);
    setTimeout(() => copied.set(false), COPIED_MS);
  };
  return (
    <ResizablePanel
      testID="log-panel"
      visible={props.visible}
      size={logHeight()}
      minSize={MIN_HEIGHT}
      onResize={(event) => setLogHeight(event.size)}
      class="overflow-hidden border-t border-border bg-card"
    >
      <View class="flex-1 flex-col px-4 pt-1 pb-4">
        <View class="h-6 flex-row items-center justify-end gap-1">
          <IconButton
            icon={copied() ? "circle-check" : "copy"}
            label={copied() ? t("log.copied") : t("log.copy")}
            onPress={() => void copyLog()}
            testID="log-copy"
          />
          <IconButton
            icon="chevron-down"
            label={t("log.hide")}
            onPress={props.onCollapse}
            testID="log-collapse"
          />
        </View>
        <LogView />
      </View>
    </ResizablePanel>
  );
}
