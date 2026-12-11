import { effect, List, signal, Text, View } from "nsh";
import { AlertDialog } from "nsh/base";
import { Button, Empty, KubaiIcon, Spinner, TextInput } from "../ui";
import {
  deleteNode,
  formatBytes,
  importNodeZip,
  installNodeFromUrl,
  openDir,
  nodeError,
  nodeWorkLabel,
  nodeWorking,
  nodes,
  nodesRoot,
  nodesScanning,
  scanNodes,
} from "../comfy";
import type { Node, NodeSource } from "../comfy";

export function Nodes(props: { active: () => boolean }) {
  const repo = signal("");
  effect(() => {
    if (props.active()) void scanNodes();
  });

  const install = async () => {
    const value = repo().trim();
    if (!value || nodeWorking()) return;
    if (await installNodeFromUrl(value)) repo.set("");
  };

  const remove = async (node: Node) => {
    const result = await AlertDialog.show({
      title: `Delete ${node.name}?`,
      description: "Removes the node folder from custom_nodes. Python dependencies stay installed.",
      actions: [
        { label: "Cancel", id: "cancel", role: "cancel" },
        { label: "Delete", id: "delete", role: "destructive" },
      ],
    });
    if (result.action !== "delete") return;
    await deleteNode(node.name);
  };

  return (
    <View class="flex-1 gap-4">
      <View class="flex-row items-center gap-2">
        <Button
          icon="import"
          variant="secondary"
          onPress={() => void importNodeZip()}
          disabled={nodeWorking()}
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
          disabled={!repo().trim() || nodeWorking()}
        >
          Install
        </Button>
        <Button
          icon="sync"
          variant="secondary"
          onPress={() => void scanNodes()}
          disabled={nodesScanning() || nodeWorking()}
        >
          Rescan
        </Button>
        <Button
          icon="folder-open"
          variant="ghost"
          onPress={() => void openDir(nodesRoot())}
        >
          Open folder
        </Button>
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {`${nodes().length} ${nodes().length === 1 ? "node" : "nodes"}`}
        </Text>
      </View>
      {nodeError() ? (
        <View class="rounded-(--radius) border border-destructive/40 bg-destructive/10 p-3">
          <Text class="text-sm text-destructive">{nodeError()}</Text>
        </View>
      ) : null}
      {nodeWorking() && <Spinner label={nodeWorkLabel()} />}
      {!nodeWorking() && nodesScanning() && <Spinner label="Scanning nodes…" />}
      {!nodeWorking() && !nodesScanning() && nodes().length === 0 && !nodeError() && (
        <Empty icon="plug" title="No nodes" />
      )}
      <List
        class="flex-1"
        each={nodes()}
        keyExtractor={(node) => node.name}
        estimatedItemSize={64}
        contentClass="gap-3"
        children={(node) => (
          <NodeRow node={node} busy={() => nodeWorking()} onDelete={(item) => void remove(item)} />
        )}
      />
    </View>
  );
}

function sourceLabel(source: NodeSource) {
  if (source === "github") return "GitHub";
  if (source === "zip") return "ZIP";
  if (source === "git") return "Git";
  return "Local";
}

function NodeRow(props: {
  node: () => Node;
  busy: () => boolean;
  onDelete: (node: Node) => void;
}) {
  return (
    <View class="flex-row items-center gap-3 rounded-xl border border-border bg-card p-3">
      <KubaiIcon name="plug" size={18} />
      <View class="flex-1 gap-0.5">
        <Text class="text-sm text-foreground" style={{ numberOfLines: 1 }}>
          {props.node().name}
        </Text>
        <Text class="text-xs text-muted-foreground">
          {`${sourceLabel(props.node().source)} · ${props.node().fileCount} files · ${formatBytes(props.node().size)}${props.node().disabled ? " · disabled" : ""}`}
        </Text>
      </View>
      <Button
        size="sm"
        variant="danger"
        icon="trash-inverse"
        testID={`delete-${props.node().name}`}
        accessibilityLabel={`Delete ${props.node().name}`}
        disabled={props.busy()}
        onPress={() => props.onDelete(props.node())}
      >
        Delete
      </Button>
    </View>
  );
}
