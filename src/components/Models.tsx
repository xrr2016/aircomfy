import { List, openUrl, signal, Text, View } from "nsh";
import { Badge, Button, Card, Empty, Segmented, Spinner, TextInput } from "../ui";
import {
  hitMetadata,
  modelPageUrl,
  models,
  modelsRoot,
  NO_WEIGHT_FILE,
  openDir,
  scanError,
  scanModels,
  scanning,
  searchModels,
  weightDownloadUrl,
} from "../comfy";
import type { ModelGroup, ModelHit, ModelSource } from "../comfy";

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
  let request = 0;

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
    <View class="flex-1 flex-col gap-3">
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
      <If when={searched()} else={<InstalledModels />}>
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

function InstalledModels() {
  return (
    <View class="flex-1 flex-col gap-4">
      <View class="flex-row items-center gap-3">
        <Button icon="sync" variant="secondary" onPress={() => void scanModels()} disabled={scanning()}>
          Rescan
        </Button>
        <Button icon="folder-open" variant="ghost" onPress={() => void openDir(modelsRoot())}>
          Open folder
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
      <List
        class="flex-1"
        each={models()}
        keyExtractor={(g) => g.name}
        contentClass="gap-3"
        children={(g) => <ModelGroupRow group={g()} />}
      />
    </View>
  );
}

function ModelGroupRow(props: { group: ModelGroup }) {
  const g = props.group;
  return (
    <Card>
      <View class="mb-2 flex-row items-center justify-between">
        <Text class="text-sm font-semibold text-foreground">{g.name}</Text>
        <Badge>{String(g.files.length)}</Badge>
      </View>
      {g.files.slice(0, 8).map((f) => (
        <Text class="text-xs text-muted-foreground">{f}</Text>
      ))}
      {g.files.length > 8 && (
        <Text class="text-xs text-muted-foreground/60">{`…and ${g.files.length - 8} more`}</Text>
      )}
    </Card>
  );
}
