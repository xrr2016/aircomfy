import { effect, List, signal, Text, View } from "nsh";
import { t } from "nsh/i18n";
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
  nodesScannedRoot,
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
    // The launcher scans at startup, so only rescan when this folder hasn't been
    // scanned yet (first open after launch, or after the ComfyUI dir changed).
    if (props.active() && !nodesScanning() && nodesScannedRoot() !== nodesRoot()) void scanNodes();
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
      summary.set(t("plugins.summaryNoWorkflows"));
    } else if (report.missing.length === 0) {
      summary.set(
        report.workflows === 1
          ? t("plugins.summaryNoMissingOne")
          : t("plugins.summaryNoMissingMany", { count: report.workflows }),
      );
    } else {
      const parts = [
        t("plugins.installedCount", { count: report.installed.length }),
        report.failed.length ? t("plugins.failedCount", { count: report.failed.length }) : "",
        report.unknown.length ? t("plugins.unknownCount", { count: report.unknown.length }) : "",
      ].filter(Boolean);
      summary.set(`${parts.join(" · ")} · ${t("plugins.restartToLoad")}`);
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
        [
          t("plugins.updatedCount", { count: updated }),
          t("plugins.upToDateCount", { count: current }),
          notGit ? t("plugins.notGitCount", { count: notGit }) : "",
          failed ? t("plugins.failedUpdateCount", { count: failed }) : "",
        ]
          .filter(Boolean)
          .join(" · "),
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
            {t("plugins.importZip")}
          </Button>
          <TextInput
            value={repo()}
            onChange={(event) => repo.set(event.value)}
            onSubmit={() => void install()}
            placeholder={t("plugins.repoPlaceholder")}
            accessibilityLabel={t("plugins.repoA11y")}
            class="w-64 shrink-0"
          />
          <Button
            icon="download"
            variant="primary"
            onPress={() => void install()}
            disabled={!repo().trim() || nodeWorking()}
          >
            {t("common.install")}
          </Button>
          <View class="flex-1" />
        </View>
        <View class="flex-row items-center gap-2">
          <Text class="shrink-0 text-xs text-muted-foreground">
            {nodes().length === 1
              ? t("plugins.countOne")
              : t("plugins.countMany", { count: nodes().length })}
          </Text>
          <Button
            icon="sync"
            variant="secondary"
            onPress={() => void updateAll()}
            disabled={busy() || nodes().length === 0}
          >
            {updatingAll() ? t("plugins.updating") : t("plugins.updateAll")}
          </Button>
          <Button
            icon="download"
            variant="secondary"
            onPress={() => void installMissing()}
            disabled={busy()}
          >
            {t("plugins.installMissing")}
          </Button>
          <Button
            icon="sync"
            variant="secondary"
            onPress={() => void scanNodes()}
            disabled={nodesScanning() || nodeWorking()}
          >
            {t("common.rescan")}
          </Button>
          <Button
            icon="folder-open"
            variant="ghost"
            onPress={() => void openDir(nodesRoot())}
          >
            {t("common.openFolder")}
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
      {!nodeWorking() && nodesScanning() && <Spinner label={t("plugins.scanning")} />}
      {!nodeWorking() && !nodesScanning() && nodes().length === 0 && !nodeError() && (
        <Empty icon="plug" title={t("plugins.empty")} />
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
        title={t("plugins.deleteTitle", { name: pending() ?? "" })}
        description={t("plugins.deleteDesc")}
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
  return t("plugins.sourceLocal");
}

function statusLabel(result: NodeUpdateResult | undefined): string | null {
  if (!result) return null;
  if (result.state === "up-to-date") return t("plugins.upToDate");
  if (result.state === "update-available") {
    return `${t("plugins.updateAvailable")}${result.message ? ` · ${result.message}` : ""}`;
  }
  if (result.state === "updated") return t("plugins.updated");
  if (result.state === "not-git") return result.message ?? t("plugins.notGit");
  return t("plugins.errorPrefix", { message: result.message ?? t("plugins.updateCheckFailed") });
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
          {`${t("plugins.meta", {
            source: sourceLabel(props.node().source),
            files: props.node().fileCount,
            size: formatBytes(props.node().size),
          })}${props.node().disabled ? ` · ${t("plugins.disabled")}` : ""}`}
        </Text>
        {props.checking() ? (
          <Text class="text-xs text-muted-foreground">{t("plugins.checking")}</Text>
        ) : status() ? (
          <Text class="text-xs text-muted-foreground">{status()}</Text>
        ) : null}
      </View>
      {props.state()?.state === "update-available" ? (
        <Button
          size="sm"
          variant="primary"
          icon="download"
          accessibilityLabel={t("plugins.updateA11y", { name: props.node().name })}
          disabled={props.busy()}
          onPress={() => props.onUpdate(props.node())}
        >
          {t("plugins.update")}
        </Button>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          icon="sync"
          accessibilityLabel={t("plugins.checkA11y", { name: props.node().name })}
          disabled={props.busy()}
          onPress={() => props.onCheck(props.node())}
        >
          {t("plugins.check")}
        </Button>
      )}
      <Button
        size="sm"
        variant="danger"
        icon="trash-inverse"
        testID={`delete-${props.node().name}`}
        accessibilityLabel={t("plugins.deleteA11y", { name: props.node().name })}
        disabled={props.busy()}
        onPress={() => props.onDelete(props.node())}
      >
        {t("plugins.delete")}
      </Button>
    </View>
  );
}
