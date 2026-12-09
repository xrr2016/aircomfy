import { Badge } from "../ui";
import { canStop, status } from "../comfy";

export function StatusBadge() {
  return (
    <Badge
      tone={
        status() === "ready"
          ? "success"
          : status() === "starting" || status() === "stopping"
            ? "warning"
            : status() === "error"
              ? "destructive"
              : "neutral"
      }
    >
      {canStop() ? status() : "off"}
    </Badge>
  );
}
