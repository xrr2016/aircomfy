import { List, locale, openUrl, signal, Text, View } from "nsh";
import { t } from "nsh/i18n";
import { Tree, type TreeItem } from "nsh/base";
import { Badge, Button, Card, ConfirmOverlay, Empty, Icon, IconButton, Segmented, Spinner, TextInput } from "../ui";import {
  DEFAULT_STALE_DAYS,
  deleteDuplicateFiles,
  deleteStaleModels,
  dupError,
  dupScanning,
  duplicates,
  formatBytes,
  hitMetadata,
  importDroppedModels,
  MODEL_EXT,
  modelPageUrl,
  models,
  modelsRoot,
  NO_WEIGHT_FILE,
  openDir,
  scanDuplicates,
  scanError,
  scanModels,
  scanning,
  scanStaleModels,
  searchModels,
  staleError,
  staleModels,
  staleScanning,
  weightDownloadUrl,
} from "../comfy";
import type { ModelDrop, ModelGroup, ModelHit, ModelSource, DuplicateGroup } from "../comfy";

const sources = (): readonly { value: ModelSource; label: string }[] => [
  { value: "hf-mirror", label: t("models.sourceHfMirror") },
  { value: "modelscope", label: "ModelScope" },
  { value: "hf", label: "HF" },
  { value: "gitcode", label: "GitCode" },
  { value: "civitai", label: "Civitai" },
];

export function Models() {
  const source = signal<ModelSource>("hf-mirror");
  const query = signal("");
  const hits = signal<ModelHit[]>([]);
  const searching = signal(false);
  const error = signal("");
  const searched = signal(false);
  const downloading = signal<string | null>(null);
  const dropping = signal(false);
  const importing = signal(false);
  const notice = signal("");
  const showDuplicates = signal(false);
  const showOld = signal(false);
  let request = 0;

  async function runDrop(e: ModelDrop) {
    if (importing()) return;
    importing.set(true);
    notice.set("");
    try {
      const result = await importDroppedModels(e);
      if (result.imported > 0) {
        searched.set(false);
        query.set("");
        notice.set(
          result.imported === 1
            ? t("models.addedOne", { folders: result.folders.join(", ") })
            : t("models.addedMany", { count: result.imported, folders: result.folders.join(", ") }),
        );
      } else {
        notice.set(t("models.noFilesAdded"));
      }
    } catch (err) {
      notice.set(err instanceof Error ? err.message : String(err));
    } finally {
      importing.set(false);
    }
  }

  async function runSearch() {
    const q = query().trim();
    if (!q || searching()) return;
    const current = ++request;
    searching.set(true);
    error.set("");
    hits.set([]);
    searched.set(true);
    try {
      const found = await searchModels(source(), q);
      if (current === request) hits.set(found);
    } catch {
      if (current === request) error.set(t("models.searchFailed"));
    } finally {
      if (current === request) searching.set(false);
    }
  }

  async function download(hit: ModelHit) {
    if (downloading() !== null) return;
    downloading.set(hit.id);
    error.set("");
    try {
      await openUrl(await weightDownloadUrl(hit));
    } catch (e) {
      error.set(
        e instanceof Error && e.message === NO_WEIGHT_FILE
          ? t("models.noWeight")
          : t("models.resolveFailed"),
      );
    } finally {
      downloading.set(null);
    }
  }

  function setSource(value: string) {
    const next = value as ModelSource;
    if (next === source()) return;
    request += 1;
    source.set(next);
    searched.set(false);
    hits.set([]);
    error.set("");
    searching.set(false);
  }

  function clear() {
    request += 1;
    searched.set(false);
    hits.set([]);
    error.set("");
    query.set("");
  }

  return (
    <View
      class="flex-1 flex-col gap-3"
      onFileDragEnter={(e) => {
        if (e.uris.some((uri) => MODEL_EXT.test(uri))) dropping.set(true);
      }}
      onFileDragLeave={() => dropping.set(false)}
      onFileDrop={(e) => {
        dropping.set(false);
        if (e.uris.length === 0 && e.files.length === 0) return;
        void runDrop(e);
      }}
    >
      {!showDuplicates() && !showOld() && (
        <View class="flex-row items-center gap-2">
          <Segmented
            value={source()}
            onChange={setSource}
            items={sources()}
            accessibilityLabel={t("models.sourceA11y")}
          />
          <TextInput
            value={query()}
            onChange={(e) => query.set(e.value)}
            onSubmit={() => void runSearch()}
            placeholder={t("models.searchPlaceholder")}
            accessibilityLabel={t("models.searchA11y")}
          />
          <Button
            icon="search"
            variant="primary"
            onPress={() => void runSearch()}
            disabled={!query().trim() || searching()}
          >
            {t("common.search")}
          </Button>
          {searched() && <Button variant="ghost" onPress={clear} class="flex-1">{t("common.clear")}</Button>}
        </View>
      )}
      {(importing() || notice()) && (
        <Text class="px-1 text-xs text-muted-foreground">
          {importing() ? t("models.adding") : notice()}
        </Text>
      )}
      <If when={searched()} else={showDuplicates() ? <DuplicatesPanel onBack={() => showDuplicates.set(false)} /> : showOld() ? <OldModelsPanel onBack={() => showOld.set(false)} /> : <InstalledModels onDuplicates={() => showDuplicates.set(true)} onOld={() => showOld.set(true)} />}>
        <View class="flex-1 flex-col gap-2">
          {searching() && <Spinner label={t("models.searching")} />}
          {error() ? <Text class="px-1 text-sm text-destructive">{error()}</Text> : null}
          {!searching() && hits().length > 0 && (
            <List
              class="flex-1"
              each={hits()}
              keyExtractor={(h) => h.id}
              contentClass="gap-2"
              children={(hit) => (
                <SearchResultRow
                  hit={hit}
                  busy={() => downloading() !== null}
                  onOpen={() => void openUrl(modelPageUrl(hit()))}
                  onDownload={() => void download(hit())}
                />
              )}
            />
          )}
          {!searching() && hits().length === 0 && !error() && (
            <Empty icon="search" title={t("models.emptyResultsTitle")} hint={t("models.emptyResultsHint")} />
          )}
        </View>
      </If>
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
          <Text class="text-sm font-medium text-foreground">{t("models.drop")}</Text>
        </View>
      )}
    </View>
  );
}

