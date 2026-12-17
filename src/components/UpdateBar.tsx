import { appInfo, Text, View, openUrl } from "nsh";
import { t } from "nsh/i18n";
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
            {t("updater.downloading", { version: update()?.version ?? "" })}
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
          {t("updater.install", { version: update()?.version ?? "" })}
        </Button>
      )}
      {state.downloadError() && (
        <View class="flex-row items-center gap-2">
          <Text class="text-xs text-destructive">{state.downloadError()}</Text>
          <Button
            icon="sync"
            size="mini"
            variant="bar"
            onPress={() => void downloadUpdate(state)}
            testID="update-retry"
          >
            {t("updater.retry")}
          </Button>
        </View>
      )}
      {state.error() && (
        <Button
          icon="sync"
          size="mini"
          variant="bar"
          onPress={() => void checkUpdate(state)}
          testID="update-recheck"
        >
          {t("updater.retry")}
        </Button>
      )}
      {!state.downloading() &&
        !state.downloaded() &&
        !state.downloadError() &&
        !state.error() &&
        update() && (
          <View class="flex-row items-center gap-2">
            <Text class="text-xs text-muted-foreground">
              {t("updater.available", { version: update()?.version ?? "" })}
            </Text>
            {update()?.canInstall ? (
              <Button
                icon="download"
                size="sm"
                variant="bar"
                onPress={() => void downloadUpdate(state)}
                testID="update-download"
              >
                {t("common.download")}
              </Button>
            ) : (
              <Button
                icon="external-link"
                size="sm"
                variant="bar"
                onPress={() => void openUrl(update()?.url ?? "")}
                testID="update-open-page"
              >
                {t("updater.openPage")}
              </Button>
            )}
          </View>
        )}
      {version && (
        <View
          onPress={(e) => {
            if (e.clickCount >= 2) void checkUpdate(state);
          }}
          testID="app-version"
        >
          <Text class="text-xs text-muted-foreground">{`v${version}`}</Text>
        </View>
      )}
    </View>
  );
}
