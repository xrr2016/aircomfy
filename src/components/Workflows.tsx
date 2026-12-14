import { effect, Scroll, signal, Text, View } from "nsh";
import { Sheet, TextView } from "nsh/base";
import { Checkbox } from "shadcn-nsh/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "shadcn-nsh/table";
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

function hasWorkflow(e: { uris: string[]; mimeTypes: string[] }): boolean {
  return e.uris.some((uri) => /\.json(?:$|\?)/i.test(uri)) || e.mimeTypes.some((type) => /json/i.test(type));
}

export function Workflows(props: { active: () => boolean; onClose?: () => void }) {
  const detail = signal<WorkflowDetail | null>(null);
  const dropping = signal(false);
  const importing = signal(false);
  const using = signal<string | null>(null);
  const notice = signal("");
  const selected = signal<ReadonlySet<string>>(new Set());
  const pending = signal<{ title: string; description: string; run: () => Promise<void> } | null>(null);
  effect(() => {
    if (props.active()) void scanWorkflows();
  });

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
        notice.set(`Opened ${f.name}`);
        props.onClose?.();
      } else {
        notice.set(result.error ?? "Couldn't open the workflow");
      }
    } finally {
      using.set(null);
    }
  };

  const remove = (f: WorkflowFile) => {
    pending.set({
      title: "Delete workflow?",
      description: f.name,
      run: async () => {
        try {
          await deleteWorkflow(f.name);
        } catch (e: any) {
          wfError.set(String(e?.message ?? e));
        }
      },
    });
  };

  const removeSelected = () => {
    const names = [...selected()];
    if (names.length === 0) return;
    pending.set({
      title: `Delete ${names.length} workflow${names.length === 1 ? "" : "s"}?`,
      description: "This cannot be undone.",
      run: async () => {
        let deleted = 0;
        for (const name of names) {
          try {
            await deleteWorkflow(name);
            deleted++;
          } catch (e: any) {
            wfError.set(String(e?.message ?? e));
          }
        }
        selected.set(new Set());
        notice.set(`Deleted ${deleted} workflow${deleted === 1 ? "" : "s"}`);
      },
    });
  };

  const toggleOne = (name: string, checked: boolean) => {
    const next = new Set(selected());
    if (checked) next.add(name);
    else next.delete(name);
    selected.set(next);
  };

  const toggleAll = (checked: boolean) => {
    selected.set(checked ? new Set(workflows().map((f) => f.name)) : new Set());
  };

  const allSelected = () => workflows().length > 0 && workflows().every((f) => selected().has(f.name));
  const someSelected = () => selected().size > 0 && !allSelected();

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
          Import
        </Button>
        <Button
          icon="sync"
          variant="secondary"
          onPress={() => void scanWorkflows()}
          disabled={importing() || wfScanning()}
        >
          Rescan
        </Button>
        <Button
          icon="folder-open"
          variant="ghost"
          onPress={() => void openDir(workflowsRoot())}
        >
          Open folder
        </Button>
        <View class="flex-1" />
        {selected().size > 0 && (
          <Button
            icon="trash-inverse"
            variant="danger"
            onPress={() => removeSelected()}
            testID="delete-selected-workflows"
          >
            {`Delete selected (${selected().size})`}
          </Button>
        )}
        <Text class="text-xs text-muted-foreground">
          {workflows().length} workflows
        </Text>
      </View>
      {notice() ? <Text class="px-1 text-xs text-muted-foreground">{notice()}</Text> : null}
      {wfError() ? (
        <View class="rounded-(--radius) border border-destructive/40 bg-destructive/10 p-3">
          <Text class="text-sm text-destructive">{wfError()}</Text>
        </View>
      ) : null}
      {(importing() || wfScanning()) && (
        <Spinner label={importing() ? "Importing workflows…" : "Scanning workflows…"} />
      )}
      {!importing() && !wfScanning() && workflows().length === 0 && !wfError() && (
        <Empty icon="workflow" title="No workflows" />
      )}
      {workflows().length > 0 && (
        <Scroll class="flex-1">
          <Table class="w-full" accessibilityLabel="Workflows">
            <TableHeader>
              <TableRow>
                <TableHead class="w-10">
                  <Checkbox
                    checked={allSelected() ? true : someSelected() ? "indeterminate" : false}
                    onCheckedChange={(checked) => toggleAll(checked === true)}
                    accessibilityLabel="Select all workflows"
                    testID="workflow-select-all"
                  />
                </TableHead>
                <TableHead class="flex-1">Name</TableHead>
                <TableHead class="w-24">Size</TableHead>
                <TableHead class="w-32">Modified</TableHead>
                <TableHead class="w-56" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {workflows().map((f) => (
                <TableRow selected={selected().has(f.name)}>
                  <TableCell class="w-10">
                    <Checkbox
                      checked={selected().has(f.name)}
                      onCheckedChange={(checked) => toggleOne(f.name, checked === true)}
                      accessibilityLabel={`Select ${f.name}`}
                      testID={`select-${f.name}`}
                    />
                  </TableCell>
                  <TableCell class="min-w-0 flex-1">
                    <Text class="text-sm text-foreground" style={{ numberOfLines: 1 }}>
                      {f.name}
                    </Text>
                  </TableCell>
                  <TableCell class="w-24">{formatSize(f.size)}</TableCell>
                  <TableCell class="w-32">
                    {new Date(f.mtimeMs).toISOString().slice(0, 10)}
                  </TableCell>
                  <TableCell class="w-56">
                    <View class="flex-row justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="primary"
                        icon="workflow"
                        disabled={using() !== null}
                        onPress={() => void run(f)}
                      >
                        Use
                      </Button>
                      <Button size="sm" variant="secondary" icon="eye" onPress={() => void view(f)}>
                        View
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        icon="trash-inverse"
                        onPress={() => remove(f)}
                      >
                        Delete
                      </Button>
                    </View>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Scroll>
      )}
      <Sheet
        side="right"
        open={detail() !== null}
        onOpenChange={(e) => {
          if (!e.open) detail.set(null);
        }}
        accessibilityLabel="Workflow"
        popupClass="border-l border-border bg-card p-4"
        popupStyle={{ width: 560 }}
      >
        <View class="flex-1 gap-3">
          <View class="flex-row items-center gap-3">
            <Text class="text-sm font-semibold text-foreground" style={{ numberOfLines: 1 }}>
              {detail()?.name ?? ""}
            </Text>
            <View class="flex-1" />
            <IconButton icon="x" label="Close" onPress={() => detail.set(null)} testID="workflow-detail-close" />
          </View>
          <Text class="text-xs text-muted-foreground">
            {`${formatSize(detail()?.size ?? 0)}${detail()?.nodes != null ? ` · ${detail()?.nodes} nodes` : ""}`}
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
          <Text class="text-sm font-medium text-foreground">Drop to import</Text>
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
