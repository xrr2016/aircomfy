import { computed, effect, Image, Scroll, signal, Text, Video, View } from "nsh";
import { t } from "nsh/i18n";
import { Sheet, Tree, type TreeItem } from "nsh/base";
import { Button, CardButton, ConfirmOverlay, Empty, IconButton, Segmented, Spinner } from "../ui";
import {
  deleteOutput,
  openDir,
  outputs,
  outputsError,
  outputsRoot,
  outputsScanning,
  readOutputMeta,
  scanOutputs,
} from "../comfy";
import type { OutputFile } from "../comfy";

/** Sampling parameters shown under the preview, from the PNG's `prompt` chunk. */
type GenParams = {
  model?: string;
  prompt?: string;
  sampler?: string;
  scheduler?: string;
  steps?: number;
  cfg?: number;
  seed?: number;
};

/** Walks an `inputs` link like `["6", 0]` to its source node. */
function linkedNode(prompt: Record<string, any>, input: unknown): any | undefined {
  if (!Array.isArray(input)) return undefined;
  return prompt[input[0]];
}

function loaderName(prompt: Record<string, any>, input: unknown, depth = 0): string | undefined {
  const node = linkedNode(prompt, input);
  if (!node || depth > 4) return undefined;
  const inputs = node.inputs ?? {};
  const name =
    inputs.ckpt_name ?? inputs.unet_name ?? inputs.lora_name ?? inputs.vae_name ?? inputs.model_name;
  if (typeof name === "string") return name;
  return loaderName(prompt, inputs.model, depth + 1);
}

/** Extracts the sampler settings ComfyUI writes into the PNG's `prompt` chunk. */
function parseGenParams(promptText: string | undefined): GenParams | undefined {
  if (!promptText) return undefined;
  let prompt: Record<string, any>;
  try {
    const parsed = JSON.parse(promptText);
    prompt = parsed.nodes ?? parsed;
  } catch {
    return undefined;
  }
  const samplerNode = Object.values(prompt).find((n: any) =>
    String(n?.class_type ?? "").toLowerCase().includes("sampler"),
  ) as any | undefined;
  if (!samplerNode) return undefined;
  const inputs = samplerNode.inputs ?? {};
  const positive = linkedNode(prompt, inputs.positive);
  const positiveText = positive?.inputs?.text;
  return {
    model: loaderName(prompt, inputs.model),
    prompt: typeof positiveText === "string" ? positiveText : undefined,
    sampler: typeof inputs.sampler_name === "string" ? inputs.sampler_name : undefined,
    scheduler: typeof inputs.scheduler === "string" ? inputs.scheduler : undefined,
    steps: typeof inputs.steps === "number" ? inputs.steps : undefined,
    cfg: typeof inputs.cfg === "number" ? inputs.cfg : undefined,
    seed: typeof inputs.seed === "number" ? inputs.seed : Number.isFinite(inputs.seed) ? Number(inputs.seed) : undefined,
  };
}

type Filter = "all" | "image" | "video";

const filters = () => [
  { value: "all", label: t("outputs.filterAll") },
  { value: "image", label: t("outputs.filterImage") },
  { value: "video", label: t("outputs.filterVideo") },
] as const;

/** Height of a tile's caption (name + meta) in points. */
const CAPTION = 52;
const GAP = 12;
const TARGET_COLUMN = 230;
/** Tiles this far outside the viewport stay mounted, so scrolling does not reload them. */
const OVERSCAN = 320;
const FALLBACK_VIEWPORT = 800;
const FALLBACK_COLUMNS = 4;
const AUTO_REFRESH_MS = 2000;

type TileLayout = {
  file: OutputFile;
  top: number;
  height: number;
  mediaHeight: number;
};

type ColumnLayout = {
  index: number;
  height: number;
  tiles: TileLayout[];
};

