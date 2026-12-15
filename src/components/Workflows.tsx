import { effect, locale, Scroll, signal, Text, View } from "nsh";
import { t } from "nsh/i18n";
import { Sheet, TextView, Tooltip, Tree, type TreeEntry, type TreeItem } from "nsh/base";
import { Checkbox } from "shadcn-nsh/checkbox";
import { Button, ConfirmOverlay, Empty, Icon, IconButton, Spinner } from "../ui";

import {
  deleteWorkflow,
  importDroppedWorkflows,
  importWorkflows,
  openDir,
  readWorkflow,
  scanWorkflows,
  useWorkflow,
  wfError,
  workflows,
  workflowsRoot,
  wfScanning,
} from "../comfy";
import type { WorkflowDetail, WorkflowDrop, WorkflowFile } from "../comfy";

const FILE_ID = "file:";
const DIR_ID = "dir:";

function hasWorkflow(e: { uris: string[]; mimeTypes: string[] }): boolean {
  return e.uris.some((uri) => /\.json(?:$|\?)/i.test(uri)) || e.mimeTypes.some((type) => /json/i.test(type));
}

function actionTooltip(label: string) {
  return (
    <Tooltip placement="top" class="rounded-md border border-border bg-popover px-2 py-1 shadow-md">
      <Text class="text-xs text-popover-foreground">{label}</Text>
    </Tooltip>
  );
}

function fileId(relativePath: string): string {
  return `${FILE_ID}${relativePath}`;
}

function dirId(relativePath: string): string {
  return `${DIR_ID}${relativePath}`;
}

function relativePathFromTreeId(id: string): string | null {
  return id.startsWith(FILE_ID) ? id.slice(FILE_ID.length) : null;
}

function folderPaths(relativePath: string): string[] {
  const parts = relativePath.split("\\");
  const paths: string[] = [];
  let current = "";
  for (let i = 0; i < parts.length - 1; i++) {
    current = current ? `${current}\\${parts[i]}` : parts[i];
    paths.push(current);
  }
  return paths;
}

function workflowTreeItems(files: readonly WorkflowFile[]): TreeItem[] {
  const roots: TreeItem[] = [];
  const folders = new Map<string, TreeItem>();
  for (const file of files) {
    const parts = file.relativePath.split("\\");
    let level = roots;
    let parent = "";
    for (let i = 0; i < parts.length - 1; i++) {
      parent = parent ? `${parent}\\${parts[i]}` : parts[i];
      let folder = folders.get(parent);
      if (!folder) {
        folder = { id: dirId(parent), label: parts[i], children: [] };
        folders.set(parent, folder);
        level.push(folder);
      }
      level = folder.children!;
    }
    level.push({ id: fileId(file.relativePath), label: file.name });
  }
  return roots;
}

