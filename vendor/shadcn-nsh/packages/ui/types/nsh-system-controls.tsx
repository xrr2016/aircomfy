// What `nsh-system-controls` draws on the platforms without its controls: nothing. The module
// itself shows nothing on macOS, Windows, Linux and the web (its README: "it takes no room and
// shows nothing"), and this repository draws the `system-*` components' fallbacks there.
//
// Both this repository (`apps/website/demos/nsh.json`, `apps/gallery/tests/nsh.json`) and apps
// installing a `system-*` item via `shadcn-nsh add` (copied to `lib/ui/nsh-system-controls.tsx`
// and aliased for targets outside `nsh.json`'s `dependencies["nsh-system-controls"].targets`) use
// this stand-in so desktop, web and headless tests reuse the prebuilt NSH runtime instead of
// compiling Rust, while iOS/Android builds link the real `nsh-system-controls` crate.
import type { JSX } from "nsh";

/** Renders nothing: the platform has no such control. */
export function Switch(): JSX.Element | null {
  return null;
}

/** Renders nothing: the platform has no such control. */
export function SegmentedControl(): JSX.Element | null {
  return null;
}

/** Renders nothing: the platform has no such control. */
export function DateTimePicker(): JSX.Element | null {
  return null;
}