function SearchResultRow(props: {
  hit: () => ModelHit;
  busy: () => boolean;
  onOpen: () => void;
  onDownload: () => void;
}) {
  return (
    <Card class="flex-row items-center gap-3">
      <View class="flex-1 gap-1">
        <Text class="text-sm font-medium text-foreground" style={{ numberOfLines: 1 }}>
          {props.hit().id}
        </Text>
        <Text class="text-xs text-muted-foreground">{hitMetadata(props.hit())}</Text>
      </View>
      <Button size="sm" variant="ghost" icon="external-link" onPress={props.onOpen}>
        {t("common.open")}
      </Button>
      <Button size="sm" variant="secondary" icon="download" onPress={props.onDownload} disabled={props.busy()}>
        {t("common.download")}
      </Button>
    </Card>
  );
}

function InstalledModels(props: { onDuplicates: () => void; onOld: () => void }) {
  // Top-level folders stay open by default, including folders a rescan adds;
  // only what the user explicitly collapses is remembered.
  const collapsed = signal<string[]>([]);
  const groupIds = () => models().map((g) => `dir:${g.name}`);
  const expandedIds = () => groupIds().filter((id) => !collapsed().includes(id));
  const fileCount = () => {
    const count = models().reduce((n, g) => n + g.files.length, 0);
    return count === 1 ? t("models.filesOne") : t("models.filesMany", { count });
  };

  return (
    <View class="flex-1 flex-col gap-4">
      <View class="flex-row items-center gap-3">
        <Button icon="sync" variant="secondary" onPress={() => void scanModels()} disabled={scanning()}>
          {t("common.rescan")}
        </Button>
        <Button icon="folder-open" variant="ghost" onPress={() => void openDir(modelsRoot())}>
          {t("common.openFolder")}
        </Button>
        <Button icon="search" variant="secondary" onPress={props.onDuplicates}>
          {t("models.duplicates")}
        </Button>
        <Button variant="secondary" onPress={props.onOld}>
          {t("models.oldModels")}
        </Button>
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {fileCount()}
        </Text>
      </View>
      {scanError() ? (
        <Card class="border-destructive/40">
          <Text class="text-sm text-destructive">{scanError()}</Text>
        </Card>
      ) : null}
      {scanning() && <Spinner label={t("models.scanning")} />}
      {!scanning() && models().length === 0 && !scanError() && (
        <Empty icon="folder-open" title={t("models.emptyTitle")} hint={t("models.emptyHint")} />
      )}
      {models().length > 0 && (
        <Tree
          items={treeItems(models())}
          expanded={expandedIds()}
          onExpandedChange={({ expanded: next }) =>
            collapsed.set(groupIds().filter((id) => !next.includes(id)))
          }
          onAction={({ id }) => {
            const dir = treeFileDir(id);
            if (dir) void openDir(dir);
          }}
          accessibilityLabel={t("models.installedA11y")}
          class="min-h-0 flex-1 rounded-xl border border-border bg-card"
          listClass="p-1"
          itemClass="group h-8 rounded-md hover:bg-accent selected:bg-primary/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          renderItem={renderTreeRow}
        />
      )}
    </View>
  );
}

