import { effect, signal, Text, View } from "nsh";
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
    if (state.stage === "download") return `Downloading ${PACKAGE_LABELS[variant()]} portable — ${state.megaBytes} MB`;
    if (state.stage === "extract") return "Extracting…";
    return "Finishing…";
  };

  return (
    <View class="flex-1 flex-col gap-4">
      <Field label="Detected hardware">
        <Text class="text-sm text-foreground">
          {gpuDetecting()
            ? "Checking your GPU…"
            : gpuInfo()?.name || "No GPU found; the NVIDIA build also runs on CPU."}
        </Text>
      </Field>

      <Field label="Package" description="Matched to your GPU. Change it only if that is wrong.">
        <Segmented
          value={variant()}
          onChange={(value) => variant.set(value as PackageVariant)}
          items={VARIANTS}
          accessibilityLabel="Package"
        />
      </Field>

      <Field label="Install to" description="The portable folder is created inside this one.">
        <View class="flex-row items-center gap-2">
          <TextInput
            value={target()}
            onChange={(e) => target.set(e.value)}
            class="flex-1"
            accessibilityLabel="Install folder"
          />
          <Button icon="folder-open" variant="secondary" onPress={() => void chooseTarget()} disabled={busy()}>
            Choose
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
            <Badge tone="success">Installed</Badge>
            <Text class="min-w-0 flex-1 text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
              {installed() ?? ""}
            </Text>
          </View>
          <View class="flex-row items-center gap-2">
            {manager() === "done" ? (
              <Badge tone="success">ComfyUI Manager installed</Badge>
            ) : (
              <Button
                icon="download"
                variant="secondary"
                disabled={busy()}
                onPress={() => void addManager()}
                testID="install-manager"
              >
                Install ComfyUI Manager
              </Button>
            )}
            {manager() === "busy" && <Text class="text-xs text-muted-foreground">{nodeWorkLabel() || "Installing…"}</Text>}
            {manager() === "error" && (
              <Text class="text-xs text-destructive" style={{ numberOfLines: 2 }}>
                {nodeError() || "Manager install failed"}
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
          Download and install
        </Button>
      )}

      {installed() && (
        <Button variant="primary" onPress={props.onDone} testID="install-done">
          Done
        </Button>
      )}
    </View>
  );
}
