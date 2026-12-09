import { Text, View } from "nsh";
import { Switch } from "nsh/base";
import { Badge, Button, Card, CardTitle, Field, TextInput } from "../ui";
import { checkDir, dirCheck, dirInput, hfMirror, openDir, portInput, saveHfMirror, saveSettings } from "../comfy";

const CHECK_LABEL: Record<string, { text: string; tone: "neutral" | "warning" | "destructive" | "success" }> = {
  unchecked: { text: "not checked", tone: "neutral" },
  checking: { text: "checking…", tone: "neutral" },
  ok: { text: "valid ComfyUI directory", tone: "success" },
  "missing-python": { text: "python_embeded\\python.exe not found", tone: "destructive" },
  "missing-main": { text: "ComfyUI\\main.py not found", tone: "warning" },
};

export function Settings() {
  return (
    <View class="flex-1 gap-4">
      <Card>
        <CardTitle
          title="ComfyUI directory"
          trailing={<Badge tone={CHECK_LABEL[dirCheck()]?.tone ?? "neutral"}>{CHECK_LABEL[dirCheck()]?.text ?? "not checked"}</Badge>}
        />
        <View class="gap-3">
          <Field
            label="Install path"
            description="The portable folder with python_embeded and ComfyUI"
            error={
              dirCheck() === "missing-python" || dirCheck() === "missing-main"
                ? "Check the path and try again"
                : undefined
            }
          >
            <TextInput
              value={dirInput()}
              onChange={(e) => dirInput.set(e.value)}
              placeholder="D:\\Programs\\ComfyUI_windows_portable"
              accessibilityLabel="ComfyUI install path"
            />
          </Field>
          <View class="flex-row gap-2">
            <Button icon="circle-check" variant="secondary" onPress={() => void checkDir()} disabled={dirCheck() === "checking"}>
              Check
            </Button>
            <Button icon="folder-open" variant="secondary" onPress={() => void openDir()}>
              Open folder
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
  );
}
