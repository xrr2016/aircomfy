import { effect, List, Scroll, signal, Text, View } from "nsh";
import { AlertDialog, Sheet, TextView } from "nsh/base";
import { Button, Empty, KubaiIcon, Spinner } from "../ui";

import {
  deleteWorkflow,
  importWorkflows,
  readWorkflow,
  scanWorkflows,
  wfError,
  workflows,
  wfScanning,
} from "../comfy";
import type { WorkflowDetail, WorkflowFile } from "../comfy";

export function Workflows(props: { active: () => boolean }) {
  const detail = signal<WorkflowDetail | null>(null);
  effect(() => {
    if (props.active()) void scanWorkflows();
  });

  const view = async (f: WorkflowFile) => {
    try {
      detail.set(await readWorkflow(f));
    } catch (e: any) {
      wfError.set(String(e?.message ?? e));
    }
  };

  const remove = async (f: WorkflowFile) => {
    const r = await AlertDialog.show({
      title: "Delete workflow?",
      description: f.name,
      actions: [
        { label: "Cancel", id: "cancel", role: "cancel" },
        { label: "Delete", id: "delete", role: "destructive" },
      ],
    });
    if (r.action !== "delete") return;
    try {
      await deleteWorkflow(f.name);
    } catch (e: any) {
      wfError.set(String(e?.message ?? e));
    }
  };

  return (
    <View class="flex-1 gap-4">
      <View class="flex-row items-center gap-3">
        <Button icon="import" variant="primary" onPress={() => void importWorkflows()}>
          Import
        </Button>
        <Button icon="sync" variant="secondary" onPress={() => void scanWorkflows()} disabled={wfScanning()}>
          Rescan
        </Button>
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {workflows().length} workflows
        </Text>
      </View>
      {wfError() ? (
        <View class="rounded-(--radius) border border-destructive/40 bg-destructive/10 p-3">
          <Text class="text-sm text-destructive">{wfError()}</Text>
        </View>
      ) : null}
      {wfScanning() && <Spinner label="Scanning workflows…" />}
      {!wfScanning() && workflows().length === 0 && !wfError() && (
        <Empty icon="workflow" title="No workflows" />
      )}
      <List
        class="flex-1"
        each={workflows()}
        keyExtractor={(f) => f.name}
        contentClass="gap-3"
        children={(f) => (
          <WorkflowRow file={f} onView={(w) => void view(w)} onDelete={(w) => void remove(w)} />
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
          <View class="flex-row items-center justify-between gap-3">
            <Text class="flex-1 text-sm font-semibold text-foreground" style={{ numberOfLines: 1 }}>
              {detail()?.name ?? ""}
            </Text>
            <Button size="sm" variant="ghost" onPress={() => detail.set(null)}>
              Close
            </Button>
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
      <Button size="sm" variant="secondary" icon="eye" onPress={() => props.onView(props.file())}>
        View
      </Button>
      <Button size="sm" variant="danger" icon="trash-inverse" onPress={() => props.onDelete(props.file())}>
        Delete
      </Button>
    </View>
  );
}
