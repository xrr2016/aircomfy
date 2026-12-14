import { effect, List, signal, Text, View } from "nsh";
import type { ListRef } from "nsh";
import { Button, ConfirmOverlay, Empty, Icon, Spinner, TextInput } from "../ui";
import {
  checkNodeUpdate,
  deleteNode,
  formatBytes,
  importNodeZip,
  installMissingNodes,
  installNodeFromUrl,
  openDir,
  nodeError,
  nodeWorkLabel,
  nodeWorking,
  nodes,
  nodesRoot,
  nodesScanning,
  scanNodes,
  updateNode,
} from "../comfy";
import type { Node, NodeSource, NodeUpdateResult } from "../comfy";

export function Plugins(props: { active: () => boolean }) {
  const repo = signal("");
  const checks = signal<Record<string, NodeUpdateResult>>({});
  const checking = signal<string | null>(null);
  const updatingAll = signal(false);
  const summary = signal("");
  const pending = signal<string | null>(null);
  const setPending = (name: string | null) => pending.set(name);
  const highlight = signal<string | null>(null);
  let listRef: ListRef | null = null;
  let highlightTimer: ReturnType<typeof setTimeout> | null = null;

  // "A node named X already exists." — scroll that row into view and flash its
  // border green so the user sees the duplicate instead of hunting for it.
  effect(() => {
    const match = /A node named (.+?) already exists\./.exec(nodeError());
    if (!match) return;
    const name = match[1].toLowerCase();
    const index = nodes().findIndex((node) => node.name.toLowerCase() === name);
    if (index < 0) return;
    listRef?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
    highlight.set(nodes()[index].name);
    if (highlightTimer) clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => highlight.set(null), 4000);
  });
  effect(() => {
    if (props.active()) void scanNodes();
  });

  const setCheck = (name: string, result: NodeUpdateResult) =>
    checks.update((current) => ({ ...current, [name]: result }));
  const busy = () => nodeWorking() || checking() !== null || updatingAll();

  const install = async () => {
    const value = repo().trim();
    if (!value || nodeWorking()) return;
    if (await installNodeFromUrl(value)) repo.set("");
  };

  const installMissing = async () => {
    if (busy()) return;
    summary.set("");
    const report = await installMissingNodes();
    if (!report) return;
    if (report.workflows === 0) {
      summary.set("No workflows to check");
    } else if (report.missing.length === 0) {
      summary.set(`No missing nodes in ${report.workflows} workflow${report.workflows === 1 ? "" : "s"}`);
    } else {
      const parts = [
        `Installed ${report.installed.length}`,
        report.failed.length ? `${report.failed.length} failed` : "",
        report.unknown.length ? `${report.unknown.length} unknown` : "",
      ].filter(Boolean);
      summary.set(`${parts.join(" · ")} · restart ComfyUI to load them`);
    }
  };

  const checkOne = async (name: string) => {
    if (busy()) return;
    checking.set(name);
    summary.set("");
    try {
      setCheck(name, await checkNodeUpdate(name));
    } finally {
      checking.set(null);
    }
  };

  const updateOne = async (name: string) => {
    if (busy()) return;
    checking.set(name);
    summary.set("");
    try {
      setCheck(name, await updateNode(name));
    } finally {
      checking.set(null);
    }
  };

  const updateAll = async () => {
    if (busy()) return;
    updatingAll.set(true);
    summary.set("");
    let updated = 0;
    let current = 0;
    let notGit = 0;
    let failed = 0;
    try {
      for (const node of nodes()) {
        checking.set(node.name);
        try {
          const result = await updateNode(node.name);
          setCheck(node.name, result);
          if (result.state === "updated") updated++;
          else if (result.state === "up-to-date") current++;
          else if (result.state === "not-git") notGit++;
          else failed++;
        } catch {
          failed++;
        } finally {
          checking.set(null);
        }
      }
      summary.set(
        `Updated ${updated} · ${current} up to date${notGit ? ` · ${notGit} not git` : ""}${failed ? ` · ${failed} failed` : ""}`,
      );
    } finally {
      updatingAll.set(false);
    }
  };

  const remove = async (node: Node) => {
    setPending(node.name);
  };

  return (
    <View class="flex-1 gap-4">
      <View class="flex-col gap-2">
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
            class="w-64 shrink-0"
          />
          <Button
            icon="download"
            variant="primary"
            onPress={() => void install()}
            disabled={!repo().trim() || nodeWorking()}
          >
            Install
          </Button>
          <View class="flex-1" />
        </View>
        <View class="flex-row items-center gap-2">
          <Text class="shrink-0 text-xs text-muted-foreground">
            {`${nodes().length} ${nodes().length === 1 ? "plugin" : "plugins"}`}
          </Text>
          <Button
            icon="sync"
            variant="secondary"
            onPress={() => void updateAll()}
            disabled={busy() || nodes().length === 0}
          >
            {updatingAll() ? "Updating…" : "Update all"}
          </Button>
          <Button
            icon="download"
            variant="secondary"
            onPress={() => void installMissing()}
            disabled={busy()}
          >
            Install missing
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
        </View>
      </View>
      {nodeError() ? (
        <View class="rounded-(--radius) border border-destructive/40 bg-destructive/10 p-3">
          <Text class="text-sm text-destructive">{nodeError()}</Text>
        </View>
      ) : null}
      {summary() ? <Text class="px-1 text-xs text-muted-foreground">{summary()}</Text> : null}
      {nodeWorking() && <Spinner label={nodeWorkLabel()} />}
      {!nodeWorking() && nodesScanning() && <Spinner label="Scanning plugins…" />}
      {!nodeWorking() && !nodesScanning() && nodes().length === 0 && !nodeError() && (
        <Empty icon="plug" title="No plugins" />
      )}
      <List
        ref={(r) => (listRef = r)}
        class="flex-1"
        each={nodes()}
        keyExtractor={(node) => node.name}
        estimatedItemSize={64}
        contentClass="gap-3"
        children={(node) => (
          <PluginRow
            node={node}
            state={() => checks()[node().name]}
            checking={() => checking() === node().name}
            highlighted={() => highlight() === node().name}
            busy={busy}
            onCheck={(item) => void checkOne(item.name)}
            onUpdate={(item) => void updateOne(item.name)}
            onDelete={(item) => void remove(item)}
          />
        )}
      />
      {pending() !== null && (
      <ConfirmOverlay
        title={`Delete ${pending() ?? ""}?`}
        description="Removes the plugin folder from custom_nodes. Python dependencies stay installed."
        busy={nodeWorking()}
        onConfirm={() => {
          const name = pending();
          setPending(null);
          if (name) void deleteNode(name);
        }}
        onCancel={() => setPending(null)}
      />
      )}
    </View>
  );
}

