import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

import { parse } from "jsonc-parser";

import type { NshDependency, RegistryItem } from "../types";
import { setJsonValue } from "./jsonc-edit";
import { declaredPackage, nshDependencySpec } from "./registry";
import { isRecord } from "./registry-schema";

/**
 * The packages registry items declare (`dependencies`), installed with the app's own package
 * manager. An item that imports `lucide` says so, and a copied component must find it: the files
 * are the app's after `add`, and so is the install.
 */

/** The managers `add` installs with, and the lock file that names each. */
export type PackageManager = "bun" | "pnpm" | "yarn" | "npm";

const LOCKFILES: [file: string, manager: PackageManager][] = [
  ["bun.lock", "bun"],
  ["pnpm-lock.yaml", "pnpm"],
  ["yarn.lock", "yarn"],
];

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * Where a package manager runs, and which one: the nearest directory above `dir` holding a
 * `package.json` (the app's, or a monorepo's), and the manager named by the nearest lock file on
 * the way up — past that `package.json`, since a workspace member has none of its own — `npm` when
 * there is none (`bun.lock` / `pnpm-lock.yaml` / `yarn.lock`).
 */
export async function projectOf(dir: string): Promise<{ root: string; manager: PackageManager }> {
  const start = path.resolve(dir);
  let root: string | undefined;
  let manager: PackageManager | undefined;
  for (let at = start; ; at = path.dirname(at)) {
    for (const [lock, name] of LOCKFILES) {
      if (manager == null && (await exists(path.join(at, lock)))) manager = name;
    }
    if (root == null && (await exists(path.join(at, "package.json")))) root = at;
    if (manager != null || path.dirname(at) === at) {
      return { root: root ?? start, manager: manager ?? "npm" };
    }
  }
}

/** The packages `items` declare: one entry per package (`lucide@^1.66.0`), the first one said. */
export function dependenciesOf(items: RegistryItem[]): string[] {
  const packages = new Map<string, string>();
  for (const item of items) {
    for (const entry of item.dependencies ?? []) {
      const name = declaredPackage(entry);
      if (!packages.has(name)) packages.set(name, entry);
    }
  }
  return [...packages.values()];
}

/**
 * A version's numbers (`1.66.0` → `[1, 66, 0]`), from the first one a spec writes, missing parts
 * read as zero (`^0.2` → `[0, 2, 0]`); null for none.
 */
function versionOf(spec: string): [number, number, number] | null {
  const match = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(spec);
  return match ? [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)] : null;
}

/**
 * Whether the app's spec for a package already answers the registry's: the lowest version it
 * allows is in the registry's range (`^1.66.0` takes `1.66.0`, `^1.70.0`, `~1.68.2`, not `1.50.0`
 * or `2.0.0`). A spec with no version to read (`workspace:*`, `latest`, a git URL) is the app's
 * own choice, and is kept.
 */
export function satisfies(declared: string, wanted: string): boolean {
  const have = versionOf(declared);
  const need = versionOf(wanted);
  if (have == null || need == null) return true;
  const caret = wanted.slice(wanted.indexOf("@", 1) + 1).startsWith("^");
  const [a, b, c] = need;
  const [x, y, z] = have;
  const atLeast = x > a || (x === a && (y > b || (y === b && z >= c)));
  if (!atLeast) return false;
  if (!caret) return true;
  return a > 0 ? x === a : b > 0 ? x === 0 && y === b : x === 0 && y === 0 && z === c;
}

/**
 * The entries the app has not got: a package its `package.json` already declares (in any of its
 * dependency fields) at a version in the registry's range is left as written, so `add` never turns
 * an exact `1.66.0` into `^1.66.0`. One declared older than the range is installed at the range.
 */
export async function missingFrom(root: string, entries: string[]): Promise<string[]> {
  let manifest: Record<string, Record<string, string> | undefined> = {};
  try {
    manifest = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
  } catch {
    return entries;
  }
  const fields = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
  return entries.filter((entry) => {
    const name = declaredPackage(entry);
    const declared = fields.map((field) => manifest[field]?.[name]).find((v) => v != null);
    return declared == null || !satisfies(declared, entry);
  });
}

/** A name a `package.json` can hold, from the directory's (`My App` → `my-app`). */
function packageName(dir: string): string {
  const name = path
    .basename(dir)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[^a-z0-9]+/, "");
  return name === "" ? "app" : name;
}

