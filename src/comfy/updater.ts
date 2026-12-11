import { context, signal, type Signal } from "nsh";
import {
  checkForUpdate,
  downloadUpdate as fetchUpdate,
  installAndRestart,
  type AppUpdate,
} from "nsh/updater";

/** The update's state, as signals: what the app's UI reads. */
export interface UpdateState {
  /** The update found, or null. */
  update: Signal<AppUpdate | null>;
  /** Whether a check is running. */
  checking: Signal<boolean>;
  /** Whether the download is running. */
  downloading: Signal<boolean>;
  /** Whether the install is running. */
  installing: Signal<boolean>;
  /** How much of the download is done, from 0 to 1. */
  progress: Signal<number>;
  /** Why the last check the user asked for failed. */
  error: Signal<string>;
  /** Why the last download failed. */
  downloadError: Signal<string>;
  /** Whether the update is downloaded and ready to install. */
  downloaded: Signal<boolean>;
}

export function createUpdateState(): UpdateState {
  return {
    update: signal<AppUpdate | null>(null),
    checking: signal(false),
    downloading: signal(false),
    installing: signal(false),
    progress: signal(0),
    error: signal(""),
    downloadError: signal(""),
    downloaded: signal(false),
  };
}

/** The update's state, from the app's root. */
export const UpdateContext = context<UpdateState>(createUpdateState());

export function useUpdate(): UpdateState {
  return UpdateContext();
}

/**
 * Looks for a newer version and downloads it. `quiet` is the app's own boot
 * check: it says nothing when it fails.
 */
export async function check(state: UpdateState, quiet = false) {
  if (state.checking()) return;
  state.checking.set(true);
  if (!quiet) state.error.set("");
  try {
    const found = await checkForUpdate();
    // A different version means what was downloaded is of no use.
    if (found?.version !== state.update()?.version) {
      state.downloaded.set(false);
      state.downloadError.set("");
    }
    state.update.set(found);
  } catch (e: any) {
    if (!quiet) state.error.set(String(e?.message ?? e));
  } finally {
    state.checking.set(false);
  }
  const found = state.update();
  if (found?.canInstall && !state.downloaded()) await download(state);
}

export async function download(state: UpdateState) {
  const found = state.update();
  if (!found || state.downloading() || state.downloaded()) return;
  state.downloading.set(true);
  state.progress.set(0);
  state.downloadError.set("");
  try {
    await fetchUpdate(({ received, total }) =>
      state.progress.set(total ? received / total : 0),
    );
    state.downloaded.set(true);
  } catch (e: any) {
    state.downloadError.set(String(e?.message ?? e));
  } finally {
    state.downloading.set(false);
  }
}

export async function install(state: UpdateState) {
  if (!state.downloaded() || state.installing()) return;
  state.installing.set(true);
  state.downloadError.set("");
  try {
    await installAndRestart();
  } catch (e: any) {
    state.downloadError.set(String(e?.message ?? e));
    state.downloaded.set(false);
  } finally {
    state.installing.set(false);
  }
}