const FILE_ID = /^f:([^:]*):(.+)$/;

function treeItems(groups: ModelGroup[]): TreeItem[] {
  return groups.map((g) => ({
    id: `dir:${g.name}`,
    label: g.name,
    children: fileItems(g.name, g.files),
  }));
}

function fileItems(group: string, files: string[]): TreeItem[] {
  const items: TreeItem[] = [];
  const folders = new Map<string, string[]>();
  for (const file of files) {
    const sep = file.indexOf("\\");
    if (sep === -1) {
      items.push({ id: `f:${group}:${file}`, label: file });
    } else {
      const head = file.slice(0, sep);
      const rest = file.slice(sep + 1);
      const list = folders.get(head) ?? [];
      list.push(rest);
      folders.set(head, list);
    }
  }
  for (const [head, rest] of folders) {
    items.push({ id: `f:${group}:${head}`, label: head, children: fileItems(group, rest) });
  }
  return items;
}

/** The folder a tree file id points into, or null when the id is a folder or can't be parsed. */
function treeFileDir(id: string): string | null {
  const match = FILE_ID.exec(id);
  if (!match) return null;
  const [, group, path] = match;
  const sep = path.lastIndexOf("\\");
  const dir = sep === -1 ? "" : path.slice(0, sep);
  return `${modelsRoot()}\\${group}${dir ? `\\${dir}` : ""}`;
}

function renderTreeRow(entry: { id: string; label: string; depth: number; folder: boolean }) {
  return (
    <View class="h-8 flex-row items-center gap-2" style={{ paddingLeft: 6 + entry.depth * 16 }}>
      <Icon name={entry.folder ? "folder-open" : "save"} size={16} />
      <Text class="min-w-0 flex-1 text-sm text-foreground" style={{ numberOfLines: 1 }}>
        {entry.label}
      </Text>
      {entry.depth === 0 && (
        <IconButton
          icon="folder-open"
          label={t("models.openFolderNamed", { name: entry.label })}
          onPress={() => void openDir(`${modelsRoot()}\\${entry.label}`)}
        />
      )}
    </View>
  );
}