/**
 * Writes a minimal `package.json` for an app that has none (an NSH app needs one only to hold the
 * packages its components import). Returns the path written, or null when one was there.
 */
export async function ensurePackageJson(dir: string): Promise<string | null> {
  const file = path.join(dir, "package.json");
  if (await exists(file)) return null;
  const content = { name: packageName(dir), private: true, dependencies: {} };
  await fs.writeFile(file, `${JSON.stringify(content, null, 2)}\n`, "utf8");
  return file;
}

/** What `installDependencies` did, or would do. */
export type DependencyInstall = {
  /** The manager that ran (or would), and the directory it ran in. */
  manager: PackageManager;
  root: string;
  /** The command as the user would type it: `bun add lucide@^1.66.0`. */
  command: string;
  /** False when the manager could not start, or exited non-zero: the command is then the fix. */
  ok: boolean;
};

export type DependencyOptions = {
  /** Print the command instead of running it. */
  dryRun?: boolean;
  /** App directories carrying `nsh.json` to update (`ws.apps` in CLI). Defaults to `nshAppOf(dir)`. */
  apps?: string[];
};

/**
 * Installs the packages `items` declare, in the app's package manager, writing a `package.json`
 * first when the app has none. With `dryRun` the command is printed and nothing runs (no
 * `package.json` either). A failure names the command to run by hand, and returns `ok: false`:
 * the files are written, but the app cannot type check without the package.
 *
 * Returns null when the items declare no package, or the app already has every one in range.
 */
export async function installDependencies(
  dir: string,
  items: RegistryItem[],
  opts: DependencyOptions = {},
): Promise<DependencyInstall | null> {
  const declared = dependenciesOf(items);
  if (declared.length === 0) return null;

  const { root, manager } = await projectOf(dir);
  const dependencies = await missingFrom(root, declared);
  const kept = declared.filter((entry) => !dependencies.includes(entry)).map(declaredPackage);
  if (kept.length > 0) console.log(`keep ${kept.join(" ")} (package.json has it in range)`);
  if (dependencies.length === 0) return null;
  const command = [manager, "add", ...dependencies];
  const shown = command.join(" ");
  const install: DependencyInstall = { manager, root, command: shown, ok: true };

  if (opts.dryRun) {
    console.log(`would install ${dependencies.join(" ")} (${shown})`);
    return install;
  }

  const written = await ensurePackageJson(root);
  if (written != null) {
    console.log(`write ${path.relative(path.resolve(dir), written) || "package.json"}`);
  }

  const result = spawnSync(manager, command.slice(1), { cwd: root, stdio: "inherit" });
  const failed = result.error ?? (result.status === 0 ? null : `exited ${result.status}`);
  if (failed == null) {
    console.log(`installed ${dependencies.join(" ")} (${shown})`);
    return install;
  }

  const why = failed instanceof Error ? failed.message : failed;
  console.error(`shadcn-nsh: \`${shown}\` failed in ${root}: ${why}`);
  console.error(`      run it yourself: cd ${root} && ${shown}`);
  return { ...install, ok: false };
}

/**
 * The NSH modules (`nshm`) `items` declare (`nshDependencies`), installed into the app's
 * `nsh.json` with `nsh add`. An item that imports `nsh-system-controls` says so, and the app
 * builds with Rust from then on: the files are the app's after `add`, and so is the install.
 */

/** What `installNshDependencies` did, or would do. */
export type NshDependencyInstall = {
  /** The app whose `nsh.json` `nsh add` writes, and the directory it runs in. */
  root: string;
  /** The command as the user would type it: `nsh add nsh-system-controls@^0.2`. */
  command: string;
  /** False when `nsh` could not start, or exited non-zero: the command is then the fix. */
  ok: boolean;
};

/** The target platforms for an `nshDependencies` entry, or undefined when unrestricted. */
export function nshDependencyTargets(entry: NshDependency): string[] | undefined {
  return typeof entry === "string" ? undefined : entry.targets;
}

/** The stand-in module path relative to `uiRoot` for an `nshDependencies` entry, if any. */
export function nshDependencyAlias(entry: NshDependency): string | undefined {
  return typeof entry === "string" ? undefined : entry.alias;
}

/**
 * The `nshm`s `items` declare: one entry per module.
 * - First spec wins (`name`);
 * - `targets` is the union of declared targets when every item restricting that module gives
 *   `targets`, or unrestricted (`undefined`) if any item omits `targets`;
 * - First `alias` wins.
 */
