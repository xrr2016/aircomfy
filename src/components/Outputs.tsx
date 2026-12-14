import { effect, Image, Scroll, signal, Text, Video, View } from "nsh";
import { Sheet } from "nsh/base";
import { Button, ConfirmOverlay, Empty, IconButton, Segmented, Spinner } from "../ui";
import {
  deleteOutput,
  openDir,
  outputs,
  outputsError,
  outputsRoot,
  outputsScanning,
  scanOutputs,
} from "../comfy";
import type { OutputFile } from "../comfy";

type Filter = "all" | "image" | "video";

const FILTERS = [
  { value: "all", label: "全部" },
  { value: "image", label: "图片" },
  { value: "video", label: "视频" },
] as const;

/** Estimated height of a tile's caption (name + meta) in points. */
const CAPTION = 50;
const GAP = 12;
const TARGET_COLUMN = 230;

export function Outputs() {
  const filter = signal<Filter>("all");
  const sizes = signal<Record<string, [number, number]>>({});
  const detail = signal<OutputFile | null>(null);
  const containerWidth = signal(0);
  const removing = signal(false);

  effect(() => {
    void scanOutputs();
  });

  const filtered = () => {
    const kind = filter();
    return outputs().filter((f) => kind === "all" || f.kind === kind);
  };

  // Reads each image's pixel size (once) so its tile keeps the real aspect ratio.
  effect(() => {
    const known = sizes();
    const pending = outputs().filter((f) => f.kind === "image" && !known[f.path]);
    if (pending.length === 0) return;
    void (async () => {
      for (const file of pending) {
        try {
          const { width, height } = await Image.getSize(file.path);
          sizes.set({ ...sizes(), [file.path]: width > 0 && height > 0 ? [width, height] : [0, 0] });
        } catch {
          sizes.set({ ...sizes(), [file.path]: [0, 0] });
        }
      }
    })();
  });

  /** Greedy shortest-column packing: the waterfall of the sorted tiles. */
  const columns = (): OutputFile[][] => {
    const width = containerWidth();
    const count =
      width > 0 ? Math.min(6, Math.max(2, Math.round(width / TARGET_COLUMN))) : 4;
    const columnWidth = width > 0 ? (width - GAP * (count - 1)) / count : TARGET_COLUMN;
    const heights = new Array(count).fill(0);
    const packed: OutputFile[][] = Array.from({ length: count }, () => []);
    for (const file of filtered()) {
      const size = sizes()[file.path];
      const aspect = size && size[0] > 0 ? size[1] / size[0] : file.kind === "video" ? 9 / 16 : 3 / 4;
      const shortest = heights.indexOf(Math.min(...heights));
      packed[shortest].push(file);
      heights[shortest] += columnWidth / aspect + CAPTION + GAP;
    }
    return packed;
  };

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

  return (
    <View class="flex-1 gap-3" onLayout={(e) => containerWidth.set(e.bounds.size.width)}>
      <View class="flex-row items-center gap-3">
        <Segmented
          value={filter()}
          onChange={(v) => filter.set(v as Filter)}
          items={FILTERS}
          accessibilityLabel="输出类型"
        />
        <Button
          icon="sync"
          variant="secondary"
          onPress={() => void scanOutputs()}
          disabled={outputsScanning()}
        >
          刷新
        </Button>
        <Button icon="folder-open" variant="ghost" onPress={() => void openDir(outputsRoot())}>
          打开文件夹
        </Button>
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {`${filtered().length} 个文件`}
        </Text>
      </View>
      {outputsError() ? (
        <View class="rounded-(--radius) border border-destructive/40 bg-destructive/10 p-3">
          <Text class="text-sm text-destructive">{outputsError()}</Text>
        </View>
      ) : null}
      {outputsScanning() && outputs().length === 0 && <Spinner label="正在扫描输出…" />}
      {!outputsScanning() && filtered().length === 0 && !outputsError() && (
        <Empty icon="download" title="还没有输出" hint={emptyHint()} />
      )}
      <Scroll class="flex-1" contentClass="pb-2">
        <View class="flex-row" style={{ gap: GAP }}>
          {columns().map((column) => (
            <View class="flex-1" style={{ gap: GAP }}>
              {column.map((file) => (
                <OutputTile file={file} size={() => sizes()[file.path]} onOpen={() => detail.set(file)} />
              ))}
            </View>
          ))}
        </View>
      </Scroll>
      <Sheet
        side="right"
        open={detail() !== null}
        onOpenChange={(e) => {
          if (!e.open) detail.set(null);
        }}
        accessibilityLabel="输出预览"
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
  return outputsRoot().trim() ? "运行一次 ComfyUI，生成的图片和视频会出现在这里" : "先在设置里选择 ComfyUI 文件夹";
}

function OutputTile(props: { file: OutputFile; size: () => [number, number] | undefined; onOpen: () => void }) {
  const file = props.file;
  return (
    <View
      class="overflow-hidden rounded-xl border border-border bg-card transition-colors"
      role="button"
      focusable
      onPress={props.onOpen}
      accessibilityLabel={file.name}
      testID={`output-${file.name}`}
    >
      <View class="w-full bg-muted" style={{ aspectRatio: tileRatio(file, props.size) }}>
        {file.kind === "image" ? (
          <Image src={file.path} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <Video src={file.path} paused muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        )}
      </View>
      <View class="gap-0.5 px-3 py-2.5">
        <Text class="text-xs font-medium text-foreground" style={{ numberOfLines: 1 }}>
          {file.name}
        </Text>
        <Text class="text-[11px] text-muted-foreground">
          {`${file.kind === "video" ? "视频" : "图片"} · ${formatSize(file.size)}`}
        </Text>
      </View>
    </View>
  );
}

/** `w / h` as an aspect-ratio style, from the read size or a default per kind. */
function tileRatio(file: OutputFile, size: () => [number, number] | undefined): `${number} / ${number}` {
  const s = size();
  const ratio = s && s[0] > 0 ? s : file.kind === "video" ? [16, 9] : [4, 3];
  return `${ratio[0]} / ${ratio[1]}`;
}

function OutputDetail(props: {
  file: OutputFile | null;
  removing: boolean;
  onRemove: (f: OutputFile) => void;
  onClose: () => void;
}) {
  const pending = signal(false);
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
          删除
        </Button>
        <IconButton icon="x" label="关闭预览" onPress={props.onClose} testID="output-detail-close" />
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
      <Text class="text-xs text-muted-foreground">
        {props.file
          ? `${props.file.subDir ? props.file.subDir + " · " : ""}${formatSize(props.file.size)} · ${new Date(props.file.mtimeMs).toLocaleString()}`
          : ""}
      </Text>
      {pending() && (
      <ConfirmOverlay
        title="删除这条输出？"
        description={props.file?.name ?? ""}
        cancelLabel="取消"
        confirmLabel="删除"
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
