import {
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
import { lines, onLog } from "../comfy";

const HEIGHT_KEY = "log.height.v1";
const DEFAULT_HEIGHT = 320;
const MIN_HEIGHT = 160;
const SPACE_ABOVE = 96;
const KEYBOARD_STEP = 32;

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
 * The resizable container for the log sheet. The empty area above the log
 * dismisses the sheet, just like the sheet's own backdrop.
 */
export function LogWindow(props: {
  height: number;
  onHeightChange: (height: number) => void;
  onHeightStep: (delta: number) => void;
  onDismiss: () => void;
  resizeLabel: string;
}) {
  keymap.bind(
    {
      "ctrl+up": () => props.onHeightStep(KEYBOARD_STEP),
      "ctrl+down": () => props.onHeightStep(-KEYBOARD_STEP),
    },
    { when: "notEditing", repeat: true, overFocused: true },
  );
  return (
    <ResizablePanelGroup
      axis="vertical"
      class="w-full flex-1"
      handleClass="h-6 w-16 self-center items-center justify-center bg-transparent"
      renderHandle={(handle) => {
        const hintVisible = handle.state === "hovered" ? "opacity-100" : "opacity-0";
        return (
          <View
            style={{ pointerEvents: "none" }}
            class="relative h-6 w-16 items-center justify-center"
          >
            <View class="h-1 w-10 rounded-full bg-muted-foreground/35 transition-colors duration-150 group-hover:bg-muted-foreground/70 group-active:bg-primary motion-reduce:transition-none" />
            <View
              style={{ pointerEvents: "none" }}
              class={`absolute top-7 flex-row rounded-md border border-border bg-popover px-2 py-1 shadow-md transition-opacity duration-150 motion-reduce:transition-none ${hintVisible}`}
              accessibilityElementsHidden={true}
            >
              <Text class="text-xs text-popover-foreground">
                {t("log.resizeHint", {
                  grow: keymap.label("ctrl+up"),
                  shrink: keymap.label("ctrl+down"),
                })}
              </Text>
            </View>
          </View>
        );
      }}
      handleAccessibilityLabel={props.resizeLabel}
    >
      <ResizablePanel minSize={SPACE_ABOVE}>
        <View
          testID="log-dismiss-area"
          class="flex-1"
          onPress={props.onDismiss}
          accessible={false}
          focusable={false}
          accessibilityElementsHidden={true}
        />
      </ResizablePanel>
      <ResizablePanel
        testID="log-panel"
        size={props.height}
        minSize={MIN_HEIGHT}
        onResize={(event) => props.onHeightChange(event.size)}
        class="overflow-hidden rounded-t-xl border border-b-0 border-border bg-card shadow-2xl"
      >
        <View class="flex-1 flex-col px-4 pt-4 pb-4">
          <LogView />
        </View>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
