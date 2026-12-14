import { Text, View } from "nsh";
import { t } from "nsh/i18n";
import { Button } from "./Button";
import type { JSX } from "nsh";

/** An in-app confirm sheet over the panel: the native alert paints every
 * button in the destructive color on Windows, so the app draws its own. */
export function ConfirmOverlay(props: {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}): JSX.Element {
  return (
    <View
      class="absolute inset-0 items-center justify-center"
      style={{ zIndex: 2 }}
      accessibilityLabel={t("common.confirmDelete")}
    >
      <View class="absolute inset-0 bg-black/40" />
      <View class="w-100 flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-2xl">
        <View class="gap-1.5">
          <Text class="text-base font-semibold text-foreground">{props.title}</Text>
          {props.description ? (
            <Text class="text-sm text-muted-foreground">{props.description}</Text>
          ) : null}
        </View>
        <View class="mt-1 flex-row justify-end gap-2">
          <Button variant="outline" onPress={props.onCancel} disabled={props.busy} testID="cancel-delete">
            {props.cancelLabel ?? t("common.cancel")}
          </Button>
          <Button
            variant="danger"
            onPress={props.onConfirm}
            disabled={props.busy}
            testID="confirm-delete"
          >
            {props.confirmLabel ?? t("common.delete")}
          </Button>
        </View>
      </View>
    </View>
  );
}
