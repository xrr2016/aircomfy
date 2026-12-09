import { Text, View } from "nsh";
import { Badge, Button, Card, CardTitle, Field, TextInput } from "../ui";
import { checkDir, dirCheck, dirInput, portInput, saveSettings } from "../comfy";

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
    </View>
  );
}
