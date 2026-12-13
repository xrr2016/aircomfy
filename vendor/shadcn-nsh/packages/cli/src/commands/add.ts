import path from "node:path";

import { Command } from "commander";

import { DEFAULT_CONFIG } from "../types";
import { readApp } from "../utils/app";
import { writeConfig } from "../utils/config";
import { installDependencies, installNshDependencies } from "../utils/deps";
import { installItems } from "../utils/install";
import { cacheIndex, fetchIndex, resolveTree } from "../utils/registry";
import { warnShadowedTokens } from "../utils/tailwind-shadow";
import { runInit } from "./init";

export type AddOptions = {
  cwd: string;
  overwrite?: boolean;
  registry?: string;
  /** Every `registry:ui` item the registry lists. */
  all?: boolean;
  /** Print what would be written; write nothing. */
  dryRun?: boolean;
};

/**
 * Copy `components` (and `--all`, every `registry:ui` item) into the app, dependencies first.
 *
 * Files the app has changed are kept unless `--overwrite`; a `theme.json` that only lacks keys is
 * merged. Naming a theme item (`add theme-shadcn`) installs one more theme: its files land in
 * `themes/<name>/` for `selectTheme` to switch to while the app runs, and the app's build-time
 * theme (`nsh-ui.json`'s `theme`, what `nsh.json` points at) stays what it is — that is
 * `init --theme <name> --overwrite`. A component's `theme` dependency still resolves to the
 * app's build-time theme item, so `add` never writes another theme back. The packages the
 * items declare are installed with the app's own package manager, and the NSH modules they
 * declare (`nshDependencies`) with `nsh add` (`utils/deps.ts`). With
 * `--dry-run` nothing is written, not even `nsh-ui.json` or the theme, and the install is printed
 * instead of run.
 */
export async function runAdd(components: string[], opts: AddOptions): Promise<number> {
  const cwd = path.resolve(opts.cwd);
  const dryRun = opts.dryRun === true;
  if (components.length === 0 && !opts.all) {
    throw new Error("Name at least one component, or pass --all.");
  }
  const { ws, config: stored, hasConfig } = await readApp(cwd, opts.registry);

  let config = stored;
  if (!hasConfig) {
    if (dryRun) {
      console.log("No nsh-ui.json — a dry run uses the default aliases (run init first).");
      config = DEFAULT_CONFIG();
      if (opts.registry) config.registry = opts.registry;
    } else {
      console.log("No nsh-ui.json — running init first…");
      config = await runInit({ cwd, overwrite: opts.overwrite, registry: opts.registry });
    }
  }

  if (opts.registry) {
    config.registry = opts.registry;
    if (hasConfig && !dryRun) await writeConfig(ws.uiRoot, config);
  }

  const names = [...components];
  if (!opts.all && !dryRun) await cacheIndex(config, opts.registry);
  if (opts.all) {
    const index = await fetchIndex(config, opts.registry);
    for (const item of index.items) {
      if (item.type === "registry:ui" && !names.includes(item.name)) names.push(item.name);
    }
  }
  if (names.length === 0) {
    throw new Error("The registry lists no registry:ui item to add.");
  }

  const items = await resolveTree(config, names, opts.registry);

  await installItems(ws.uiRoot, config, items, {
    overwrite: opts.overwrite,
    dryRun,
  });
  const installed = await installDependencies(ws.uiRoot, items, { dryRun });
  const nshInstalled = await installNshDependencies(ws.uiRoot, items, {
    dryRun,
    apps: ws.apps,
  });

  if (dryRun) {
    const count = `${names.length} item${names.length === 1 ? "" : "s"}`;
    console.log(`\nDry run: nothing written. ${count} checked.`);
    return 0;
  }

  console.log(
    opts.all ? `\nAdded: all ${names.length} registry:ui items` : `\nAdded: ${names.join(", ")}`,
  );
  if (ws.kind === "monorepo") {
    console.log(`(installed under ${path.relative(ws.root, ws.uiRoot) || "packages/ui"})`);
  }
  // A color in nsh.json's `tailwind.colors` wins over the theme token of the same name for
  // classes, so a control can draw two colors for one name: say so. `init` printed the line
  // when it ran above; a dry run writes nothing and is no place for it.
  if (hasConfig) await warnShadowedTokens(cwd);
  // The files are in; the packages and the `nshm`s they import are not, so the app does not type
  // check or build yet.
  return installed?.ok === false || nshInstalled?.ok === false ? 1 : 0;
}

export const add = new Command()
  .name("add")
  .description("Add registry components (monorepo: installs into packages/ui)")
  .argument("[components...]", "component names (e.g. button)")
  .option("-c, --cwd <cwd>", "app or monorepo directory", process.cwd())
  .option("-o, --overwrite", "replace files the app has changed", false)
  .option("-a, --all", "every registry:ui item the registry lists", false)
  .option("--dry-run", "print what would be written; write nothing", false)
  .option("--registry <url>", "registry URL template containing {name}")
  .action(
    async (
      components: string[],
      opts: { cwd: string; overwrite: boolean; all: boolean; dryRun: boolean; registry?: string },
    ) => {
      process.exitCode = await runAdd(components, opts);
    },
  );