function stamp(ms: number) {
  return new Date(ms).toLocaleString(locale(), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DuplicatesPanel(props: { onBack: () => void }) {  const keeps = signal<Record<string, string>>({});
  const working = signal(false);
  const notice = signal("");

  const keepOf = (group: DuplicateGroup) => keeps()[group.id] ?? group.files[0].path;
  const copiesOf = (group: DuplicateGroup) => group.files.filter((f) => f.path !== keepOf(group));
  const redundant = () => duplicates().flatMap((group) => copiesOf(group));
  const freeable = () => redundant().reduce((n, f) => n + f.size, 0);

  const pending = signal<{ title: string; paths: string[] } | null>(null);

  function ask(paths: string[], title: string) {
    if (paths.length === 0) return;
    pending.set({ title, paths });
  }

  async function remove(paths: string[]) {
    working.set(true);
    notice.set("");
    try {
      const deleted = await deleteDuplicateFiles(paths);
      keeps.set({});
      notice.set(deleted === 1 ? t("models.dup.deletedOne") : t("models.dup.deletedMany", { count: deleted }));
      await scanModels();
    } catch (e) {
      notice.set(e instanceof Error ? e.message : String(e));
    } finally {
      working.set(false);
    }
  }

  return (
    <View class="flex-1 flex-col gap-3">
      <View class="flex-row items-center gap-2">
        <Button icon="folder-open" variant="ghost" onPress={props.onBack}>
          {t("common.back")}
        </Button>
        <Button
          icon="sync"
          variant="primary"
          onPress={() => void scanDuplicates()}
          disabled={dupScanning() || working()}
        >
          {t("models.dup.scan")}
        </Button>
        <View class="flex-1" />
        {redundant().length > 0 && (
          <Button
            icon="trash-inverse"
            variant="danger"
            disabled={working()}
            onPress={() =>
              ask(
                redundant().map((f) => f.path),
                redundant().length === 1
                  ? t("models.dup.deleteTitleOne")
                  : t("models.dup.deleteTitleMany", { count: redundant().length }),
              )
            }
          >
            {t("models.dup.deleteAll")}
          </Button>
        )}
      </View>
      {notice() ? <Text class="px-1 text-xs text-muted-foreground">{notice()}</Text> : null}
      {dupError() ? (
        <Card class="border-destructive/40">
          <Text class="text-sm text-destructive">{dupError()}</Text>
        </Card>
      ) : null}
      {dupScanning() && <Spinner label={t("models.dup.comparing")} />}
      {!dupScanning() && duplicates().length > 0 && (
        <Text class="px-1 text-xs text-muted-foreground">
          {t("models.dup.summary", {
            groups: duplicates().length,
            redundant: redundant().length,
            size: formatBytes(freeable()),
          })}
        </Text>
      )}
      {!dupScanning() && duplicates().length === 0 && !dupError() && (
        <Empty icon="search" title={t("models.dup.emptyTitle")} hint={t("models.dup.emptyHint")} />
      )}
      <List
        class="flex-1"
        each={duplicates()}
        keyExtractor={(group) => group.id}
        contentClass="gap-2"
        children={(group) => (
          <Card class="gap-2">
            <View class="flex-row items-center gap-2">
              <Badge tone="warning">
                {t("models.dup.copies", {
                  count: group().files.length,
                  size: formatBytes(group().files[0].size),
                })}
              </Badge>
              <View class="flex-1" />
              <Text class="text-xs text-muted-foreground">
                {t("models.dup.freeable", {
                  size: formatBytes((group().files.length - 1) * group().files[0].size),
                })}
              </Text>
            </View>
            {group().files.map((file) => (
              <View class="flex-row items-center gap-2">
                <Text class="min-w-0 flex-1 text-sm text-foreground" style={{ numberOfLines: 1 }}>
                  {file.rel}
                </Text>
                <Text class="text-xs text-muted-foreground">{`${file.group} · ${stamp(file.mtimeMs)}`}</Text>
                {keepOf(group()) === file.path ? (
                  <Badge tone="success">{t("models.dup.keep")}</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onPress={() =>
                      keeps.update((current) => ({ ...current, [group().id]: file.path }))
                    }
                  >
                    {t("models.dup.setKeep")}
                  </Button>
                )}
              </View>
            ))}
            <View class="flex-row items-center justify-end">
              <Button
                size="sm"
                variant="danger"
                icon="trash-inverse"
                disabled={working()}
                onPress={() =>
                  ask(
                    copiesOf(group()).map((f) => f.path),
                    copiesOf(group()).length === 1
                      ? t("models.dup.deleteTitleOne")
                      : t("models.dup.deleteTitleMany", { count: copiesOf(group()).length }),
                  )
                }
              >
                {copiesOf(group()).length === 1
                  ? t("models.dup.deleteOne")
                  : t("models.dup.deleteMany", { count: copiesOf(group()).length })}
              </Button>
            </View>
          </Card>
        )}
      />
      {pending() !== null && (
      <ConfirmOverlay
        title={pending()?.title ?? ""}
        description={
          (pending()?.paths.length ?? 0) === 1
            ? t("models.dup.deleteDescOne")
            : t("models.dup.deleteDescMany", { count: pending()?.paths.length ?? 0 })
        }
        busy={working()}
        onConfirm={() => {
          const p = pending();
          pending.set(null);
          if (p) void remove(p.paths);
        }}
        onCancel={() => pending.set(null)}
      />
      )}
    </View>
  );
}

const staleSorts = (): readonly { value: string; label: string }[] => [
  { value: "oldest", label: t("models.old.oldest") },
  { value: "newest", label: t("models.old.newest") },
];

function OldModelsPanel(props: { onBack: () => void }) {
  const days = signal(String(DEFAULT_STALE_DAYS));
  const sort = signal("oldest");
  const working = signal(false);
  const notice = signal("");

  const list = () => {
    const items = [...staleModels()];
    return sort() === "oldest" ? items : items.reverse();
  };
  const total = () => staleModels().reduce((n, m) => n + m.size, 0);
  const threshold = () => {
    const value = Number.parseInt(days(), 10);
    return Number.isFinite(value) && value >= 0 ? value : DEFAULT_STALE_DAYS;
  };

  const pending = signal<{ title: string; paths: string[] } | null>(null);

  function ask(paths: string[], title: string) {
    if (paths.length === 0) return;
    pending.set({ title, paths });
  }

  async function remove(paths: string[]) {
    working.set(true);
    notice.set("");
    try {
      const deleted = await deleteStaleModels(paths);
      notice.set(deleted === 1 ? t("models.old.deletedOne") : t("models.old.deletedMany", { count: deleted }));
      await scanModels();
    } catch (e) {
      notice.set(e instanceof Error ? e.message : String(e));
    } finally {
      working.set(false);
    }
  }

  return (
    <View class="flex-1 flex-col gap-3">
      <View class="flex-row items-center gap-2">
        <Button icon="folder-open" variant="ghost" onPress={props.onBack}>
          {t("common.back")}
        </Button>
        <Text class="text-sm text-foreground">{t("models.old.notModified")}</Text>
        <TextInput
          value={days()}
          onChange={(e) => days.set(e.value)}
          onSubmit={() => void scanStaleModels(threshold())}
          class="w-16"
          accessibilityLabel={t("models.old.daysA11y")}
        />
        <Text class="text-sm text-foreground">{t("models.old.days")}</Text>
        <Segmented
          value={sort()}
          onChange={(value) => sort.set(value)}
          items={staleSorts()}
          accessibilityLabel={t("models.old.sortA11y")}
        />
        <Button
          icon="sync"
          variant="primary"
          onPress={() => void scanStaleModels(threshold())}
          disabled={staleScanning() || working()}
        >
          {t("models.old.scan")}
        </Button>
        <View class="flex-1" />
        {staleModels().length > 0 && (
          <Button
            icon="trash-inverse"
            variant="danger"
            disabled={working()}
            onPress={() =>
              ask(
                staleModels().map((m) => m.path),
                t("models.old.deleteManyTitle", { count: staleModels().length }),
              )
            }
          >
            {t("models.dup.deleteAll")}
          </Button>
        )}
      </View>
      {notice() ? <Text class="px-1 text-xs text-muted-foreground">{notice()}</Text> : null}
      {staleError() ? (
        <Card class="border-destructive/40">
          <Text class="text-sm text-destructive">{staleError()}</Text>
        </Card>
      ) : null}
      {staleScanning() && <Spinner label={t("models.old.checking")} />}
      {!staleScanning() && staleModels().length > 0 && (
        <Text class="px-1 text-xs text-muted-foreground">
          {staleModels().length === 1
            ? t("models.old.summaryOne", { size: formatBytes(total()) })
            : t("models.old.summaryMany", { count: staleModels().length, size: formatBytes(total()) })}
        </Text>
      )}
      {!staleScanning() && staleModels().length === 0 && !staleError() && (
        <Empty
          icon="search"
          title={t("models.old.emptyTitle")}
          hint={t("models.old.emptyHint", { count: threshold() })}
        />
      )}
      <List
        class="flex-1"
        each={list()}
        keyExtractor={(model) => model.path}
        contentClass="gap-2"
        children={(model) => (
          <Card class="flex-row items-center gap-3">
            <View class="flex-1 gap-0.5">
              <Text class="text-sm font-medium text-foreground" style={{ numberOfLines: 1 }}>
                {model().rel}
              </Text>
              <Text class="text-xs text-muted-foreground">
                {t("models.old.meta", {
                  group: model().group,
                  time: stamp(model().mtimeMs),
                  days: model().days,
                  size: formatBytes(model().size),
                })}
              </Text>
            </View>
            <Button
              size="sm"
              variant="danger"
              icon="trash-inverse"
              disabled={working()}
              onPress={() => ask([model().path], t("models.old.deleteOne", { name: model().rel }))}
            >
              {t("common.delete")}
            </Button>
          </Card>
        )}
      />
      {pending() !== null && (
      <ConfirmOverlay
        title={pending()?.title ?? ""}
        description={
          (pending()?.paths.length ?? 0) === 1
            ? t("models.old.deleteDescOne")
            : t("models.old.deleteDescMany", { count: pending()?.paths.length ?? 0 })
        }
        busy={working()}
        onConfirm={() => {
          const p = pending();
          pending.set(null);
          if (p) void remove(p.paths);
        }}
        onCancel={() => pending.set(null)}
      />
      )}
    </View>
  );
}
