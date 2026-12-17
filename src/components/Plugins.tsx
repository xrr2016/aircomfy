import { effect, Scroll, signal, Text, View } from "nsh";
import { t } from "nsh/i18n";
import { Checkbox } from "shadcn-nsh/checkbox";
import { Link } from "shadcn-nsh/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "shadcn-nsh/table";
import { Button, ConfirmOverlay, Empty, Spinner, TextInput } from "../ui";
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
  const checks = signal<Record<string, NodeUpdateResult>>({});
  const checking = signal<string | null>(null);
  const updatingAll = signal(false);
  const summary = signal("");
  const pending = signal<string | null>(null);
  const setPending = (name: string | null) => pending.set(name);
  const selected = signal<ReadonlySet<string>>(new Set());
  const bulkPending = signal(false);
  const highlight = signal<string | null>(null);
  let highlightTimer: ReturnType<typeof setTimeout> | null = null;

  effect(() => {
    const visible = new Set(nodes().map((node) => node.name));
    const kept = [...selected()].filter((name) => visible.has(name));
    if (kept.length !== selected().size) selected.set(new Set(kept));
  });

  // "A node named X already exists." — flash that row's border green so the
  // user sees the duplicate instead of hunting for it.
  effect(() => {
    const match = /A node named (.+?) already exists\./.exec(nodeError());
    if (!match) return;
    const name = match[1].toLowerCase();
    const node = nodes().find((node) => node.name.toLowerCase() === name);
    if (!node) return;
    highlight.set(node.name);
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

  const remove = (node: Node) => {
    setPending(node.name);
  };

  const toggleOne = (name: string, checked: boolean) => {
    const next = new Set(selected());
    if (checked) next.add(name);
    else next.delete(name);
    selected.set(next);
  };

  const toggleAll = (checked: boolean) => {
    selected.set(checked ? new Set(nodes().map((node) => node.name)) : new Set());
  };

  const allSelected = () => nodes().length > 0 && nodes().every((node) => selected().has(node.name));
  const someSelected = () => selected().size > 0 && !allSelected();

  const removeSelected = () => {
    if (selected().size === 0 || busy()) return;
    bulkPending.set(true);
  };

  const deleteSelected = async () => {
    const names = [...selected()];
    bulkPending.set(false);
    if (names.length === 0) return;
    summary.set("");
    for (const name of names) await deleteNode(name);
    selected.set(new Set());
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
          {t("plugins.importZip")}
        </Button>
        {selected().size > 0 && (
            <Button
              icon="trash-inverse"
              variant="danger"
              onPress={removeSelected}
              disabled={busy()}
              testID="plugin-delete-selected"
            >
              {t("plugins.deleteSelected", { count: selected().size })}
            </Button>
          )}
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
      <Scroll class="flex-1">
        <Table class="w-full" accessibilityLabel={t("plugins.tableA11y")}>
          <TableHeader
            class="bg-background"
            style={{ position: "sticky", top: 0, zIndex: 10 }}
          >
            <TableRow>
              <TableHead class="w-10">
                <Checkbox
                  checked={allSelected() ? true : someSelected() ? "indeterminate" : false}
                  onCheckedChange={(checked) => toggleAll(checked === true)}
                  accessibilityLabel={t("plugins.selectAll")}
                  testID="plugin-select-all"
                />
              </TableHead>
              <TableHead class="flex-1">{t("plugins.colName")}</TableHead>
              <TableHead class="w-64 text-right">
                {nodes().length === 1
                  ? t("plugins.countOne")
                  : t("plugins.countMany", { count: nodes().length })}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {nodes().map((node) => (
              <TableRow
                selected={selected().has(node.name)}
                class={highlight() === node.name ? "border-success bg-success/5" : undefined}
              >
                <TableCell class="w-10">
                  <Checkbox
                    checked={selected().has(node.name)}
                    onCheckedChange={(checked) => toggleOne(node.name, checked === true)}
                    accessibilityLabel={t("plugins.selectA11y", { name: node.name })}
                    testID={`plugin-select-${node.name}`}
                  />
                </TableCell>
                <TableCell class="min-w-0 flex-1 gap-0.5">
                  {node.url ? (
                    <Link
                      inline
                      href={node.url}
                      accessibilityLabel={t("plugins.openRepoA11y", { name: node.name })}
                      testID={`plugin-open-repo-${node.name}`}
                    >
                      {node.name}
                    </Link>
                  ) : (
                    <Text class="text-sm text-foreground" style={{ numberOfLines: 1 }}>
                      {node.name}
                    </Text>
                  )}
                  <Text class="text-xs text-muted-foreground">
                    {`${t("plugins.meta", {
                      source: metaSource(node),
                      files: node.fileCount,
                      size: formatBytes(node.size),
                    })}${node.disabled ? ` · ${t("plugins.disabled")}` : ""}`}
                  </Text>
                  {checking() === node.name ? (
                    <Text class="text-xs text-muted-foreground">{t("plugins.checking")}</Text>
                  ) : statusLabel(checks()[node.name]) ? (
                    <Text class="text-xs text-muted-foreground">
                      {statusLabel(checks()[node.name])}
                    </Text>
                  ) : null}
                </TableCell>
                <TableCell class="w-64">
                  <View class="flex-row justify-end gap-1.5">
                    {checks()[node.name]?.state === "update-available" ? (
                      <Button
                        size="sm"
                        variant="primary"
                        icon="download"
                        accessibilityLabel={t("plugins.updateA11y", { name: node.name })}
                        disabled={busy()}
                        onPress={() => void updateOne(node.name)}
                      >
                        {t("plugins.update")}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon="sync"
                        accessibilityLabel={t("plugins.checkA11y", { name: node.name })}
                        disabled={busy()}
                        onPress={() => void checkOne(node.name)}
                      >
                        {t("plugins.check")}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="danger"
                      icon="trash-inverse"
                      testID={`delete-${node.name}`}
                      accessibilityLabel={t("plugins.deleteA11y", { name: node.name })}
                      disabled={busy()}
                      onPress={() => remove(node)}
                    >
                      {t("plugins.delete")}
                    </Button>
                  </View>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Scroll>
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
      {bulkPending() && (
      <ConfirmOverlay
        title={t("plugins.deleteSelected", { count: selected().size })}
        description={t("plugins.deleteDesc")}
        busy={nodeWorking()}
        onConfirm={() => void deleteSelected()}
        onCancel={() => bulkPending.set(false)}
      />
      )}
    </View>
  );
}

/** The install-by-URL controls, sized for the dialog's title bar. */
export function PluginsInstall() {
  const repo = signal("");
  const install = async () => {
    const value = repo().trim();
    if (!value || nodeWorking()) return;
    if (await installNodeFromUrl(value)) repo.set("");
  };
  return (
    <View class="flex-row items-center gap-2">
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
    </View>
  );
}

function sourceLabel(source: NodeSource) {
  if (source === "github") return "GitHub";
  if (source === "zip") return "ZIP";
  if (source === "git") return "Git";
  return t("plugins.sourceLocal");
}

/** The meta line's source part: the origin plus the checked-out version, if any. */
function metaSource(node: Node) {
  const source = sourceLabel(node.source);
  return node.version ? `${source} · ${node.version}` : source;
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
