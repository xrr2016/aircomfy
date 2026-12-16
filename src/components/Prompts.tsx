import { Clipboard, effect, Scroll, signal, Text, View } from "nsh";
import { t } from "nsh/i18n";
import { Checkbox } from "shadcn-nsh/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "shadcn-nsh/table";
import { Button, ConfirmOverlay, Empty, Segmented, TextInput } from "../ui";
import { addPrompt, deletePrompt, prompts, setPromptContent, setPromptTitle } from "../features/prompts";
import type { Prompt, PromptKind } from "../features/prompts";

const kindItems = () => [
  { value: "positive", label: t("prompts.kindPositive") },
  { value: "negative", label: t("prompts.kindNegative") },
] as const;

export function Prompts() {
  const query = signal("");
  const open = signal(false);
  const kind = signal<PromptKind>("positive");
  const title = signal("");
  const content = signal("");
  const error = signal("");
  const selected = signal<ReadonlySet<string>>(new Set());
  const pending = signal<{ title: string; description: string; run: () => Promise<void> } | null>(null);

  const filtered = () => {
    const q = query().trim().toLowerCase();
    if (!q) return prompts();
    return prompts().filter((p) => p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q));
  };

  effect(() => {
    const visible = new Set(filtered().map((p) => p.id));
    const kept = [...selected()].filter((id) => visible.has(id));
    if (kept.length !== selected().size) selected.set(new Set(kept));
  });

  const startNew = () => {
    kind.set("positive");
    title.set("");
    content.set("");
    error.set("");
    open.set(true);
  };

  const save = async () => {
    if (!title().trim()) {
      error.set(t("prompts.titleError"));
      return;
    }
    if (!content().trim()) {
      error.set(t("prompts.emptyError"));
      return;
    }
    await addPrompt(title().trim(), content(), kind());
    open.set(false);
  };

  const remove = (p: Prompt) => {
    pending.set({
      title: t("prompts.deleteTitle"),
      description: p.title,
      run: async () => {
        await deletePrompt(p.id);
      },
    });
  };

  const toggleOne = (id: string, checked: boolean) => {
    const next = new Set(selected());
    if (checked) next.add(id);
    else next.delete(id);
    selected.set(next);
  };

  const toggleAll = (checked: boolean) => {
    selected.set(checked ? new Set(filtered().map((p) => p.id)) : new Set());
  };

  const allSelected = () => filtered().length > 0 && filtered().every((p) => selected().has(p.id));
  const someSelected = () => selected().size > 0 && !allSelected();

  const removeSelected = () => {
    const ids = [...selected()];
    if (ids.length === 0) return;
    pending.set({
      title: t("prompts.deleteManyTitle", { count: ids.length }),
      description: t("prompts.deleteDesc"),
      run: async () => {
        for (const id of ids) await deletePrompt(id);
        selected.set(new Set());
      },
    });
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
        {selected().size > 0 && (
          <Button
            icon="trash-inverse"
            variant="danger"
            onPress={() => removeSelected()}
            testID="prompt-delete-selected"
          >
            {t("prompts.deleteSelected", { count: selected().size })}
          </Button>
        )}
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
              disabled={!title().trim() || !content().trim()}
              testID="prompt-save"
            >
              {t("common.save")}
            </Button>
          </View>

          {error() ? <Text class="text-xs text-destructive">{error()}</Text> : null}

          <TextInput
            value={title()}
            onChange={(e) => title.set(e.value)}
            placeholder={t("prompts.titlePlaceholder")}
            accessibilityLabel={t("prompts.titleA11y")}
            class="w-full"
          />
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
        filtered().length > 0 && (
          <Scroll class="flex-1">
            <Table class="w-full" accessibilityLabel={t("prompts.tableA11y")}>
              <TableHeader>
                <TableRow>
                  <TableHead class="w-10">
                    <Checkbox
                      checked={allSelected() ? true : someSelected() ? "indeterminate" : false}
                      onCheckedChange={(checked) => toggleAll(checked === true)}
                      accessibilityLabel={t("prompts.selectAll")}
                      testID="prompt-select-all"
                    />
                  </TableHead>
                  <TableHead class="w-24">{t("prompts.colKind")}</TableHead>
                  <TableHead class="w-56">{t("prompts.colTitle")}</TableHead>
                  <TableHead class="flex-1">{t("prompts.colContent")}</TableHead>
                  <TableHead class="w-56" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered().map((p) => (
                  <TableRow selected={selected().has(p.id)}>
                    <TableCell class="w-10">
                      <Checkbox
                        checked={selected().has(p.id)}
                        onCheckedChange={(checked) => toggleOne(p.id, checked === true)}
                        accessibilityLabel={t("prompts.selectA11y", { title: p.title })}
                        testID={`prompt-select-${p.id}`}
                      />
                    </TableCell>
                    <TableCell class="w-24">
                      <Text
                        class={`rounded px-1.5 py-0.5 text-xs ${p.kind === "negative" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}
                      >
                        {p.kind === "negative" ? t("prompts.kindNegative") : t("prompts.kindPositive")}
                      </Text>
                    </TableCell>
                    <TableCell class="w-56">
                      <TitleInput prompt={p} />
                    </TableCell>
                    <TableCell class="min-w-0 flex-1">
                      <ContentInput prompt={p} />
                    </TableCell>
                    <TableCell class="w-56">
                      <View class="flex-row justify-end gap-1.5">
                        <PromptActions prompt={p} onDelete={() => remove(p)} />
                      </View>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Scroll>
        )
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

// Edits stay in a local draft while the input has focus and commit on blur or
// Enter; writing through on every keystroke replaces the prompts signal and
// remounts the row, dropping focus mid-typing.
function TitleInput(props: { prompt: Prompt }) {
  const draft = signal(props.prompt.title);
  const commit = () => {
    const next = draft().trim();
    if (!next) {
      draft.set(props.prompt.title);
      return;
    }
    if (next !== props.prompt.title) void setPromptTitle(props.prompt.id, next);
  };
  return (
    <TextInput
      value={draft()}
      onChange={(e) => draft.set(e.value)}
      onBlur={commit}
      onSubmit={commit}
      accessibilityLabel={t("prompts.titleEditA11y", { title: props.prompt.title })}
      class="w-full"
    />
  );
}

function ContentInput(props: { prompt: Prompt }) {
  const draft = signal(props.prompt.content);
  const commit = () => {
    if (draft() !== props.prompt.content) void setPromptContent(props.prompt.id, draft());
  };
  return (
    <TextInput
      multiline
      height={64}
      value={draft()}
      onChange={(e) => draft.set(e.value)}
      onBlur={commit}
      placeholder={t("prompts.placeholder")}
      accessibilityLabel={t("prompts.editA11y", { title: props.prompt.title })}
      class="min-h-0 py-1.5"
    />
  );
}

function PromptActions(props: { prompt: Prompt; onDelete: () => void }) {
  const copied = signal(false);

  const copy = async () => {
    await Clipboard.writeText(props.prompt.content);
    copied.set(true);
    setTimeout(() => copied.set(false), 1200);
  };

  return (
    <>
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
    </>
  );
}
