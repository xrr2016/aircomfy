import { effect, untracked } from "nsh";
import { t } from "nsh/i18n";
import { Terminal } from "nsh/base";
import type { TerminalRef } from "nsh/base";
import { lines, onLog } from "../comfy";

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
