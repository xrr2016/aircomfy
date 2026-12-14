import { Scroll, Text, View } from "nsh";
import { Button as ButtonBase, Switch } from "nsh/base";
import { Badge, Button, Card, CardTitle, Field, TextInput } from "../ui";
import { chooseTheme, THEME_OPTIONS, themeId } from "../features/theme";
import type { ThemeOption } from "../features/theme";
import {
  checkDir,
  chooseComfyDir,
  dirCheck,
  dirInput,
  hfMirror,
  normalizeProxyUrl,
  openDir,
  portInput,
  proxyEnabled,
  proxyInput,
  resetComfyDir,
  saveHfMirror,
  saveProxyAddress,
  saveProxyEnabled,
  saveSettings,
} from "../comfy";

const CHECK_LABEL: Record<string, { text: string; tone: "neutral" | "warning" | "destructive" | "success" }> = {
  unchecked: { text: "not checked", tone: "neutral" },
  checking: { text: "checking…", tone: "neutral" },
  ok: { text: "valid ComfyUI directory", tone: "success" },
  "missing-dir": { text: "choose a ComfyUI folder", tone: "neutral" },
  unavailable: { text: "directory unavailable", tone: "destructive" },
  "missing-python": { text: "python_embeded\\python.exe not found", tone: "destructive" },
  "missing-main": { text: "ComfyUI\\main.py not found", tone: "warning" },
};

function proxyError() {
  const value = proxyInput().trim();
  if (normalizeProxyUrl(value) === null) return "Use http://host:port";
  if (proxyEnabled() && !value) return "Enter a proxy address";
  return undefined;
}

export function Settings() {
  return (
    <Scroll class="flex-1" contentInset={{ bottom: 16 }}>
      <View class="gap-4">
        <Card>
          <CardTitle
            title="ComfyUI directory"
            trailing={<Badge tone={CHECK_LABEL[dirCheck()]?.tone ?? "neutral"}>{CHECK_LABEL[dirCheck()]?.text ?? "not checked"}</Badge>}
          />
          <View class="gap-3">
            <Field
              label="Install path"
              description="Click to choose the portable ComfyUI folder"
              error={
                dirCheck() === "ok" || dirCheck() === "unchecked" || dirCheck() === "checking"
                  ? undefined
                  : "Choose a valid ComfyUI folder"
              }
            >
              <TextInput
                value={dirInput()}
                readonly
                onPress={() => void chooseComfyDir()}
                placeholder="Select ComfyUI folder"
                accessibilityLabel="ComfyUI install path"
              />
            </Field>
            <View class="flex-row gap-2">
              <Button icon="circle-check" variant="secondary" onPress={() => void checkDir()} disabled={dirCheck() === "checking"}>
                Check
              </Button>
              <Button icon="folder-open" variant="secondary" onPress={() => void openDir()} disabled={!dirInput().trim()}>
                Open folder
              </Button>
              <Button
                icon="reset"
                variant="secondary"
                onPress={() => void resetComfyDir()}
                disabled={!dirInput().trim()}
                testID="settings-reset-dir"
              >
                Reset
              </Button>
              <Button icon="save" variant="primary" onPress={() => void saveSettings()} disabled={dirCheck() !== "ok"}>
                Save
              </Button>
            </View>
            <Text class="text-xs text-muted-foreground">Saving applies the path and port to the next Start.</Text>
          </View>
        </Card>
        <Card>
          <CardTitle title="Server" />
          <Field label="Port" description="ComfyUI listens on 127.0.0.1">
            <TextInput
              value={portInput()}
              onChange={(e) => portInput.set(e.value.replace(/[^0-9]/g, ""))}
              accessibilityLabel="Server port"
              class="w-28"
            />
          </Field>
        </Card>
        <Card>
          <CardTitle title="Theme" />
          <View class="gap-2">
            <View class="flex-row flex-wrap gap-2">
              {THEME_OPTIONS.map((option) => (
                <ThemePill option={option} />
              ))}
            </View>
            <Text class="text-xs text-muted-foreground">Switches the look while the app runs.</Text>
          </View>
        </Card>
        <Card>
          <CardTitle title="Network proxy" />
          <View class="gap-3">
            <Switch
              checked={proxyEnabled()}
              onChange={({ checked }) => void saveProxyEnabled(checked)}
              accessibilityLabel="Enable proxy"
              class="flex-row items-center gap-3"
              trackClass="w-11 rounded-full bg-muted p-0.5 transition-colors checked:bg-primary"
              thumbClass="size-5 rounded-full bg-background shadow-sm transition-transform checked:translate-x-5"
            >
              <Text class="text-sm text-foreground">Enabled</Text>
            </Switch>
            <Field
              label="Address"
              description="Takes effect on the next Start or plugin install."
              error={proxyError()}
            >
              <TextInput
                value={proxyInput()}
                onChange={(e) => void saveProxyAddress(e.value)}
                placeholder="http://127.0.0.1:7890"
                accessibilityLabel="Proxy address"
              />
            </Field>
          </View>
        </Card>
        <Card>
          <CardTitle title="Model downloads" />
          <View class="gap-2">
            <Switch
              checked={hfMirror()}
              onChange={({ checked }) => void saveHfMirror(checked)}
              class="flex-row items-center gap-3"
              trackClass="w-11 rounded-full bg-muted p-0.5 transition-colors checked:bg-primary"
              thumbClass="size-5 rounded-full bg-background shadow-sm transition-transform checked:translate-x-5"
            >
              <Text class="text-sm text-foreground">Hugging Face mirror</Text>
            </Switch>
            <Text class="text-xs text-muted-foreground">
              Sets HF_ENDPOINT to hf-mirror.com when ComfyUI starts, for when Hugging Face is unreachable.
            </Text>
          </View>
        </Card>
      </View>
    </Scroll>
  );
}

/** A theme option: its look follows `themeId` reactively, so switching the
 *  active pill updates in place (ui `Button` reads its variant only once). */
function ThemePill(props: { option: ThemeOption }) {
  const active = () => themeId() === props.option.id;
  return (
    <ButtonBase
      onPress={() => chooseTheme(props.option.id)}
      accessibilityLabel={`Theme ${props.option.label}`}
      testID={`theme-${props.option.id}`}
      class={`h-7 flex-row items-center justify-center rounded-(--radius) px-2.5 transition-colors ${
        active() ? "bg-primary" : "bg-secondary hover:bg-secondary/80 active:bg-secondary/70"
      }`}
    >
      <Text
        class={`text-sm font-medium ${active() ? "text-primary-foreground" : "text-secondary-foreground"}`}
      >
        {props.option.label}
      </Text>
    </ButtonBase>
  );
}