export function Outputs() {
  const filter = signal<Filter>("all");
  const detail = signal<OutputFile | null>(null);
  const containerWidth = signal(0);
  const scrollY = signal(0);
  const viewportHeight = signal(0);
  const removing = signal(false);
  const folder = signal("");
  const expanded = signal<string[]>([""]);
  const selectedFolder = signal<string | null>("");

  effect(() => {
    void scanOutputs();
    const timer = setInterval(() => void scanOutputs(true), AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  });

  const filtered = () => {
    const kind = filter();
    const dir = folder();
    return outputs().filter(
      (f) => (kind === "all" || f.kind === kind) && (dir === "" || f.subDir === dir),
    );
  };

  /** One node per output subfolder, nested by path; the top node covers the whole root. */
  const folderItems = computed<TreeItem[]>(() => {
    const paths = new Set(outputs().map((f) => f.subDir).filter(Boolean));
    const nodes = new Map<string, TreeItem>();
    const ensure = (id: string): TreeItem => {
      let node = nodes.get(id);
      if (!node) {
        node = { id, label: id.split("\\").pop() ?? id, children: [] };
        nodes.set(id, node);
        const parent = id.includes("\\") ? ensure(id.slice(0, id.lastIndexOf("\\"))) : null;
        (parent ? (parent.children as TreeItem[]) : folderItemsRoot).push(node);
      }
      return node;
    };
    const folderItemsRoot: TreeItem[] = [];
    for (const dir of [...paths].sort()) ensure(dir);
    folderItemsRoot.sort((a, b) => a.label.localeCompare(b.label));
    return [{ id: "", label: t("outputs.folderAll"), children: folderItemsRoot } as TreeItem];
  });

  /** Greedy shortest-column packing: the waterfall of the sorted tiles. */
  const layout = computed(() => {
    const width = containerWidth();
    const count =
      width > 0 ? Math.min(6, Math.max(2, Math.round(width / TARGET_COLUMN))) : FALLBACK_COLUMNS;
    const columnWidth = width > 0 ? (width - GAP * (count - 1)) / count : TARGET_COLUMN;
    const heights = new Array<number>(count).fill(0);
    const columns: TileLayout[][] = Array.from({ length: count }, () => []);
    for (const file of filtered()) {
      const mediaHeight = columnWidth / tileAspect(file);
      const height = mediaHeight + CAPTION;
      const shortest = heights.indexOf(Math.min(...heights));
      columns[shortest].push({ file, top: heights[shortest], height, mediaHeight });
      heights[shortest] += height + GAP;
    }
    return { columns, heights };
  });

  /** Only the tiles near the viewport mount media; the rest of each column is empty space. */
  const visible = computed<ColumnLayout[]>(() => {
    const { columns, heights } = layout();
    const viewport = viewportHeight() > 0 ? viewportHeight() : FALLBACK_VIEWPORT;
    const top = scrollY();
    const from = top - OVERSCAN;
    const to = top + viewport + OVERSCAN;
    return columns.map((column, index) => ({
      index,
      height: heights[index],
      tiles: column.filter((tile) => tile.top + tile.height >= from && tile.top <= to),
    }));
  });

  const remove = async (file: OutputFile) => {
    removing.set(true);
    try {
      await deleteOutput(file);
    } catch (e: any) {
      outputsError.set(String(e?.message ?? e));
    } finally {
      removing.set(false);
      detail.set(null);
    }
  };

  const countText = () => {
    const count = filtered().length;
    return count === 1 ? t("outputs.countOne") : t("outputs.countMany", { count });
  };

  return (
    <View class="flex-1 gap-3" onLayout={(e) => containerWidth.set(e.bounds.size.width)}>
      <View class="flex-row items-center gap-3">
        <Segmented
          value={filter()}
          onChange={(v) => filter.set(v as Filter)}
          items={filters()}
          accessibilityLabel={t("outputs.filterA11y")}
        />
        <Button
          icon="sync"
          variant="secondary"
          onPress={() => void scanOutputs()}
          disabled={outputsScanning()}
        >
          {t("common.refresh")}
        </Button>
        <Button icon="folder-open" variant="ghost" onPress={() => void openDir(outputsRoot())}>
          {t("common.openFolder")}
        </Button>
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {countText()}
        </Text>
      </View>
      {outputsError() ? (
        <View class="rounded-(--radius) border border-destructive/40 bg-destructive/10 p-3">
          <Text class="text-sm text-destructive">{outputsError()}</Text>
        </View>
      ) : null}
      <View class="flex-1 flex-row gap-3">
        <View class="w-56 shrink-0 rounded-(--radius) border border-border bg-card">
          <Tree
            items={folderItems()}
            expanded={expanded()}
            selected={selectedFolder()}
            onExpandedChange={(e) => expanded.set(e.expanded)}
            onSelectedChange={(e) => {
              selectedFolder.set(e.selected);
              folder.set(e.selected ?? "");
            }}
            accessibilityLabel={t("outputs.treeA11y")}
            class="flex-1"
            listClass="p-1"
            itemClass="h-8 rounded-md px-2 hover:bg-accent selected:bg-primary/10"
            renderItem={(entry) => (
              <View
                class="h-8 flex-row items-center gap-1.5"
                style={{ paddingLeft: 4 + entry.depth * 14 }}
              >
                <Text
                  class={`text-xs transition-transform group-aria-expanded:rotate-90 ${entry.folder ? "text-muted-foreground" : "text-transparent"}`}
                >
                  ›
                </Text>
                <Text
                  class={`text-sm ${entry.id === "" ? "font-medium text-foreground" : "text-foreground"}`}
                  style={{ numberOfLines: 1 }}
                >
                  {entry.label}
                </Text>
              </View>
            )}
          />
        </View>
        <View class="flex-1 flex-col gap-3">
        {outputsScanning() && outputs().length === 0 && <Spinner label={t("outputs.scanning")} />}
        {!outputsScanning() && filtered().length === 0 && !outputsError() && (
          <Empty icon="download" title={t("outputs.emptyTitle")} hint={emptyHint()} />
        )}
        <Scroll
        class="flex-1"
        contentClass="pb-2"
        testID="outputs-scroll"
        onLayout={(e) => viewportHeight.set(e.bounds.size.height)}
        onScroll={(e) => scrollY.set(e.offset.y)}
      >
        <View class="flex-row" style={{ gap: GAP }}>
          <Each of={visible()} key={(column) => String(column.index)}>
            {(column) => (
              <View class="flex-1" style={{ height: column().height, position: "relative" }}>
                <Each of={column().tiles} key={(tile) => tile.file.path}>
                  {(tile) => (
                    <View
                      style={{
                        position: "absolute",
                        top: tile().top,
                        left: 0,
                        right: 0,
                        height: tile().height,
                      }}
                    >
                      <OutputTile tile={tile} onOpen={() => detail.set(tile().file)} />
                    </View>
                  )}
                </Each>
              </View>
            )}
          </Each>
        </View>
        </Scroll>
        </View>
      </View>
      <Sheet
        side="right"
        open={detail() !== null}
        onOpenChange={(e) => {
          if (!e.open) detail.set(null);
        }}
        accessibilityLabel={t("outputs.previewA11y")}
        popupClass="gap-3 border-l border-border bg-card p-4 shadow-2xl"
        popupStyle={{ width: 560 }}
      >
        <OutputDetail
          file={detail()}
          removing={removing()}
          onRemove={(f) => void remove(f)}
          onClose={() => detail.set(null)}
        />
      </Sheet>
    </View>
  );
}

function emptyHint() {
  return outputsRoot().trim() ? t("outputs.emptyHintNoDir") : t("outputs.emptyHintChooseDir");
}

function OutputTile(props: { tile: () => TileLayout; onOpen: () => void }) {
  const file = () => props.tile().file;
  return (
    <CardButton
      class="h-full"
      onPress={props.onOpen}
      accessibilityLabel={file().name}
      testID={`output-${file().name}`}
    >
      <View class="w-full bg-muted" style={{ height: props.tile().mediaHeight }}>
        {file().kind === "image" ? (
          <Image src={file().path} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <Video src={file().path} paused muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        )}
      </View>
      <View class="flex-1 justify-center gap-0.5 px-3">
        <Text class="text-xs font-medium text-foreground" style={{ numberOfLines: 1 }}>
          {file().name}
        </Text>
        <Text class="text-xs text-muted-foreground">
          {`${file().kind === "video" ? t("outputs.kindVideo") : t("outputs.kindImage")} · ${formatSize(file().size)}`}
        </Text>
      </View>
    </CardButton>
  );
}

/** `h / w` of a tile, from the image's pixel size or a default per kind. */
function tileAspect(file: OutputFile): number {
  if (file.width && file.height) return file.height / file.width;
  return file.kind === "video" ? 16 / 9 : 4 / 3;
}

function OutputDetail(props: {
  file: OutputFile | null;
  removing: boolean;
  onRemove: (f: OutputFile) => void;
  onClose: () => void;
}) {
  const pending = signal(false);
  const params = signal<GenParams | null>(null);

  effect(() => {
    const file = props.file;
    if (!file) return;
    params.set(null);
    void readOutputMeta(file).then((meta) => {
      if (props.file === file) params.set(parseGenParams(meta?.prompt) ?? null);
    });
  });

  const rows = computed(() => {
    const p = params();
    if (!p) return [];
    const out: [string, string][] = [];
    if (p.model) out.push([t("outputs.metaModel"), p.model]);
    if (p.prompt) out.push([t("outputs.metaPrompt"), p.prompt]);
    if (p.sampler) out.push([t("outputs.metaSampler"), p.sampler]);
    if (p.scheduler) out.push([t("outputs.metaScheduler"), p.scheduler]);
    if (p.steps !== undefined) out.push([t("outputs.metaSteps"), String(p.steps)]);
    if (p.cfg !== undefined) out.push([t("outputs.metaCfg"), String(p.cfg)]);
    if (p.seed !== undefined) out.push([t("outputs.metaSeed"), String(p.seed)]);
    return out;
  });

  return (
    <View class="flex-1 gap-3">
      <View class="flex-row items-center gap-2">
        <Text class="text-sm font-semibold text-foreground">{props.file?.name ?? ""}</Text>
        <View class="flex-1" />
        <Button
          size="sm"
          variant="danger"
          icon="trash-inverse"
          disabled={props.removing}
          onPress={() => props.file && pending.set(true)}
        >
          {t("common.delete")}
        </Button>
        <IconButton icon="x" label={t("outputs.closePreview")} onPress={props.onClose} testID="output-detail-close" />
      </View>
      <Scroll class="flex-1 rounded-(--radius) border border-border bg-background">
        <View class="p-3">
          {props.file?.kind === "video" ? (
            <Video src={props.file.path} controls class="w-full" style={{ aspectRatio: "16 / 9" }} />
          ) : props.file ? (
            <View class="w-full items-center" style={{ aspectRatio: "16 / 10" }}>
              <Image src={props.file.path} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
            </View>
          ) : null}
        </View>
      </Scroll>
      {rows().length > 0 ? (
        <Scroll class="h-40 shrink-0 rounded-(--radius) border border-border bg-background" contentClass="p-3 gap-1.5">
          {rows().map(([label, value]) => (
            <View class="flex-row gap-2">
              <Text class="w-24 shrink-0 text-xs text-muted-foreground">{label}</Text>
              <Text class="flex-1 text-xs text-foreground" style={{ numberOfLines: 4 }}>
                {value}
              </Text>
            </View>
          ))}
        </Scroll>
      ) : null}
      <Text class="text-xs text-muted-foreground">
        {props.file
          ? `${props.file.subDir ? props.file.subDir + " · " : ""}${formatSize(props.file.size)} · ${new Date(props.file.mtimeMs).toLocaleString()}`
          : ""}
      </Text>
      {pending() && (
      <ConfirmOverlay
        title={t("outputs.deleteTitle")}
        description={props.file?.name ?? ""}
        cancelLabel={t("common.cancel")}
        confirmLabel={t("common.delete")}
        busy={props.removing}
        onConfirm={() => {
          pending.set(false);
          if (props.file) props.onRemove(props.file);
        }}
        onCancel={() => pending.set(false)}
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
