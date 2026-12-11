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
export const upToDate = signal(false);

export async function check() {
  checking.set(true);
  upToDate.set(false);
  error.set("");
  try {
    const found = await checkForUpdate();
    console.log(found);
    update.set(found);
    upToDate.set(!found);
  } catch (e: any) {
    update.set(null);
    upToDate.set(false);
    error.set(String(e?.message ?? e));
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
