import { Button as ButtonBase } from "nsh/base";
import type { JSX } from "nsh";
import { Text } from "nsh";
import { KubaiIcon } from "./icons";
import type { KubaiName } from "./kubai";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger";
type Size = "sm" | "md" | "mini";

const VARIANT_CLASSES: Record<Variant, { root: string; label: string }> = {
  primary: {
    root: "bg-primary hover:bg-primary/90 active:bg-primary/80",
    label: "text-primary-foreground",
  },
  secondary: {
    root: "bg-secondary hover:bg-secondary/80 active:bg-secondary/70",
    label: "text-secondary-foreground",
  },
  ghost: {
    root: "bg-transparent hover:bg-muted active:bg-muted/70",
    label: "text-foreground",
  },
  outline: {
    root: "bg-transparent border border-border hover:bg-muted active:bg-muted/70",
    label: "text-foreground",
  },
  danger: {
    root: "bg-destructive hover:bg-destructive/90 active:bg-destructive/80",
    label: "text-white",
  },
};

const SIZE_CLASSES: Record<Size, string> = {
  mini: "h-5 gap-1 px-1.5",
  sm: "h-7 gap-1.5 px-2.5",
  md: "h-8 gap-2 px-3.5",
};

export function Button(props: {
  variant?: Variant;
  size?: Size;
  icon?: KubaiName;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  children?: string;
  class?: string;
}) {
  const v = VARIANT_CLASSES[props.variant ?? "secondary"];
  return (
    <ButtonBase
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityLabel={props.accessibilityLabel}
      testID={props.testID}
      class={`flex-row items-center justify-center rounded-(--radius) transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:opacity-40 disabled:hover:bg-transparent ${v.root} ${SIZE_CLASSES[props.size ?? "md"]} ${props.class ?? ""}`}
    >
      {props.icon && (
        <KubaiIcon name={props.icon} size={props.size === "mini" ? 12 : props.size === "sm" ? 14 : 16} />
      )}
      {props.children && (
        <Text class={`${props.size === "mini" ? "text-xs" : "text-sm"} font-medium ${v.label}`}>{props.children}</Text>
      )}
    </ButtonBase>
  );
}

export function IconButton(props: {
  icon: KubaiName;
  label: string;
  onPress: () => void;
  selected?: boolean;
  tooltip?: JSX.Element;
  testID?: string;
}) {
  return (
    <ButtonBase
      onPress={props.onPress}
      accessibilityLabel={props.label}
      selected={props.selected}
      tooltip={props.tooltip}
      testID={props.testID}
      class="size-4 shrink-0 items-center justify-center rounded-(--radius) transition-colors duration-150 hover:bg-muted active:bg-muted/70 selected:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      <KubaiIcon name={props.icon} size={16} />
    </ButtonBase>
  );
}
