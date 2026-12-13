import { appInfo, Text, View, openUrl } from "nsh";
import { Button } from "../ui";
import {
  checkUpdate,
  downloadUpdate,
  installUpdate,
  useUpdate,
} from "../comfy";

export function UpdateBar() {
  const state = useUpdate();
  const update = state.update;
  const version = appInfo().version;

  return (
    <View class="flex-row items-center gap-3">
      {state.downloading() && (
        <View class="flex-row items-center gap-2" testID="update-downloading">
          <Text class="text-xs text-muted-foreground">
            {`Downloading ${update()?.version ?? ""}`}
          </Text>
          <View class="h-1.5 w-24 overflow-hidden rounded-full">
            <View
              class="h-full rounded-full bg-primary transition-all duration-150"
              style={{ width: `${Math.round(state.progress() * 100)}%` }}
            />
          </View>
        </View>
      )}
      {state.downloaded() && (
        <Button
          size="mini"
          icon="download"
          variant="primary"
          disabled={state.installing()}
          onPress={() => void installUpdate(state)}
          testID="update-install"
        >
          {`Install ${update()?.version ?? ""}`}
        </Button>
      )}
      {state.downloadError() && (
        <View class="flex-row items-center gap-2">
          <Text class="text-xs text-destructive">{state.downloadError()}</Text>
          <Button
            icon="sync"
            size="mini"
            variant="secondary"
            onPress={() => void downloadUpdate(state)}
            testID="update-retry"
          >
            Retry
          </Button>
        </View>
      )}
      {state.error() && (
        <View class="flex-row items-center gap-2">
          <Text class="text-xs text-destructive">Check failed</Text>
          <Button
            icon="sync"
            size="mini"
            variant="secondary"
            onPress={() => void checkUpdate(state)}
            testID="update-recheck"
          >
            Retry
          </Button>
        </View>
      )}
      {!state.downloading() &&
        !state.downloaded() &&
        !state.downloadError() &&
        !state.error() &&
        update() && (
          <View class="flex-row items-center gap-2">
            <Text class="text-xs text-muted-foreground">
              {`Version ${update()?.version ?? ""} available`}
            </Text>
            {update()?.canInstall ? (
              <Button
                icon="download"
                size="sm"
                variant="secondary"
                onPress={() => void downloadUpdate(state)}
                testID="update-download"
              >
                Download
              </Button>
            ) : (
              <Button
                icon="external-link"
                size="sm"
                variant="secondary"
                onPress={() => void openUrl(update()?.url ?? "")}
                testID="update-open-page"
              >
                Open page
              </Button>
            )}
          </View>
        )}
      {version && (
        <Text class="text-xs text-muted-foreground" testID="app-version">
          {`v${version}`}
        </Text>
      )}
    </View>
  );
}