export function nshDependenciesOf(items: RegistryItem[]): NshDependency[] {
  const modules = new Map<
    string,
    { name: string; unrestricted: boolean; targets?: string[]; alias?: string }
  >();
  for (const item of items) {
    for (const entry of item.nshDependencies ?? []) {
      const spec = nshDependencySpec(entry);
      const pkg = declaredPackage(spec);
      const entryTargets = nshDependencyTargets(entry);
      const entryAlias = nshDependencyAlias(entry);
      const existing = modules.get(pkg);
      if (!existing) {
        modules.set(pkg, {
          name: spec,
          unrestricted: entryTargets === undefined,
          targets: entryTargets ? [...entryTargets] : undefined,
          alias: entryAlias,
        });
        continue;
      }
      if (entryTargets === undefined) {
        existing.unrestricted = true;
        existing.targets = undefined;
      } else if (!existing.unrestricted) {
        existing.targets = existing.targets ?? [];
        for (const t of entryTargets) {
          if (!existing.targets.includes(t)) existing.targets.push(t);
        }
      }
      if (existing.alias === undefined && entryAlias !== undefined) {
        existing.alias = entryAlias;
      }
    }
  }
  return [...modules.values()].map(({ name, unrestricted, targets, alias }) => {
    if ((unrestricted || !targets || targets.length === 0) && alias === undefined) return name;
    return {
      name,
      ...(!unrestricted && targets && targets.length > 0 ? { targets } : {}),
      ...(alias !== undefined ? { alias } : {}),
    };
  });
}

/** The app directory whose `nsh.json` holds the modules: the nearest one at or above `dir`. */
async function nshAppOf(dir: string): Promise<string> {
  for (let at = path.resolve(dir); ; at = path.dirname(at)) {
    if (await exists(path.join(at, "nsh.json"))) return at;
    if (path.dirname(at) === at) return path.resolve(dir);
  }
}

type DeclaredNshModule = {
  version: string;
  targets?: string[];
};

/** The modules an app's `nsh.json` already declares, by name (supports string and object forms). */
async function nshModulesOf(root: string): Promise<Map<string, DeclaredNshModule>> {
  const declared = new Map<string, DeclaredNshModule>();
  let manifest: unknown;
  try {
    manifest = parse(await fs.readFile(path.join(root, "nsh.json"), "utf8"), [], {
      allowTrailingComma: true,
    });
  } catch {
    return declared;
  }
  if (!isRecord(manifest) || !isRecord(manifest.dependencies)) return declared;
  for (const [name, entry] of Object.entries(manifest.dependencies)) {
    if (typeof entry === "string") {
      declared.set(name, { version: `${name}@${entry}` });
    } else if (isRecord(entry) && typeof entry.version === "string") {
      const targets = Array.isArray(entry.targets)
        ? entry.targets.filter((t): t is string => typeof t === "string")
        : undefined;
      declared.set(name, { version: `${name}@${entry.version}`, ...(targets ? { targets } : {}) });
    }
  }
  return declared;
}

/**
 * Configure `targets` and `resolve.alias` in `appRoot/nsh.json` for `declared` modules when needed.
 * Preserves existing comments, key order, formatting, user-declared aliases and targets.
 */
