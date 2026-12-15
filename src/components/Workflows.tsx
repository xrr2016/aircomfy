import { effect, locale, PanResponder, Scroll, signal, Text, View } from "nsh";
import type { TouchProps, ViewRef } from "nsh";
import { t } from "nsh/i18n";
import { Dialog, Sheet, TextView, Tooltip, Tree, type TreeEntry, type TreeItem } from "nsh/base";
import { Checkbox } from "shadcn-nsh/checkbox";
import { Button, ConfirmOverlay, Empty, Field, Icon, IconButton, Spinner, TextInput } from "../ui";

import {
  createWorkflowFolder,
  deleteWorkflow,
  importDroppedWorkflows,
  importWorkflows,
  moveWorkflow,
  openDir,
  readWorkflow,
  scanWorkflows,
  useWorkflow,
  wfError,
  workflowFolders,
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

function parentDir(relativePath: string): string {
  const parts = relativePath.split("\\");
  return parts.slice(0, -1).join("\\");
}

function workflowTreeItems(files: readonly WorkflowFile[], folders: readonly string[]): TreeItem[] {
  const roots: TreeItem[] = [];
  const byPath = new Map<string, TreeItem>();
  const ensureFolder = (relative: string): TreeItem => {
    const existing = byPath.get(relative);
    if (existing) return existing;
    const parts = relative.split("\\");
    const parent = parts.slice(0, -1).join("\\");
    const siblings = parent ? ensureFolder(parent).children! : roots;
    const folder: TreeItem = {
      id: dirId(relative),
      label: parts[parts.length - 1],
      children: [],
      expandable: true,
    };
    byPath.set(relative, folder);
    siblings.push(folder);
    return folder;
  };
  for (const folder of folders) ensureFolder(folder);
  for (const file of files) {
    const parent = parentDir(file.relativePath);
    const siblings = parent ? ensureFolder(parent).children! : roots;
    siblings.push({ id: fileId(file.relativePath), label: file.name });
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
  const creatingFolder = signal<string | null>(null);
  const folderName = signal("");
  const folderError = signal("");
  const folderBusy = signal(false);
  const dragFile = signal<WorkflowFile | null>(null);
  const dragTarget = signal<string | null>(null);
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
    for (const folder of workflowFolders()) ids.add(dirId(folder));
    return [...ids];
  };
  const expandedIds = () => folderIds().filter((id) => !collapsed().has(id));

  const expandFolder = (relative: string) => {
    if (!relative) return;
    if (!collapsed().has(dirId(relative))) return;
    collapsed.update((current) => {
      const next = new Set(current);
      next.delete(dirId(relative));
      return next;
    });
  };

  const parentForNewFolder = () => {
    const active = activeRow();
    if (!active) return "";
    if (active.startsWith(DIR_ID)) return active.slice(DIR_ID.length);
    const rel = relativePathFromTreeId(active);
    return rel ? parentDir(rel) : "";
  };

  const openNewFolder = () => {
    folderName.set("");
    folderError.set("");
    creatingFolder.set(parentForNewFolder());
  };

  const submitNewFolder = async () => {
    const parent = creatingFolder();
    if (parent === null || folderBusy()) return;
    const name = folderName().trim();
    if (!name) return;
    folderBusy.set(true);
    folderError.set("");
    try {
      await createWorkflowFolder(parent, name);
      creatingFolder.set(null);
      expandFolder(parent);
      notice.set(t("workflows.folderCreated", { name }));
    } catch (e: any) {
      folderError.set(String(e?.message ?? e));
    } finally {
      folderBusy.set(false);
    }
  };

  // Drag-to-move: a threshold PanResponder on a file's name (a plain press still
  // selects), hit-tested against folder rows measured in page coordinates, since
  // hover events are suppressed while a pointer is held down.
  const folderRefs = new Map<string, ViewRef>();
  const panCache = new Map<string, TouchProps>();
  let headerRef: ViewRef | null = null;
  let dragRects: { rel: string; left: number; top: number; width: number; height: number }[] = [];

  const measureTargets = async () => {
    const rects: typeof dragRects = [];
    for (const [rel, ref] of folderRefs) {
      const m = await ref.measure().catch(() => null);
      if (m) rects.push({ rel, left: m.pagePosition.x, top: m.pagePosition.y, width: m.bounds.size.width, height: m.bounds.size.height });
    }
    if (headerRef) {
      const m = await headerRef.measure().catch(() => null);
      if (m) rects.push({ rel: "", left: m.pagePosition.x, top: m.pagePosition.y, width: m.bounds.size.width, height: m.bounds.size.height });
    }
    dragRects = rects;
  };

  const hitTarget = (x: number, y: number): string | null => {
    for (const r of dragRects) {
      if (x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height) return r.rel;
    }
    return null;
  };

  const startDrag = (file: WorkflowFile) => {
    dragFile.set(file);
    dragTarget.set(null);
    void measureTargets();
  };

  const moveDrag = (x: number, y: number) => {
    if (!dragFile()) return;
    dragTarget.set(hitTarget(x, y));
  };

  const endDrag = async (x: number, y: number) => {
    const file = dragFile();
    dragFile.set(null);
    dragTarget.set(null);
    if (!file) return;
    await measureTargets();
    const target = hitTarget(x, y);
    if (target === null || target === parentDir(file.relativePath)) return;
    try {
      await moveWorkflow(file, target);
      expandFolder(target);
      notice.set(t("workflows.moved", { name: file.name }));
    } catch (e: any) {
      wfError.set(String(e?.message ?? e));
    }
  };

  const cancelDrag = () => {
    dragFile.set(null);
    dragTarget.set(null);
  };

  const dragPan = (file: WorkflowFile) => {
    const cached = panCache.get(file.relativePath);
    if (cached) return cached;
    const handlers = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
      onPanResponderGrant: () => startDrag(file),
      onPanResponderMove: (e) => moveDrag(e.pageX, e.pageY),
      onPanResponderRelease: (e) => void endDrag(e.pageX, e.pageY),
      onPanResponderTerminate: () => cancelDrag(),
    }).panHandlers;
    panCache.set(file.relativePath, handlers);
    return handlers;
  };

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
    const folderRel = entry.folder && entry.id.startsWith(DIR_ID) ? entry.id.slice(DIR_ID.length) : null;
    const isTarget = folderRel !== null && dragTarget() === folderRel;
    const isSource = file ? dragFile()?.relativePath === file.relativePath : false;
    return (
      <View
        class={`h-10 flex-row items-center gap-2 pr-2 ${isTarget ? "rounded-md bg-primary/10 ring-2 ring-primary" : ""} ${isSource ? "opacity-50" : ""}`}
        style={{ paddingLeft: 8 + entry.depth * 16 }}
        ref={folderRel !== null ? (r) => {
          if (r) folderRefs.set(folderRel, r);
          else folderRefs.delete(folderRel);
        } : undefined}
      >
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
        <View
          class="flex min-w-0 flex-1 flex-row items-center gap-2"
          {...(file ? dragPan(file) : {})}
        >
          <Icon name={entry.folder ? "folder-open" : "workflow"} size={16} />
          <Text class="min-w-0 flex-1 text-sm text-foreground" style={{ numberOfLines: 1 }}>
            {entry.label}
          </Text>
        </View>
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
          icon="folder"
          variant="secondary"
          onPress={() => openNewFolder()}
          disabled={importing() || wfScanning()}
          testID="new-workflow-folder"
        >
          {t("workflows.newFolder")}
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
      {dragFile() ? <Text class="px-1 text-xs text-primary">{t("workflows.dragHint")}</Text> : null}
      {wfError() ? (
        <View class="rounded-(--radius) border border-destructive/40 bg-destructive/10 p-3">
          <Text class="text-sm text-destructive">{wfError()}</Text>
        </View>
      ) : null}
      {(importing() || wfScanning()) && (
        <Spinner label={importing() ? t("workflows.importing") : t("workflows.scanning")} />
      )}
      {!importing() && !wfScanning() && workflows().length === 0 && workflowFolders().length === 0 && !wfError() && (
        <Empty icon="workflow" title={t("workflows.empty")} />
      )}
      {(workflows().length > 0 || workflowFolders().length > 0) && (
        <View class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card">
          <View
            class={`h-9 flex-row items-center gap-2 border-b border-border bg-muted px-2 ${dragFile() && dragTarget() === "" ? "ring-2 ring-inset ring-primary" : ""}`}
            ref={(r) => {
              headerRef = r;
            }}
          >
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
            items={workflowTreeItems(workflows(), workflowFolders())}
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
      {creatingFolder() !== null && (
        <Dialog
          open
          role="dialog"
          animation="fade"
          accessibilityLabel={t("workflows.newFolderTitle")}
          closeOnBackdropPress={!folderBusy()}
          closeOnEscape={!folderBusy()}
          onOpenChange={(e) => {
            if (!e.open && !folderBusy()) creatingFolder.set(null);
          }}
          backdropClass="bg-black/40"
          class="m-auto w-100 max-w-[92%] flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-2xl"
        >
          <Text class="text-base font-semibold text-foreground">{t("workflows.newFolderTitle")}</Text>
          <Field
            label={t("workflows.folderName")}
            description={
              creatingFolder()
                ? t("workflows.folderIn", { parent: creatingFolder() ?? "" })
                : t("workflows.folderAtRoot")
            }
            error={folderError()}
          >
            <TextInput
              value={folderName()}
              onChange={(e) => folderName.set(e.value)}
              onSubmit={() => void submitNewFolder()}
              placeholder={t("workflows.folderNamePlaceholder")}
              accessibilityLabel={t("workflows.folderName")}
              class="w-full"
            />
          </Field>
          <View class="mt-1 flex-row justify-end gap-2">
            <Button
              variant="outline"
              onPress={() => creatingFolder.set(null)}
              disabled={folderBusy()}
              testID="new-folder-cancel"
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              onPress={() => void submitNewFolder()}
              disabled={folderBusy() || !folderName().trim()}
              testID="new-folder-create"
            >
              {t("common.create")}
            </Button>
          </View>
        </Dialog>
      )}
    </View>
  );
}

function formatSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
