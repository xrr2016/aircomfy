// SystemSwitch: the system's switch on iOS and Android (`nsh-system-controls`), this library's
// `Switch` everywhere else, behind one set of props.
import { platform } from "nsh";
import {
  Switch as SystemSwitchControl,
  type SwitchProps as SystemSwitchControlProps,
} from "nsh-system-controls";

import { baseChange } from "./lib/state";
import { Switch, type SwitchProps } from "./switch";

/**
 * The props of a `SystemSwitch`: the library's {@link Switch} props, unchanged, so an app swaps
 * the import and keeps its code. `checked`, `disabled`, `accessibilityLabel`,
 * `accessibilityHint`, `accessibilityDescribedBy` and `onCheckedChange` mean the same thing
 * wherever the switch comes from. The rest only the drawn switch has, and stops at the seam:
 *
 * - `size`, `children` (the label it draws beside the track) and `invalid` — the system's switch
 *   has its own size, draws no label (put a `FieldLabel` beside it) and its own state colours;
 * - `trackClass`, `trackStyle`, `thumbClass`, `thumbStyle`, `hitSlop`, `checkedStyle`,
 *   `focusVisibleStyle`, `disabledStyle` — the system's switch is styled by the system.
 *
 * `class`, `classList`, `style` and `testID` reach the switch on every platform.
 */
export type SystemSwitchProps = SwitchProps;

/** The platforms whose switch `nsh-system-controls` draws, decided once for the module. */
const system = platform.os === "ios" || platform.os === "android";

/** A switch: the system's on iOS and Android, this library's elsewhere. */
export function SystemSwitch(props: SystemSwitchProps) {
  return system ? <SystemBranch props={props} /> : <Switch {...props} />;
}

/**
 * The system's switch, given the library's props: what the system honors passes, the rest stays
 * on this side of the seam. A part of its own, so the system's control is what this branch draws.
 */
function SystemBranch(props: { props: SystemSwitchProps }) {
  const own = props.props;
  const systemProps: SystemSwitchControlProps = {
    class: own.class,
    classList: own.classList,
    style: own.style,
    testID: own.testID,
    checked: own.checked,
    disabled: own.disabled,
    accessibilityLabel: own.accessibilityLabel ?? undefined,
    accessibilityHint: own.accessibilityHint ?? undefined,
    accessibilityDescribedBy: own.accessibilityDescribedBy ?? undefined,
    onChange: (event) => own.onCheckedChange?.(event.checked, baseChange()),
  };
  return <SystemSwitchControl {...systemProps} />;
}