function sourceLabel(source: NodeSource) {
  if (source === "github") return "GitHub";
  if (source === "zip") return "ZIP";
  if (source === "git") return "Git";
  return "Local";
}

function statusLabel(result: NodeUpdateResult | undefined): string | null {
  if (!result) return null;
  if (result.state === "up-to-date") return "Up to date";
  if (result.state === "update-available") return `Update available${result.message ? ` · ${result.message}` : ""}`;
  if (result.state === "updated") return "Updated";
  if (result.state === "not-git") return result.message ?? "Not a git checkout";
  return `Error: ${result.message ?? "Update check failed"}`;
}

function PluginRow(props: {
  node: () => Node;
  state: () => NodeUpdateResult | undefined;
  checking: () => boolean;
  highlighted: () => boolean;
  busy: () => boolean;
  onCheck: (node: Node) => void;
  onUpdate: (node: Node) => void;
  onDelete: (node: Node) => void;
}) {
  const status = () => statusLabel(props.state());
  return (
    <View
      class={`flex-row items-center gap-3 rounded-xl border p-3 transition-colors ${props.highlighted() ? "border-success bg-success/5" : "border-border bg-card"}`}
    >
      <Icon name="plug" size={18} />
      <View class="flex-1 gap-0.5">
        <Text class="text-sm text-foreground" style={{ numberOfLines: 1 }}>
          {props.node().name}
        </Text>
        <Text class="text-xs text-muted-foreground">
          {`${sourceLabel(props.node().source)} · ${props.node().fileCount} files · ${formatBytes(props.node().size)}${props.node().disabled ? " · disabled" : ""}`}
        </Text>
        {props.checking() ? (
          <Text class="text-xs text-muted-foreground">Checking…</Text>
        ) : status() ? (
          <Text class="text-xs text-muted-foreground">{status()}</Text>
        ) : null}
      </View>
      {props.state()?.state === "update-available" ? (
        <Button
          size="sm"
          variant="primary"
          icon="download"
          accessibilityLabel={`Update ${props.node().name}`}
          disabled={props.busy()}
          onPress={() => props.onUpdate(props.node())}
        >
          Update
        </Button>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          icon="sync"
          accessibilityLabel={`Check ${props.node().name} for updates`}
          disabled={props.busy()}
          onPress={() => props.onCheck(props.node())}
        >
          Check
        </Button>
      )}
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
