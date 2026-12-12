import { Clipboard, List, signal, Text, View } from "nsh";
import { AlertDialog, Sheet } from "nsh/base";
import { Button, Empty, IconButton, KubaiIcon, TextInput } from "../ui";
import { addPrompt, deletePrompt, prompts, updatePrompt } from "../features/prompts";
import type { Prompt } from "../features/prompts";

function preview(content: string): string {
  return content.replace(/\s+/g, " ").trim();
}

export function Prompts() {
  const query = signal("");
  const open = signal(false);
  const editingId = signal<string | null>(null);
  const title = signal("");
  const content = signal("");
  const error = signal("");

  const filtered = () => {
    const q = query().trim().toLowerCase();
    const list = prompts();
    if (!q) return list;
    return list.filter(
      (p) => p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q),
    );
  };

  const startNew = () => {
    editingId.set(null);
    title.set("");
    content.set("");
    error.set("");
    open.set(true);
  };

  const startEdit = (p: Prompt) => {
    editingId.set(p.id);
    title.set(p.title);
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
    if (id) await updatePrompt(id, title(), content());
    else await addPrompt(title(), content());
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
            <Text class="text-sm font-medium text-foreground">Title</Text>
            <TextInput
              value={title()}
              onChange={(e) => title.set(e.value)}
              placeholder="Untitled"
              accessibilityLabel="Prompt title"
              class="w-full"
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
        <Text class="text-sm text-foreground" style={{ numberOfLines: 1 }}>
          {props.prompt.title}
        </Text>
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
