import { Clipboard, List, signal, Text, View } from "nsh";
import { t } from "nsh/i18n";
import { Sheet } from "nsh/base";
import { Button, ConfirmOverlay, Empty, Icon, Segmented, TextInput } from "../ui";
import { addPrompt, deletePrompt, deriveTitle, prompts, setPromptContent } from "../features/prompts";
import type { Prompt, PromptKind } from "../features/prompts";

const kindItems = () => [
  { value: "positive", label: t("prompts.kindPositive") },
  { value: "negative", label: t("prompts.kindNegative") },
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
      error.set(t("prompts.emptyError"));
      return;
    }
    await addPrompt(content(), kind());
    open.set(false);
  };

  const remove = async (p: Prompt) => {
    pending.set(p);
  };

  const countText = () => {
    const count = prompts().length;
    return count === 1 ? t("prompts.countOne") : t("prompts.countMany", { count });
  };

  return (
    <View class="flex-1 gap-4">
      <View class="flex-row items-center gap-3">
        <Button icon="save" variant="primary" onPress={startNew} testID="prompt-new">
          {t("prompts.new")}
        </Button>
        <TextInput
          value={query()}
          onChange={(e) => query.set(e.value)}
          placeholder={t("prompts.search")}
          accessibilityLabel={t("prompts.search")}
          class="w-64 shrink-0"
        />
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {countText()}
        </Text>
      </View>

      {prompts().length === 0 && (
        <Empty icon="save" title={t("prompts.emptyTitle")} hint={t("prompts.emptyHint")} />
      )}
      {prompts().length > 0 && filtered().length === 0 && (
        <Empty icon="search" title={t("prompts.noMatchesTitle")} hint={t("prompts.noMatchesHint")} />
      )}

      {open() ? (
        <View class="flex-1 gap-3">
          <View class="flex-row items-center gap-3">
            <Text class="text-sm font-semibold text-foreground">
              {t("prompts.newTitle")}
            </Text>
            <View class="flex-1" />
            <Button variant="ghost" onPress={() => open.set(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              icon="circle-check"
              variant="primary"
              onPress={() => void save()}
              disabled={!content().trim()}
              testID="prompt-save"
            >
              {t("common.save")}
            </Button>
          </View>

          {error() ? <Text class="text-xs text-destructive">{error()}</Text> : null}

          <Segmented
            value={kind()}
            onChange={(v) => kind.set(v as PromptKind)}
            items={kindItems()}
            accessibilityLabel={t("prompts.kindA11y")}
            class="self-start"
          />

          <TextInput
            multiline
            height={288}
            value={content()}
            onChange={(e) => content.set(e.value)}
            placeholder={t("prompts.placeholder")}
            accessibilityLabel={t("prompts.contentA11y")}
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
        title={t("prompts.deleteTitle")}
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
      <Icon name="save" size={18} />
      <View class="w-64 shrink-0 gap-0.5">
        <View class="flex-row items-center gap-2">
          <Text
            class={`rounded px-1.5 py-0.5 text-[10px] ${props.prompt.kind === "negative" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}
          >
            {props.prompt.kind === "negative" ? t("prompts.kindNegative") : t("prompts.kindPositive")}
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
        placeholder={t("prompts.placeholder")}
        accessibilityLabel={t("prompts.editA11y", { title: props.prompt.title })}
        class="min-h-0 flex-1 py-1.5"
      />
      <Button
        size="sm"
        variant={copied() ? "primary" : "secondary"}
        icon={copied() ? "circle-check" : undefined}
        accessibilityLabel={t("prompts.copyA11y", { title: props.prompt.title })}
        testID={`prompt-copy-${props.prompt.id}`}
        onPress={() => void copy()}
      >
        {copied() ? t("common.copied") : t("common.copy")}
      </Button>
      <Button
        size="sm"
        variant="danger"
        icon="trash-inverse"
        accessibilityLabel={t("prompts.deleteA11y", { title: props.prompt.title })}
        onPress={props.onDelete}
      >
        {t("common.delete")}
      </Button>
    </View>
  );
}