async function configureNshManifest(
  appRoot: string,
  uiRoot: string,
  declared: NshDependency[],
  dryRun: boolean,
): Promise<void> {
  const configurable = declared.filter(
    (entry) => nshDependencyTargets(entry) !== undefined || nshDependencyAlias(entry) !== undefined,
  );
  if (configurable.length === 0) return;

  const nshJsonPath = path.join(appRoot, "nsh.json");
  let before: string;
  try {
    before = await fs.readFile(nshJsonPath, "utf8");
  } catch {
    return;
  }
  const parsed: unknown = parse(before, [], { allowTrailingComma: true });
  if (!isRecord(parsed)) return;

  let text = before;
  const changes: string[] = [];

  for (const entry of configurable) {
    const pkg = declaredPackage(nshDependencySpec(entry));
    const wantedTargets = nshDependencyTargets(entry);
    const wantedAlias = nshDependencyAlias(entry);

    const deps = isRecord(parsed.dependencies) ? parsed.dependencies : undefined;
    const currentDep = deps?.[pkg];
    if (wantedTargets !== undefined && currentDep !== undefined) {
      if (typeof currentDep === "string") {
        text = setJsonValue(text, ["dependencies", pkg], {
          version: currentDep,
          targets: wantedTargets,
        });
        changes.push(`${pkg}.targets → [${wantedTargets.join(", ")}]`);
      } else if (isRecord(currentDep) && typeof currentDep.version === "string") {
        const existingTargets = Array.isArray(currentDep.targets)
          ? currentDep.targets.filter((t): t is string => typeof t === "string")
          : [];
        const merged = [...existingTargets];
        for (const t of wantedTargets) {
          if (!merged.includes(t)) merged.push(t);
        }
        if (!Array.isArray(currentDep.targets) || merged.length !== existingTargets.length) {
          text = setJsonValue(text, ["dependencies", pkg, "targets"], merged);
          changes.push(`${pkg}.targets → [${merged.join(", ")}]`);
        }
      }
    }

    if (wantedAlias !== undefined) {
      const existingAlias =
        isRecord(parsed.resolve) && isRecord(parsed.resolve.alias)
          ? parsed.resolve.alias[pkg]
          : undefined;
      if (existingAlias === undefined) {
        const targetAbs = path.resolve(uiRoot, wantedAlias);
        let rel = path.relative(appRoot, targetAbs).replace(/\\/g, "/");
        if (!rel.startsWith(".")) rel = `./${rel}`;
        text = setJsonValue(text, ["resolve", "alias", pkg], rel);
        changes.push(`alias ${pkg} → ${rel}`);
      }
    }
  }

  if (text === before) return;
  if (dryRun) {
    console.log(`would configure nsh.json (${changes.join("; ")})`);
    return;
  }
  await fs.writeFile(nshJsonPath, text, "utf8");
  console.log(`configure nsh.json (${changes.join("; ")})`);
}

/**
 * Installs the `nshm`s `items` declare, in each app directory that holds a `nsh.json`, with
 * `nsh add`, then configures any declared `targets` scoping and JS stand-in `alias` in `nsh.json`.
 * A module the app's `nsh.json` already holds in the registry's range is kept as written (while
 * still ensuring any missing `targets` or missing `resolve.alias` is configured). With `dryRun`
 * the command and edits are printed and nothing runs or is written. A failure names the command to
 * run by hand, and returns `ok: false`: the files are written, but the app cannot build without
 * the module.
 *
 * Returns null when the items declare no module, or when every app already satisfies both version
 * and `nsh.json` configuration without needing `nsh add`.
 */
export async function installNshDependencies(
  dir: string,
  items: RegistryItem[],
  opts: DependencyOptions = {},
): Promise<NshDependencyInstall | null> {
  const declared = nshDependenciesOf(items);
  if (declared.length === 0) return null;

  const uiRoot = path.resolve(dir);
  const roots =
    opts.apps && opts.apps.length > 0
      ? [...new Set(opts.apps.map((app) => path.resolve(app)))]
      : [await nshAppOf(uiRoot)];

  let firstInstall: NshDependencyInstall | null = null;

  for (const root of roots) {
    const modules = await nshModulesOf(root);
    const entries = declared
      .filter((entry) => {
        const spec = nshDependencySpec(entry);
        const have = modules.get(declaredPackage(spec));
        return have == null || !satisfies(have.version, spec);
      })
      .map(nshDependencySpec);
    const kept = declared
      .map((entry) => declaredPackage(nshDependencySpec(entry)))
      .filter((pkg) => !entries.some((spec) => declaredPackage(spec) === pkg));
    if (kept.length > 0) console.log(`keep ${kept.join(" ")} (nsh.json has it in range)`);

    if (entries.length > 0) {
      const command = ["nsh", "add", ...entries];
      const shown = command.join(" ");
      const install: NshDependencyInstall = { root, command: shown, ok: true };
      firstInstall ??= install;

      if (opts.dryRun) {
        console.log(`would install ${entries.join(" ")} (${shown})`);
      } else {
        const result = spawnSync("nsh", command.slice(1), { cwd: root, stdio: "inherit" });
        const failed = result.error ?? (result.status === 0 ? null : `exited ${result.status}`);
        if (failed == null) {
          console.log(`installed ${entries.join(" ")} (${shown})`);
        } else {
          const why = failed instanceof Error ? failed.message : failed;
          console.error(`shadcn-nsh: \`${shown}\` failed in ${root}: ${why}`);
          console.error(`      run it yourself: cd ${root} && ${shown}`);
          return { ...install, ok: false };
        }
      }
    }

    await configureNshManifest(root, uiRoot, declared, opts.dryRun === true);
  }

  return firstInstall;
}
