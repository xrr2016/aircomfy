import { appInfo, Text, View, openUrl } from "nsh";
import { t } from "nsh/i18n";
import { Icon as Glyph, type IconNode } from "shadcn-nsh";
import { colors } from "shadcn-nsh/theme";
import { Button, IconButton } from "../ui";
import {
  checkUpdate,
  downloadUpdate,
  installUpdate,
  useUpdate,
} from "../comfy";

const REPO_URL = "https://github.com/xrr2016/aircomfy";

const RING_R = 10;

/** The track, a full circle, and the progress arc from the top of the ring. */
function progressNodes(progress: number): { track: IconNode; arc: IconNode } {
  const track: IconNode = [["circle", { cx: 12, cy: 12, r: RING_R }]];
  const p = Math.min(Math.max(progress, 0), 1);
  if (p <= 0) return { track, arc: [] };
  if (p >= 1) return { track, arc: [["circle", { cx: 12, cy: 12, r: RING_R }]] };
  const a = ((p * 360 - 90) * Math.PI) / 180;
  const x = 12 + RING_R * Math.cos(a);
  const y = 12 + RING_R * Math.sin(a);
  const large = p > 0.5 ? 1 : 0;
  return {
    track,
    arc: [["path", { d: `M 12 2 A ${RING_R} ${RING_R} 0 ${large} 1 ${x.toFixed(3)} ${y.toFixed(3)}` }]],
  };
}

function ProgressRing(props: { progress: number; size?: number }) {
  const size = props.size ?? 18;
  const percent = Math.round(Math.min(Math.max(props.progress, 0), 1) * 100);
  const { track, arc } = progressNodes(props.progress);
  return (
    <View class="items-center justify-center" style={{ width: size, height: size }}>
      <Glyph icon={track} size={size} tint={colors.muted} weight={2.5} />
      {arc.length > 0 && (
        <View class="absolute inset-0">
          <Glyph icon={arc} size={size} tint={colors.primary} weight={2.5} />
        </View>
      )}
      <Text class="absolute text-[7px] font-semibold text-primary">{percent}</Text>
    </View>
  );
}

export function UpdateBar() {
  const state = useUpdate();
  const update = state.update;
  const version = appInfo().version;

  return (
    <View class="flex-row items-center gap-3">
      {state.downloading() && (
        <View class="flex-row items-center gap-2" testID="update-downloading">
          <ProgressRing progress={state.progress()} size={18} />
          <Text class="text-xs text-muted-foreground">
            {t("updater.downloading", { version: update()?.version ?? "" })}
          </Text>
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
      <IconButton
        icon="github"
        label={t("common.github")}
        onPress={() => void openUrl(REPO_URL)}
        testID="open-github"
      />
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
