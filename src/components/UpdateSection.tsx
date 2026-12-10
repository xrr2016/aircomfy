import { Text, View } from "nsh";
import { Button, Spinner } from "../ui";
import {
  checking,
  check,
  downloading,
  install,
  progress,
  update,
  updateError,
  upToDate,
} from "../comfy";

export function UpdateSection() {
  const found = update();
  return (
    <View class="gap-3">
      <View class="flex-row items-center gap-3">
        <Button
          icon="sync"
          variant="secondary"
          onPress={() => void check()}
          disabled={checking() || downloading()}
        >
          {checking() ? "Checking…" : "Check for updates"}
        </Button>
        {checking() && <Spinner label="" />}
      </View>
      {found && (
        <View class="gap-2">
          <Text class="text-sm text-foreground">
            Version {found.version} available
          </Text>
          {found.notes && (
            <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 3 }}>
              {found.notes}
            </Text>
          )}
          {found.canInstall ? (
            <Button
              icon="download"
              variant="primary"
              onPress={() => void install()}
              disabled={checking() || downloading()}
            >
              {downloading()
                ? `Downloading… ${Math.round(progress() * 100)}%`
                : `Install ${found.version}`}
            </Button>
          ) : (
            <Text class="text-xs text-muted-foreground">
              Open the release page to download manually
            </Text>
          )}
        </View>
      )}
      {upToDate() && !found && (
        <Text class="text-sm text-muted-foreground">Already up to date</Text>
      )}
      {updateError() && (
        <Text class="text-sm text-destructive">Check failed: {updateError()}</Text>
      )}
    </View>
  );
}