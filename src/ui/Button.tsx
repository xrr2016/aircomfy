import { colors } from "shadcn-nsh/theme";
import { Button as ButtonBase } from "nsh/base";
import type { JSX } from "nsh";
import { Text } from "nsh";
import { Icon } from "./icons";
import type { IconName } from "./icons";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger" | "bar";
type Size = "sm" | "md" | "mini";

const VARIANT_CLASSES: Record<Variant, { root: string; label: string; tint: () => string }> = {
  primary: {
    root: "bg-primary hover:bg-primary/90 active:bg-primary/80",
    label: "text-primary-foreground",
    tint: () => colors.primaryForeground,
  },
  secondary: {
    root: "bg-secondary hover:bg-secondary/80 active:bg-secondary/70",
    label: "text-secondary-foreground",
    tint: () => colors.secondaryForeground,
  },
  ghost: {
    root: "bg-transparent hover:bg-muted active:bg-muted/70",
    label: "text-foreground",
    tint: () => colors.foreground,
  },
  bar: {
    root: "bg-transparent hover:bg-foreground/10 active:bg-foreground/15 selected:bg-foreground/10",
    label: "text-foreground",
    tint: () => colors.foreground,
  },
  outline: {
    root: "bg-transparent border border-border hover:bg-muted active:bg-muted/70",
    label: "text-foreground",
    tint: () => colors.foreground,
  },
  danger: {
    root: "bg-destructive hover:bg-destructive/90 active:bg-destructive/80",
    label: "text-white",
    tint: () => "#ffffff",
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
  textSize?: "xs" | "sm";
  icon?: IconName;
  onPress?: () => void;
  disabled?: boolean;
  selected?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  tooltip?: JSX.Element;
  children?: string;
  class?: string;
}) {
  const v = VARIANT_CLASSES[props.variant ?? "secondary"];
  return (
    <ButtonBase
      onPress={props.onPress}
      disabled={props.disabled}
      selected={props.selected}
      accessibilityLabel={props.accessibilityLabel}
      testID={props.testID}
      tooltip={props.tooltip}
      class={`flex-row items-center justify-center rounded-(--radius) transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:opacity-40 disabled:hover:bg-transparent ${v.root} ${SIZE_CLASSES[props.size ?? "md"]} ${props.class ?? ""}`}
    >
      {props.icon && (
        <Icon
          name={props.icon}
          size={props.size === "mini" ? 12 : props.size === "sm" ? 14 : 16}
          tint={v.tint()}
        />
      )}
      {props.children && (
        <Text class={`${props.textSize === "xs" || props.size === "mini" ? "text-xs" : "text-sm"} font-medium ${v.label}`}>{props.children}</Text>
      )}
    </ButtonBase>
  );
}

export function IconButton(props: {
  icon: IconName;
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
      class="size-7 shrink-0 items-center justify-center rounded-(--radius) transition-colors duration-150 hover:bg-muted active:bg-muted/70 selected:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon name={props.icon} size={14} tint={colors.foreground} />
    </ButtonBase>
  );
}

/** A card-sized control with rich content: a semantic button with the app's card look. */
export function CardButton(props: {
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  class?: string;
  children?: JSX.Element;
}) {
  return (
    <ButtonBase
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityLabel={props.accessibilityLabel}
      testID={props.testID}
      class={`flex-col items-stretch overflow-hidden rounded-xl border border-border bg-card transition-colors duration-150 hover:bg-muted/30 active:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:opacity-40 ${props.class ?? ""}`}
    >
      {props.children}
    </ButtonBase>
  );
}