export function Workflows(props: { active: () => boolean; onClose?: () => void }) {
  const detail = signal<WorkflowDetail | null>(null);
  const dropping = signal(false);
  const importing = signal(false);
  const using = signal<string | null>(null);
  const notice = signal("");
  const selected = signal<ReadonlySet<string>>(new Set());
  const activeRow = signal<string | null>(null);
  const collapsed = signal<ReadonlySet<string>>(new Set());
  const pending = signal<{ title: string; description: string; run: () => Promise<void> } | null>(null);
  effect(() => {
    if (props.active()) void scanWorkflows();
  });
  effect(() => {
    const valid = new Set(workflows().map((f) => fileId(f.relativePath)));
    const kept = [...selected()].filter((id) => valid.has(id));
    if (kept.length !== selected().size) selected.set(new Set(kept));
  });

  const fileByTreeId = () => new Map(workflows().map((f) => [fileId(f.relativePath), f] as const));

  const runImport = async (work: () => Promise<number>) => {
    if (importing()) return;
    importing.set(true);
    try {
      await work();
    } catch (e: any) {
      wfError.set(String(e?.message ?? e));
    } finally {
      importing.set(false);
    }
  };

  const view = async (f: WorkflowFile) => {
    try {
      detail.set(await readWorkflow(f));
    } catch (e: any) {
      wfError.set(String(e?.message ?? e));
    }
  };

  const run = async (f: WorkflowFile) => {
    if (using()) return;
    using.set(f.name);
    notice.set("");
    try {
      const result = await useWorkflow(f);
      if (result.ok) {
        notice.set(t("workflows.opened", { name: f.name }));
        props.onClose?.();
      } else {
        notice.set(result.error ?? t("workflows.openFailed"));
      }
    } finally {
      using.set(null);
    }
  };

  const remove = (f: WorkflowFile) => {
    pending.set({
      title: t("workflows.deleteTitle"),
      description: f.relativePath,
      run: async () => {
        try {
          await deleteWorkflow(f);
        } catch (e: any) {
          wfError.set(String(e?.message ?? e));
        }
      },
    });
  };

  const removeSelected = () => {
    const byId = fileByTreeId();
    const files = [...selected()]
      .map((id) => byId.get(id))
      .filter((f): f is WorkflowFile => f !== undefined);
    if (files.length === 0) return;
    pending.set({
      title: files.length === 1 ? t("workflows.deleteTitle") : t("workflows.deleteManyTitle", { count: files.length }),
      description: t("workflows.deleteDesc"),
      run: async () => {
        let deleted = 0;
        for (const f of files) {
          try {
            await deleteWorkflow(f);
            deleted++;
          } catch (e: any) {
            wfError.set(String(e?.message ?? e));
          }
        }
        selected.set(new Set());
        notice.set(deleted === 1 ? t("workflows.deletedOne") : t("workflows.deletedMany", { count: deleted }));
      },
    });
  };

  const toggleFile = (relativePath: string, checked: boolean) => {
    const next = new Set(selected());
    const id = fileId(relativePath);
    if (checked) next.add(id);
    else next.delete(id);
    selected.set(next);
  };

  const toggleAll = (checked: boolean) => {
    selected.set(checked ? new Set(workflows().map((f) => fileId(f.relativePath))) : new Set());
  };

  const allSelected = () => workflows().length > 0 && workflows().every((f) => selected().has(fileId(f.relativePath)));
  const someSelected = () => selected().size > 0 && !allSelected();

  const folderIds = () => {
    const ids = new Set<string>();
    for (const file of workflows()) {
      for (const path of folderPaths(file.relativePath)) ids.add(dirId(path));
    }
    return [...ids];
  };
  const expandedIds = () => folderIds().filter((id) => !collapsed().has(id));

  const countText = () => {
    const count = workflows().length;
    return count === 1 ? t("workflows.countOne") : t("workflows.countMany", { count });
  };

  const detailMeta = () => {
    const nodes = detail()?.nodes;
    const size = formatSize(detail()?.size ?? 0);
    if (nodes == null) return size;
    return `${size} · ${nodes === 1 ? t("workflows.nodesOne") : t("workflows.nodesMany", { count: nodes })}`;
  };

  const renderItem = (entry: TreeEntry) => {
    const file = fileByTreeId().get(entry.id);
    const rel = relativePathFromTreeId(entry.id);
    return (
      <View class="h-10 flex-row items-center gap-2 pr-2" style={{ paddingLeft: 8 + entry.depth * 16 }}>
        <View class="w-5 items-center">
          {file && rel ? (
            <Checkbox
              checked={selected().has(fileId(rel))}
              onCheckedChange={(checked) => toggleFile(rel, checked === true)}
              accessibilityLabel={t("workflows.selectA11y", { name: entry.label })}
              testID={`select-${rel}`}
            />
          ) : null}
        </View>
        <View class="w-3">
          <Text class="text-xs text-muted-foreground transition-transform group-aria-expanded:rotate-90">
            {entry.folder ? "›" : ""}
          </Text>
        </View>
        <Icon name={entry.folder ? "folder-open" : "workflow"} size={16} />
        <Text class="min-w-0 flex-1 text-sm text-foreground" style={{ numberOfLines: 1 }}>
          {entry.label}
        </Text>
        {file ? (
          <>
            <Text class="w-20 text-right text-xs text-muted-foreground">{formatSize(file.size)}</Text>
            <Text class="w-24 text-xs text-muted-foreground">
              {new Date(file.birthtimeMs).toLocaleDateString(locale())}
            </Text>
            <Text class="w-24 text-xs text-muted-foreground">
              {new Date(file.mtimeMs).toLocaleDateString(locale())}
            </Text>
            <View class="w-24 flex-row justify-end gap-1">
              <Button
                size="sm"
                variant="primary"
                icon="external-link"
                class="w-7 px-0"
                disabled={using() !== null}
                accessibilityLabel={t("workflows.useA11y", { name: file.name })}
                tooltip={actionTooltip(t("workflows.use"))}
                testID={`workflow-use-${file.relativePath}`}
                onPress={() => void run(file)}
              />
              <Button
                size="sm"
                variant="secondary"
                icon="eye"
                class="w-7 px-0"
                accessibilityLabel={t("workflows.viewA11y", { name: file.name })}
                tooltip={actionTooltip(t("workflows.view"))}
                testID={`workflow-view-${file.relativePath}`}
                onPress={() => void view(file)}
              />
              <Button
                size="sm"
                variant="danger"
                icon="trash-inverse"
                class="w-7 px-0"
                accessibilityLabel={t("workflows.deleteA11y", { name: file.name })}
                tooltip={actionTooltip(t("common.delete"))}
                testID={`workflow-delete-${file.relativePath}`}
                onPress={() => remove(file)}
              />
            </View>
          </>
        ) : (
          <>
            <View class="w-20" />
            <View class="w-24" />
            <View class="w-24" />
            <View class="w-24" />
          </>
        )}
      </View>
    );
  };

  return (
    <View
      class="flex-1 gap-4"
      onFileDragEnter={(e) => {
        if (hasWorkflow(e)) dropping.set(true);
      }}
      onFileDragLeave={() => dropping.set(false)}
      onFileDrop={(e) => {
        dropping.set(false);
        if (e.uris.length === 0 && e.files.length === 0) return;
        void runImport(() => importDroppedWorkflows(e));
      }}
    >
      <View class="flex-row items-center gap-3">
        <Button
          icon="import"
          variant="primary"
          onPress={() => void runImport(importWorkflows)}
          disabled={importing() || wfScanning()}
        >
          {t("workflows.import")}
        </Button>
        <Button
          icon="sync"
          variant="secondary"
          onPress={() => void scanWorkflows()}
          disabled={importing() || wfScanning()}
        >
          {t("common.rescan")}
        </Button>
        <Button
          icon="folder-open"
          variant="ghost"
          onPress={() => void openDir(workflowsRoot())}
        >
          {t("common.openFolder")}
        </Button>
        <View class="flex-1" />
        {selected().size > 0 && (
          <Button
            icon="trash-inverse"
            variant="danger"
            onPress={() => removeSelected()}
            testID="delete-selected-workflows"
          >
            {t("workflows.deleteSelected", { count: selected().size })}
          </Button>
        )}
        <Text class="text-xs text-muted-foreground">
          {countText()}
        </Text>
      </View>
      {notice() ? <Text class="px-1 text-xs text-muted-foreground">{notice()}</Text> : null}
      {wfError() ? (
        <View class="rounded-(--radius) border border-destructive/40 bg-destructive/10 p-3">
          <Text class="text-sm text-destructive">{wfError()}</Text>
        </View>
      ) : null}
      {(importing() || wfScanning()) && (
        <Spinner label={importing() ? t("workflows.importing") : t("workflows.scanning")} />
      )}
      {!importing() && !wfScanning() && workflows().length === 0 && !wfError() && (
        <Empty icon="workflow" title={t("workflows.empty")} />
      )}
      {workflows().length > 0 && (
        <View class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card">
          <View class="h-9 flex-row items-center gap-2 border-b border-border bg-muted px-2">
            <View class="h-5 w-5 items-center justify-center rounded border border-border bg-background">
              <Checkbox
                checked={allSelected() ? true : someSelected() ? "indeterminate" : false}
                onCheckedChange={(checked) => toggleAll(checked === true)}
                accessibilityLabel={t("workflows.selectAll")}
                testID="workflow-select-all"
              />
            </View>
            <View class="w-3" />
            <View class="w-4" />
            <Text class="min-w-0 flex-1 text-xs font-medium text-muted-foreground">
              {t("workflows.colName")}
            </Text>
            <Text class="w-20 text-right text-xs font-medium text-muted-foreground">
              {t("workflows.colSize")}
            </Text>
            <Text class="w-24 text-xs font-medium text-muted-foreground">
              {t("workflows.colCreated")}
            </Text>
            <Text class="w-24 text-xs font-medium text-muted-foreground">
              {t("workflows.colModified")}
            </Text>
            <View class="w-24" />
          </View>
          <Tree
            items={workflowTreeItems(workflows())}
            expanded={expandedIds()}
            selected={activeRow()}
            reveal
            onExpandedChange={({ expanded: next }) =>
              collapsed.set(new Set(folderIds().filter((id) => !next.includes(id))))
            }
            onSelectedChange={({ selected: next }) => activeRow.set(next)}
            onAction={({ id }) => {
              const file = fileByTreeId().get(id);
              if (file) void run(file);
            }}
            accessibilityLabel={t("workflows.tableA11y")}
            class="min-h-0 flex-1"
            listClass="py-1"
            itemClass="group h-10 rounded-md hover:bg-accent selected:bg-primary/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            renderItem={renderItem}
          />
        </View>
      )}
      <Sheet
        side="right"
        open={detail() !== null}
        onOpenChange={(e) => {
          if (!e.open) detail.set(null);
        }}
        accessibilityLabel={t("workflows.detailA11y")}
        popupClass="border-l border-border bg-card p-4"
        popupStyle={{ width: 560 }}
      >
        <View class="flex-1 gap-3">
          <View class="flex-row items-center gap-3">
            <Text class="text-sm font-semibold text-foreground" style={{ numberOfLines: 1 }}>
              {detail()?.name ?? ""}
            </Text>
            <View class="flex-1" />
            <IconButton icon="x" label={t("common.close")} onPress={() => detail.set(null)} testID="workflow-detail-close" />
          </View>
          <Text class="text-xs text-muted-foreground">
            {detailMeta()}
          </Text>
          <Scroll class="flex-1 rounded-(--radius) border border-border bg-background p-3">
            <TextView
              markdown={detail() ? "```\n" + detail()?.text + "\n```" : null}
              renderCodeBlock={(code) => (
                <Text class="font-mono text-xs text-muted-foreground">{code.code}</Text>
              )}
            />
          </Scroll>
        </View>
      </Sheet>
      {dropping() && (
        <View
          class="items-center justify-center gap-2 rounded-xl border-2 border-primary bg-background/90"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            start: 0,
            end: 0,
            borderStyle: "dashed",
            pointerEvents: "none",
            zIndex: 1,
          }}
        >
          <Icon name="import" size={28} />
          <Text class="text-sm font-medium text-foreground">{t("workflows.drop")}</Text>
        </View>
      )}
      {pending() !== null && (
        <ConfirmOverlay
          title={pending()?.title ?? ""}
          description={pending()?.description ?? ""}
          onConfirm={() => {
            const p = pending();
            pending.set(null);
            if (p) void p.run();
          }}
          onCancel={() => pending.set(null)}
        />
      )}
    </View>
  );
}

function formatSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
