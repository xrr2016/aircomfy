import { signal } from "nsh";
import {
  checkForUpdate,
  downloadUpdate,
  installAndRestart,
  type AppUpdate,
} from "nsh/updater";

export const update = signal<AppUpdate | null>(null);
export const checking = signal(false);
export const downloading = signal(false);
export const progress = signal(0);
export const error = signal("");

let lastCheck = 0;

export async function check() {
  const now = Date.now();
  if (now - lastCheck < 30_000) return;
  lastCheck = now;
  checking.set(true);
  error.set("");
  try {
    const found = await checkForUpdate();
    update.set(found);
  } catch {
    update.set(null);
  } finally {
    checking.set(false);
  }
}

export async function install() {
  const found = update();
  if (!found || downloading()) return;
  downloading.set(true);
  progress.set(0);
  error.set("");
  try {
    await downloadUpdate(({ received, total }) =>
      progress.set(total ? received / total : 0),
    );
    await installAndRestart();
  } catch (e: any) {
    error.set(String(e?.message ?? e));
  } finally {
    downloading.set(false);
  }
}