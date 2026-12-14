import { effect, signal, Text, View } from "nsh";
import { t } from "nsh/i18n";
import { Badge, Button, Field, Segmented, Spinner, TextInput } from "../ui";
import {
  checkDir,
  detectGpu,
  dirInput,
  gpuDetecting,
  gpuInfo,
  installComfyUI,
  installError,
  installNodeFromUrl,
  installState,
  nodeError,
  nodeWorkLabel,
  nodeWorking,
  PACKAGE_LABELS,
  pickFolder,
  saveSettings,
} from "../comfy";
import type { PackageVariant } from "../comfy";

const VARIANTS: readonly { value: PackageVariant; label: string }[] = [
  { value: "nvidia", label: "NVIDIA" },
  { value: "nvidia-cu126", label: "CUDA 12.6" },
  { value: "amd", label: "AMD" },
  { value: "intel", label: "Intel" },
];

export function InstallComfyUI(props: { onDone: () => void }) {
  const variant = signal<PackageVariant>("nvidia");
  const target = signal("");
  const installing = signal(false);
  const error = signal("");
  const installed = signal<string | null>(null);
  const manager = signal<"idle" | "busy" | "done" | "error">("idle");

  effect(() => {
    void (async () => {
      const info = await detectGpu();
      if (!info) return;
      variant.set(info.variant);
      target.set(`${info.userProfile}\\ComfyUI`);
    })();
  });

  const busy = () => installing() || manager() === "busy";

  async function chooseTarget() {
    const chosen = await pickFolder();
    if (chosen) target.set(chosen);
  }

  async function start() {
    const dir = target().trim();
    if (!dir || installing()) return;
    installing.set(true);
    error.set("");
    try {
      const comfyDir = await installComfyUI(variant(), dir);
      dirInput.set(comfyDir);
      await saveSettings();
      await checkDir(comfyDir);
      installed.set(comfyDir);
    } catch (e) {
      error.set(e instanceof Error ? e.message : String(e));
    } finally {
      installing.set(false);
    }
  }

  async function addManager() {
    if (manager() === "busy") return;
    manager.set("busy");
    const ok = await installNodeFromUrl("ltdrdata/ComfyUI-Manager");
    manager.set(ok ? "done" : "error");
  }

  const stageText = () => {
    const state = installState();
    if (!state) return "";
    if (state.stage === "download") {
      return t("installer.downloading", {
        package: PACKAGE_LABELS[variant()],
        size: state.megaBytes,
      });
    }
    if (state.stage === "extract") return t("installer.extracting");
    return t("installer.finishing");
  };

  return (
    <View class="flex-1 flex-col gap-4">
      <Field label={t("installer.hardware")}>
        <Text class="text-sm text-foreground">
          {gpuDetecting()
            ? t("installer.checkingGpu")
            : gpuInfo()?.name || t("installer.noGpu")}
        </Text>
      </Field>

      <Field label={t("installer.package")} description={t("installer.packageDescription")}>
        <Segmented
          value={variant()}
          onChange={(value) => variant.set(value as PackageVariant)}
          items={VARIANTS}
          accessibilityLabel={t("installer.package")}
        />
      </Field>

      <Field label={t("installer.installTo")} description={t("installer.installToDescription")}>
        <View class="flex-row items-center gap-2">
          <TextInput
            value={target()}
            onChange={(e) => target.set(e.value)}
            class="flex-1"
            accessibilityLabel={t("installer.installFolderA11y")}
          />
          <Button icon="folder-open" variant="secondary" onPress={() => void chooseTarget()} disabled={busy()}>
            {t("common.choose")}
          </Button>
        </View>
      </Field>

      {installState() && (
        <View class="flex-row items-center gap-2">
          <Spinner label={stageText()} />
        </View>
      )}
      {error() ? <Text class="text-sm text-destructive">{error()}</Text> : null}

      {installed() ? (
        <View class="flex-col gap-3 rounded-xl border border-success/40 bg-success/5 p-4">
          <View class="flex-row items-center gap-2">
            <Badge tone="success">{t("installer.installed")}</Badge>
            <Text class="min-w-0 flex-1 text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
              {installed() ?? ""}
            </Text>
          </View>
          <View class="flex-row items-center gap-2">
            {manager() === "done" ? (
              <Badge tone="success">{t("installer.managerInstalled")}</Badge>
            ) : (
              <Button
                icon="download"
                variant="secondary"
                disabled={busy()}
                onPress={() => void addManager()}
                testID="install-manager"
              >
                {t("installer.installManager")}
              </Button>
            )}
            {manager() === "busy" && <Text class="text-xs text-muted-foreground">{nodeWorkLabel() || t("installer.installing")}</Text>}
            {manager() === "error" && (
              <Text class="text-xs text-destructive" style={{ numberOfLines: 2 }}>
                {nodeError() || t("installer.managerFailed")}
              </Text>
            )}
          </View>
        </View>
      ) : (
        <Button
          icon="download"
          variant="primary"
          disabled={installing() || !target().trim()}
          onPress={() => void start()}
          testID="install-comfyui"
        >
          {t("installer.downloadAndInstall")}
        </Button>
      )}

      {installed() && (
        <Button variant="primary" onPress={props.onDone} testID="install-done">
          {t("installer.done")}
        </Button>
      )}
    </View>
  );
}
