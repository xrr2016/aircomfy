import { List, openUrl, signal, Text, View } from "nsh";
import { Tree, type TreeItem } from "nsh/base";
import { Badge, Button, Card, ConfirmOverlay, Empty, IconButton, KubaiIcon, Segmented, Spinner, TextInput } from "../ui";import {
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

const SOURCES: readonly { value: ModelSource; label: string }[] = [
  { value: "hf-mirror", label: "HF mirror" },
  { value: "modelscope", label: "ModelScope" },
  { value: "hf", label: "HF" },
  { value: "gitcode", label: "GitCode" },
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
        notice.set(`Added ${result.imported} file${result.imported === 1 ? "" : "s"} to ${result.folders.join(", ")}`);
      } else {
        notice.set("No model files were added");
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
      if (current === request) error.set("Search failed. Check your connection and try again.");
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
          ? "No weight file in this repository. Open its page instead."
          : "Couldn't resolve the download link.",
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
            items={SOURCES}
            accessibilityLabel="Model source"
          />
          <TextInput
            value={query()}
            onChange={(e) => query.set(e.value)}
            onSubmit={() => void runSearch()}
            placeholder="Model name"
            accessibilityLabel="Model name"
          />
          <Button
            icon="search"
            variant="primary"
            onPress={() => void runSearch()}
            disabled={!query().trim() || searching()}
          >
            Search
          </Button>
          {searched() && <Button variant="ghost" onPress={clear} class="flex-1">Clear</Button>}
        </View>
      )}
      {(importing() || notice()) && (
        <Text class="px-1 text-xs text-muted-foreground">
          {importing() ? "Adding models…" : notice()}
        </Text>
      )}
      <If when={searched()} else={showDuplicates() ? <DuplicatesPanel onBack={() => showDuplicates.set(false)} /> : showOld() ? <OldModelsPanel onBack={() => showOld.set(false)} /> : <InstalledModels onDuplicates={() => showDuplicates.set(true)} onOld={() => showOld.set(true)} />}>
        <View class="flex-1 flex-col gap-2">
          {searching() && <Spinner label="Searching…" />}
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
            <Empty icon="search" title="No models found" hint="Try another name" />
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
          <KubaiIcon name="import" size={28} />
          <Text class="text-sm font-medium text-foreground">Drop model files to add</Text>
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
        Open
      </Button>
      <Button size="sm" variant="secondary" icon="download" onPress={props.onDownload} disabled={props.busy()}>
        Download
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

  return (
    <View class="flex-1 flex-col gap-4">
      <View class="flex-row items-center gap-3">
        <Button icon="sync" variant="secondary" onPress={() => void scanModels()} disabled={scanning()}>
          Rescan
        </Button>
        <Button icon="folder-open" variant="ghost" onPress={() => void openDir(modelsRoot())}>
          Open folder
        </Button>
        <Button icon="search" variant="secondary" onPress={props.onDuplicates}>
          Duplicates
        </Button>
        <Button variant="secondary" onPress={props.onOld}>
          Old models
        </Button>
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {models().reduce((n, g) => n + g.files.length, 0)} files
        </Text>
      </View>
      {scanError() ? (
        <Card class="border-destructive/40">
          <Text class="text-sm text-destructive">{scanError()}</Text>
        </Card>
      ) : null}
      {scanning() && <Spinner label="Scanning models…" />}
      {!scanning() && models().length === 0 && !scanError() && (
        <Empty icon="folder-open" title="No scan yet" hint="Press Rescan to list the models folder" />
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
          accessibilityLabel="Installed models"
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
      <KubaiIcon name={entry.folder ? "folder-open" : "save"} size={16} />
      <Text class="min-w-0 flex-1 text-sm text-foreground" style={{ numberOfLines: 1 }}>
        {entry.label}
      </Text>
      {entry.depth === 0 && (
        <IconButton
          icon="folder-open"
          label={`Open ${entry.label} folder`}
          onPress={() => void openDir(`${modelsRoot()}\\${entry.label}`)}
        />
      )}
    </View>
  );
}

function stamp(ms: number) {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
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
      notice.set(`Deleted ${deleted} duplicate file${deleted === 1 ? "" : "s"}`);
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
          Back
        </Button>
        <Button
          icon="sync"
          variant="primary"
          onPress={() => void scanDuplicates()}
          disabled={dupScanning() || working()}
        >
          Scan duplicates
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
                `Delete ${redundant().length} duplicate files?`,
              )
            }
          >
            Delete all
          </Button>
        )}
      </View>
      {notice() ? <Text class="px-1 text-xs text-muted-foreground">{notice()}</Text> : null}
      {dupError() ? (
        <Card class="border-destructive/40">
          <Text class="text-sm text-destructive">{dupError()}</Text>
        </Card>
      ) : null}
      {dupScanning() && <Spinner label="Comparing model files…" />}
      {!dupScanning() && duplicates().length > 0 && (
        <Text class="px-1 text-xs text-muted-foreground">
          {`${duplicates().length} duplicate group${duplicates().length === 1 ? "" : "s"} · ${redundant().length} redundant file${redundant().length === 1 ? "" : "s"} · ${formatBytes(freeable())} freeable`}
        </Text>
      )}
      {!dupScanning() && duplicates().length === 0 && !dupError() && (
        <Empty icon="search" title="No duplicates" hint="Scan to compare the model folders" />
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
                {`${group().files.length} copies · ${formatBytes(group().files[0].size)} each`}
              </Badge>
              <View class="flex-1" />
              <Text class="text-xs text-muted-foreground">
                {`freeable ${formatBytes((group().files.length - 1) * group().files[0].size)}`}
              </Text>
            </View>
            {group().files.map((file) => (
              <View class="flex-row items-center gap-2">
                <Text class="min-w-0 flex-1 text-sm text-foreground" style={{ numberOfLines: 1 }}>
                  {file.rel}
                </Text>
                <Text class="text-xs text-muted-foreground">{`${file.group} · ${stamp(file.mtimeMs)}`}</Text>
                {keepOf(group()) === file.path ? (
                  <Badge tone="success">Keep</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onPress={() =>
                      keeps.update((current) => ({ ...current, [group().id]: file.path }))
                    }
                  >
                    Set as keep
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
                    `Delete ${copiesOf(group()).length} duplicate file${copiesOf(group()).length === 1 ? "" : "s"}?`,
                  )
                }
              >
                {`Delete ${copiesOf(group()).length} duplicate${copiesOf(group()).length === 1 ? "" : "s"}`}
              </Button>
            </View>
          </Card>
        )}
      />
      {pending() !== null && (
      <ConfirmOverlay
        title={pending()?.title ?? ""}
        description={`Deletes ${pending()?.paths.length ?? 0} duplicate file${(pending()?.paths.length ?? 0) === 1 ? "" : "s"} from the models folders. This cannot be undone.`}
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

const STALE_SORTS: readonly { value: string; label: string }[] = [
  { value: "oldest", label: "Oldest first" },
  { value: "newest", label: "Newest first" },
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
      notice.set(`Deleted ${deleted} old model file${deleted === 1 ? "" : "s"}`);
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
          Back
        </Button>
        <Text class="text-sm text-foreground">Not modified for</Text>
        <TextInput
          value={days()}
          onChange={(e) => days.set(e.value)}
          onSubmit={() => void scanStaleModels(threshold())}
          class="w-16"
          accessibilityLabel="Days"
        />
        <Text class="text-sm text-foreground">days</Text>
        <Segmented
          value={sort()}
          onChange={(value) => sort.set(value)}
          items={STALE_SORTS}
          accessibilityLabel="Sort"
        />
        <Button
          icon="sync"
          variant="primary"
          onPress={() => void scanStaleModels(threshold())}
          disabled={staleScanning() || working()}
        >
          Scan old models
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
                `Delete ${staleModels().length} old model files?`,
              )
            }
          >
            Delete all
          </Button>
        )}
      </View>
      {notice() ? <Text class="px-1 text-xs text-muted-foreground">{notice()}</Text> : null}
      {staleError() ? (
        <Card class="border-destructive/40">
          <Text class="text-sm text-destructive">{staleError()}</Text>
        </Card>
      ) : null}
      {staleScanning() && <Spinner label="Checking model files…" />}
      {!staleScanning() && staleModels().length > 0 && (
        <Text class="px-1 text-xs text-muted-foreground">
          {`${staleModels().length} old model${staleModels().length === 1 ? "" : "s"} · ${formatBytes(total())}`}
        </Text>
      )}
      {!staleScanning() && staleModels().length === 0 && !staleError() && (
        <Empty icon="search" title="No old models" hint={`Nothing untouched for ${threshold()} days`} />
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
                {`${model().group} · ${stamp(model().mtimeMs)} · ${model().days} days ago · ${formatBytes(model().size)}`}
              </Text>
            </View>
            <Button
              size="sm"
              variant="danger"
              icon="trash-inverse"
              disabled={working()}
              onPress={() => ask([model().path], `Delete ${model().rel}?`)}
            >
              Delete
            </Button>
          </Card>
        )}
      />
      {pending() !== null && (
      <ConfirmOverlay
        title={pending()?.title ?? ""}
        description={`Deletes ${pending()?.paths.length ?? 0} model file${(pending()?.paths.length ?? 0) === 1 ? "" : "s"} from the models folders. This cannot be undone.`}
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
