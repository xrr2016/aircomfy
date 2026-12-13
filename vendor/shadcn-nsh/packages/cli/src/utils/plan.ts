import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";

import {
  DEFAULT_THEME,
  type NshUiConfig,
  type RegistryFile,
  type RegistryIndexItem,
  type RegistryItem,
} from "../types";
import { countChanges, diffLines } from "./diff";
import { defaultTarget, resolveSafeTarget } from "./paths";
import { mergeTheme } from "./theme-merge";
import { transformContent } from "./transform";

/**
 * What `add` would do with one file:
 * - `create`: the app has none.
 * - `same`: the app's file is byte-identical to the rewritten registry file.
 * - `merge`: a `theme.json` that lacks keys the registry's has; `add` fills those in.
 * - `differs`: the app's file is its own. Only `--overwrite` replaces it.
 */
export type PlanStatus = "create" | "same" | "merge" | "differs";

/** One registry file, resolved against an app: where it lands, what it would hold, what is there. */
export type PlannedFile = {
  /** The item that ships this file (a dependency's own name for a dependency's file). */
  item: string;
  file: RegistryFile;
  /** The target, relative to the app (what `add` prints). */
  path: string;
  /** The target, absolute. */
  absolute: string;
  /** The registry's content with imports rewritten for this app: what `add` writes. */
  content: string;
  /** The app's file, or null when it has none. */
  existing: string | null;
  status: PlanStatus;
  /** Lines each side has alone (`diff` and the overwrite summary). */
  added: number;
  removed: number;
  /** For `merge`: the dotted key paths the registry has and the app's theme data lacks. */
  missing?: string[];
  /** For `merge`: pre-serialized JSON with missing keys filled in. */
  merged?: string;
};

/** `theme.json` is merged by key, never compared by value: the app owns its look. */
export function isThemeFile(file: PlannedFile) {
  const name = path.basename(file.absolute);
  return name === "theme.json";
}

/** True when the file `add` would write differs from what the app has, by the rule above. */
export function hasChange(file: PlannedFile) {
  if (file.status === "merge") return true;
  return file.status === "differs" && !isThemeFile(file);
}

async function readOrNull(file: string): Promise<string | null> {
  try {
    return await fsPromises.readFile(file, "utf8");
  } catch {
    return null;
  }
}

/** The app's `theme.json` against the registry's, or null when either is not JSON. */
function themeMerge(existing: string, incoming: string) {
  try {
    return mergeTheme(
      JSON.parse(existing) as Record<string, unknown>,
      JSON.parse(incoming) as Record<string, unknown>,
    );
  } catch {
    return null;
  }
}

/**
 * Resolve every file of `items` (dependencies included, in install order) against the app at
 * `uiRoot`: target path, rewritten content, the app's current file and what `add` would do.
 * Reads the app; writes nothing.
 */
export async function planItems(
  uiRoot: string,
  config: NshUiConfig,
  items: RegistryItem[],
): Promise<PlannedFile[]> {
  const planned: PlannedFile[] = [];

  for (const item of items) {
    for (const file of item.files) {
      if (file.content == null) {
        throw new Error(`Item ${item.name} file ${file.path} has no content (run registry:build)`);
      }

      const target = defaultTarget(file, config.aliases);
      const absolute = resolveSafeTarget(uiRoot, target, item.name);
      const content = transformContent(file.content, absolute, config, uiRoot);
      const existing = await readOrNull(absolute);
      const relative = path.relative(uiRoot, absolute) || path.basename(absolute);

      const entry: PlannedFile = {
        item: item.name,
        file,
        path: relative,
        absolute,
        content,
        existing,
        status: "create",
        added: 0,
        removed: 0,
      };

      if (existing != null) {
        if (existing === content) {
          entry.status = "same";
        } else if (isThemeFile(entry)) {
          const merged = themeMerge(existing, content);
          if (merged && merged.added > 0) {
            entry.status = "merge";
            entry.missing = merged.missing;
            entry.merged = `${JSON.stringify(merged.theme, null, 2)}\n`;
          } else {
            entry.status = "differs";
          }
        } else {
          entry.status = "differs";
        }
      }

      if (existing != null && entry.status !== "same") {
        const changes = countChanges(diffLines(existing, content));
        entry.added = changes.added;
        entry.removed = changes.removed;
      }

      planned.push(entry);
    }
  }

  return planned;
}

const BUILD_TIME_THEME_FILES = new Set(["theme.json", "DESIGN.md"]);

/**
 * True when the app has an item installed (what `list` marks and `diff` compares).
 *
 * Build-time theme files (`theme.json`, `DESIGN.md`) belong only to `config.theme`, while
 * additional themes installed for runtime switching (`add theme-shadcn`) are detected by their
 * TypeScript module (`themes/<id>.ts`). Depends on the index carrying `files`, which
 * `registry:build` writes.
 */
export function isItemInstalled(uiRoot: string, config: NshUiConfig, item: RegistryIndexItem) {
  const files = item.files ?? [];
  const candidateFiles =
    item.type !== "registry:theme" || item.name === config.theme
      ? files
      : item.name === DEFAULT_THEME
        ? []
        : files.filter(
            (file) => !BUILD_TIME_THEME_FILES.has(path.posix.basename(file.target ?? file.path)),
          );
  return candidateFiles.some((file) => {
    const target = defaultTarget(file, config.aliases);
    return fs.existsSync(resolveSafeTarget(uiRoot, target, item.name));
  });
}
