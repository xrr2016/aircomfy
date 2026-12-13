import { effect, List, Scroll, signal, Text, View } from "nsh";
import { Sheet, TextView } from "nsh/base";
import { Button, ConfirmOverlay, Empty, IconButton, KubaiIcon, Spinner } from "../ui";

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
  const pending = signal<string | null>(null);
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

  const remove = async (f: WorkflowFile) => {
    pending.set(f.name);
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
        <Text class="flex-1 text-right text-xs text-muted-foreground">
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
      <List
        class="flex-1"
        each={workflows()}
        keyExtractor={(f) => f.name}
        contentClass="gap-3"
        children={(f) => (
          <WorkflowRow
            file={f}
            busy={() => using() !== null}
            onUse={(w) => void run(w)}
            onView={(w) => void view(w)}
            onDelete={(w) => void remove(w)}
          />
        )}
      />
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
          <KubaiIcon name="import" size={28} />
          <Text class="text-sm font-medium text-foreground">Drop to import</Text>
        </View>
      )}
      {pending() !== null && (
      <ConfirmOverlay
        title="Delete workflow?"
        description={pending() ?? ""}
        onConfirm={() => {
          const name = pending();
          pending.set(null);
          if (name) void deleteWorkflow(name).catch((e) => wfError.set(String(e?.message ?? e)));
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

function WorkflowRow(props: {
  file: () => WorkflowFile;
  busy: () => boolean;
  onUse: (f: WorkflowFile) => void;
  onView: (f: WorkflowFile) => void;
  onDelete: (f: WorkflowFile) => void;
}) {
  return (
    <View class="flex-row items-center gap-3 rounded-xl border border-border bg-card p-3">
      <KubaiIcon name="workflow" size={18} />
      <View class="flex-1 gap-0.5">
        <Text class="text-sm text-foreground" style={{ numberOfLines: 1 }}>
          {props.file().name}
        </Text>
        <Text class="text-xs text-muted-foreground">
          {`${formatSize(props.file().size)} · ${new Date(props.file().mtimeMs).toISOString().slice(0, 10)}`}
        </Text>
      </View>
      <Button
        size="sm"
        variant="primary"
        icon="workflow"
        disabled={props.busy()}
        onPress={() => props.onUse(props.file())}
      >
        Use
      </Button>
      <Button size="sm" variant="secondary" icon="eye" onPress={() => props.onView(props.file())}>
        View
      </Button>
      <Button size="sm" variant="danger" icon="trash-inverse" onPress={() => props.onDelete(props.file())}>
        Delete
      </Button>
    </View>
  );
}
