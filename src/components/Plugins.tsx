import { effect, List, signal, Text, View } from "nsh";
import { AlertDialog } from "nsh/base";
import { Button, Empty, KubaiIcon, Spinner, TextInput } from "../ui";
import {
  deletePlugin,
  formatBytes,
  importPluginZip,
  installPluginFromUrl,
  openDir,
  pluginError,
  pluginWorkLabel,
  pluginWorking,
  plugins,
  pluginsRoot,
  pluginsScanning,
  scanPlugins,
} from "../comfy";
import type { Plugin, PluginSource } from "../comfy";

export function Plugins(props: { active: () => boolean }) {
  const repo = signal("");
  effect(() => {
    if (props.active()) void scanPlugins();
  });

  const install = async () => {
    const value = repo().trim();
    if (!value || pluginWorking()) return;
    if (await installPluginFromUrl(value)) repo.set("");
  };

  const remove = async (plugin: Plugin) => {
    const result = await AlertDialog.show({
      title: `Delete ${plugin.name}?`,
      description: "Removes the plugin folder from custom_nodes. Python dependencies stay installed.",
      actions: [
        { label: "Cancel", id: "cancel", role: "cancel" },
        { label: "Delete", id: "delete", role: "destructive" },
      ],
    });
    if (result.action !== "delete") return;
    await deletePlugin(plugin.name);
  };

  return (
    <View class="flex-1 gap-4">
      <View class="flex-row items-center gap-2">
        <Button
          icon="import"
          variant="secondary"
          onPress={() => void importPluginZip()}
          disabled={pluginWorking()}
        >
          Import ZIP
        </Button>
        <TextInput
          value={repo()}
          onChange={(event) => repo.set(event.value)}
          onSubmit={() => void install()}
          placeholder="owner/repo or GitHub URL"
          accessibilityLabel="GitHub repository"
          class="flex-1"
        />
        <Button
          icon="download"
          variant="primary"
          onPress={() => void install()}
          disabled={!repo().trim() || pluginWorking()}
        >
          Install
        </Button>
        <Button
          icon="sync"
          variant="secondary"
          onPress={() => void scanPlugins()}
          disabled={pluginsScanning() || pluginWorking()}
        >
          Rescan
        </Button>
        <Button
          icon="folder-open"
          variant="ghost"
          onPress={() => void openDir(pluginsRoot())}
        >
          Open folder
        </Button>
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {`${plugins().length} ${plugins().length === 1 ? "plugin" : "plugins"}`}
        </Text>
      </View>
      {pluginError() ? (
        <View class="rounded-(--radius) border border-destructive/40 bg-destructive/10 p-3">
          <Text class="text-sm text-destructive">{pluginError()}</Text>
        </View>
      ) : null}
      {pluginWorking() && <Spinner label={pluginWorkLabel()} />}
      {!pluginWorking() && pluginsScanning() && <Spinner label="Scanning plugins…" />}
      {!pluginWorking() && !pluginsScanning() && plugins().length === 0 && !pluginError() && (
        <Empty icon="plug" title="No plugins" />
      )}
      <List
        class="flex-1"
        each={plugins()}
        keyExtractor={(plugin) => plugin.name}
        estimatedItemSize={64}
        contentClass="gap-3"
        children={(plugin) => (
          <PluginRow plugin={plugin} busy={() => pluginWorking()} onDelete={(item) => void remove(item)} />
        )}
      />
    </View>
  );
}

function sourceLabel(source: PluginSource) {
  if (source === "github") return "GitHub";
  if (source === "zip") return "ZIP";
  if (source === "git") return "Git";
  return "Local";
}

function PluginRow(props: {
  plugin: () => Plugin;
  busy: () => boolean;
  onDelete: (plugin: Plugin) => void;
}) {
  return (
    <View class="flex-row items-center gap-3 rounded-xl border border-border bg-card p-3">
      <KubaiIcon name="plug" size={18} />
      <View class="flex-1 gap-0.5">
        <Text class="text-sm text-foreground" style={{ numberOfLines: 1 }}>
          {props.plugin().name}
        </Text>
        <Text class="text-xs text-muted-foreground">
          {`${sourceLabel(props.plugin().source)} · ${props.plugin().fileCount} files · ${formatBytes(props.plugin().size)}${props.plugin().disabled ? " · disabled" : ""}`}
        </Text>
      </View>
      <Button
        size="sm"
        variant="danger"
        icon="trash-inverse"
        testID={`delete-${props.plugin().name}`}
        accessibilityLabel={`Delete ${props.plugin().name}`}
        disabled={props.busy()}
        onPress={() => props.onDelete(props.plugin())}
      >
        Delete
      </Button>
    </View>
  );
}
