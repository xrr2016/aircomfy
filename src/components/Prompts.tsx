import { Clipboard, List, signal, Text, View } from "nsh";
import { AlertDialog, Sheet } from "nsh/base";
import { Button, Empty, IconButton, KubaiIcon, Segmented, TextInput } from "../ui";
import { addPrompt, deletePrompt, deriveTitle, prompts, updatePrompt } from "../features/prompts";
import type { Prompt, PromptKind } from "../features/prompts";

const KIND_ITEMS = [
  { value: "positive", label: "正向" },
  { value: "negative", label: "负向" },
] as const;

function preview(content: string): string {
  return content.replace(/\s+/g, " ").trim();
}

export function Prompts() {
  const query = signal("");
  const open = signal(false);
  const editingId = signal<string | null>(null);
  const kind = signal<PromptKind>("positive");
  const content = signal("");
  const error = signal("");

  const filtered = () => {
    const q = query().trim().toLowerCase();
    const list = prompts();
    if (!q) return list;
    return list.filter((p) => p.content.toLowerCase().includes(q));
  };

  const startNew = () => {
    editingId.set(null);
    kind.set("positive");
    content.set("");
    error.set("");
    open.set(true);
  };

  const startEdit = (p: Prompt) => {
    editingId.set(p.id);
    kind.set(p.kind);
    content.set(p.content);
    error.set("");
    open.set(true);
  };

  const save = async () => {
    if (!content().trim()) {
      error.set("Prompt content can't be empty");
      return;
    }
    const id = editingId();
    if (id) await updatePrompt(id, content(), kind());
    else await addPrompt(content(), kind());
    open.set(false);
  };

  const remove = async (p: Prompt) => {
    const result = await AlertDialog.show({
      title: "Delete prompt?",
      description: p.title,
      actions: [
        { label: "Cancel", id: "cancel", role: "cancel" },
        { label: "Delete", id: "delete", role: "destructive" },
      ],
    });
    if (result.action !== "delete") return;
    await deletePrompt(p.id);
    if (editingId() === p.id) open.set(false);
  };

  return (
    <View class="flex-1 gap-4">
      <View class="flex-row items-center gap-3">
        <Button icon="save" variant="primary" onPress={startNew} testID="prompt-new">
          New prompt
        </Button>
        <TextInput
          value={query()}
          onChange={(e) => query.set(e.value)}
          placeholder="Search prompts"
          accessibilityLabel="Search prompts"
          class="w-64 shrink-0"
        />
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {`${prompts().length} ${prompts().length === 1 ? "prompt" : "prompts"}`}
        </Text>
      </View>

      {prompts().length === 0 && (
        <Empty icon="save" title="No prompts" hint="Create one and reuse it in any workflow" />
      )}
      {prompts().length > 0 && filtered().length === 0 && (
        <Empty icon="search" title="No matches" hint="Try another keyword" />
      )}

      <List
        class="flex-1"
        each={filtered()}
        keyExtractor={(p) => p.id}
        contentClass="gap-3"
        children={(p) => (
          <PromptRow
            prompt={p()}
            onEdit={() => startEdit(p())}
            onDelete={() => void remove(p())}
          />
        )}
      />

      <Sheet
        side="right"
        open={open()}
        onOpenChange={(e) => {
          if (!e.open) open.set(false);
        }}
        accessibilityLabel="Prompt"
        popupClass="border-l border-border bg-card p-4"
        popupStyle={{ width: 560 }}
      >
        <View class="gap-3">
          <View class="flex-row items-center gap-3">
            <Text class="text-sm font-semibold text-foreground" style={{ numberOfLines: 1 }}>
              {editingId() ? "Edit prompt" : "New prompt"}
            </Text>
            <Button variant="ghost" onPress={() => open.set(false)}>
              Cancel
            </Button>
            <Button
              icon="circle-check"
              variant="primary"
              onPress={() => void save()}
              disabled={!content().trim()}
              testID="prompt-save"
            >
              Save
            </Button>
            <IconButton icon="x" label="Close" onPress={() => open.set(false)} testID="prompt-close" />
          </View>

          {error() ? <Text class="text-xs text-destructive">{error()}</Text> : null}

          <View class="gap-1.5">
            <Segmented
              value={kind()}
              onChange={(v) => kind.set(v as PromptKind)}
              items={KIND_ITEMS}
              accessibilityLabel="Prompt kind"
              class="self-start"
            />
          </View>

          <View class="gap-1.5">
            <Text class="text-sm font-medium text-foreground">Content</Text>
            <TextInput
              multiline
              height={288}
              value={content()}
              onChange={(e) => content.set(e.value)}
              placeholder="Write the prompt…"
              accessibilityLabel="Prompt content"
              class="w-full"
            />
          </View>
        </View>
      </Sheet>
    </View>
  );
}

function PromptRow(props: {
  prompt: Prompt;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const copied = signal(false);

  const copy = async () => {
    await Clipboard.writeText(props.prompt.content);
    copied.set(true);
    setTimeout(() => copied.set(false), 1200);
  };

  return (
    <View class="flex-row items-center gap-3 rounded-xl border border-border bg-card p-3">
      <KubaiIcon name="save" size={18} />
      <View class="flex-1 gap-0.5">
        <View class="flex-row items-center gap-2">
          <Text
            class={`rounded px-1.5 py-0.5 text-[10px] ${props.prompt.kind === "negative" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}
          >
            {props.prompt.kind === "negative" ? "负向" : "正向"}
          </Text>
          <Text class="flex-1 text-sm text-foreground" style={{ numberOfLines: 1 }}>
            {deriveTitle(props.prompt.content)}
          </Text>
        </View>
        <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
          {preview(props.prompt.content) || "(empty)"}
        </Text>
      </View>
      <Button
        size="sm"
        variant={copied() ? "primary" : "secondary"}
        icon={copied() ? "circle-check" : undefined}
        accessibilityLabel={`Copy ${props.prompt.title}`}
        testID={`prompt-copy-${props.prompt.id}`}
        onPress={() => void copy()}
      >
        {copied() ? "Copied" : "Copy"}
      </Button>
      <Button
        size="sm"
        variant="secondary"
        icon="eye"
        accessibilityLabel={`Edit ${props.prompt.title}`}
        onPress={props.onEdit}
      >
        Edit
      </Button>
      <Button
        size="sm"
        variant="danger"
        icon="trash-inverse"
        accessibilityLabel={`Delete ${props.prompt.title}`}
        onPress={props.onDelete}
      >
        Delete
      </Button>
    </View>
  );
}
