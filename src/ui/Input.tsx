import { Input } from "nsh/base";
import type { JSX } from "nsh";
import { Text, View } from "nsh";

export function Field(props: { label: string; description?: string; error?: string; children?: JSX.Element }) {
  return (
    <View class="gap-1.5">
      <Text class="text-sm font-medium text-foreground">{props.label}</Text>
      {props.children}
      {props.description && !props.error && (
        <Text class="text-xs text-muted-foreground">{props.description}</Text>
      )}
      {props.error && <Text class="text-xs text-destructive">{props.error}</Text>}
    </View>
  );
}

export function TextInput(props: {
  value: string;
  onChange?: (e: { value: string }) => void;
  onPress?: () => void;
  onSubmit?: (e: { text: string }) => void;
  onBlur?: () => void;
  readonly?: boolean;
  multiline?: boolean;
  height?: number;
  placeholder?: string;
  accessibilityLabel?: string;
  class?: string;
}) {
  return (
    <Input
      value={props.value}
      onChange={props.onChange}
      onPress={props.onPress}
      onSubmit={props.onSubmit}
      onBlur={props.onBlur}
      readonly={props.readonly}
      multiline={props.multiline}
      style={props.height ? { height: props.height } : undefined}
      placeholder={props.placeholder}
      accessibilityLabel={props.accessibilityLabel}
      class={`${props.multiline ? "min-h-40 py-2" : "h-8"} rounded-(--radius) border border-border bg-background px-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background ${props.class ?? ""}`}
    />
  );
}
