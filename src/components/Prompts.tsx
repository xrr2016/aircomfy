import { Clipboard, List, signal, Text, View } from "nsh";
import { Sheet } from "nsh/base";
import { Button, ConfirmOverlay, Empty, KubaiIcon, Segmented, TextInput } from "../ui";
import { addPrompt, deletePrompt, deriveTitle, prompts, setPromptContent } from "../features/prompts";
import type { Prompt, PromptKind } from "../features/prompts";

const KIND_ITEMS = [
  { value: "positive", label: "正向" },
  { value: "negative", label: "负向" },
] as const;

export function Prompts() {
  const query = signal("");
  const open = signal(false);
  const kind = signal<PromptKind>("positive");
  const content = signal("");
  const error = signal("");
  const pending = signal<Prompt | null>(null);

  const filtered = () => {
    const q = query().trim().toLowerCase();
    const list = prompts();
    if (!q) return list;
    return list.filter((p) => p.content.toLowerCase().includes(q));
  };

  const startNew = () => {
    kind.set("positive");
    content.set("");
    error.set("");
    open.set(true);
  };

  const save = async () => {
    if (!content().trim()) {
      error.set("Prompt content can't be empty");
      return;
    }
    await addPrompt(content(), kind());
    open.set(false);
  };

  const remove = async (p: Prompt) => {
    pending.set(p);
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

      {open() ? (
        <View class="flex-1 gap-3">
          <View class="flex-row items-center gap-3">
            <Text class="text-sm font-semibold text-foreground">
              New prompt
            </Text>
            <View class="flex-1" />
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
          </View>

          {error() ? <Text class="text-xs text-destructive">{error()}</Text> : null}

          <Segmented
            value={kind()}
            onChange={(v) => kind.set(v as PromptKind)}
            items={KIND_ITEMS}
            accessibilityLabel="Prompt kind"
            class="self-start"
          />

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
      ) : (
        <List
          class="flex-1"
          each={filtered()}
          keyExtractor={(p) => p.id}
          contentClass="gap-3"
          children={(p) => <PromptRow prompt={p()} onDelete={() => void remove(p())} />}
        />
      )}
      {pending() !== null && (
      <ConfirmOverlay
        title="Delete prompt?"
        description={pending()?.title ?? ""}
        onConfirm={() => {
          const p = pending();
          pending.set(null);
          if (p) void deletePrompt(p.id);
        }}
        onCancel={() => pending.set(null)}
      />
      )}
    </View>
  );
}

function PromptRow(props: { prompt: Prompt; onDelete: () => void }) {
  const copied = signal(false);

  const copy = async () => {
    await Clipboard.writeText(props.prompt.content);
    copied.set(true);
    setTimeout(() => copied.set(false), 1200);
  };

  return (
    <View class="flex-row items-center gap-3 rounded-xl border border-border bg-card p-3">
      <KubaiIcon name="save" size={18} />
      <View class="w-64 shrink-0 gap-0.5">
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
      </View>
      <TextInput
        multiline
        height={64}
        value={props.prompt.content}
        onChange={(e) => void setPromptContent(props.prompt.id, e.value)}
        placeholder="Write the prompt…"
        accessibilityLabel={`Edit ${props.prompt.title}`}
        class="min-h-0 flex-1 py-1.5"
      />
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
