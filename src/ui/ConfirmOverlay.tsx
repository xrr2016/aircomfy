import { Dialog } from "nsh/base";
import { Text, View } from "nsh";
import { t } from "nsh/i18n";
import type { JSX } from "nsh";
import { Button } from "./Button";

/** A modal confirm over the panel: an alert dialog so focus, Escape and focus return are native. */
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
    <Dialog
      open
      role="alertdialog"
      animation="fade"
      accessibilityLabel={props.title}
      accessibilityDescription={props.description}
      closeOnEscape={!props.busy}
      closeOnBackdropPress={!props.busy}
      onOpenChange={(e) => {
        if (!e.open && !props.busy) props.onCancel();
      }}
      backdropClass="bg-black/40"
      class="m-auto w-100 max-w-[92%] flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-2xl"
    >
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
    </Dialog>
  );
}
