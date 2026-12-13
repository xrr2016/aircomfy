/**
 * The registry's JSON shapes, checked where the JSON is read: `registry.json`, a built item, an
 * `index.json` entry. Callers get the typed value or an error naming the place that is wrong;
 * nothing casts parsed JSON to a registry type.
 */
import path from "node:path";

import type {
  NshDependency,
  Registry,
  RegistryFile,
  RegistryIndex,
  RegistryIndexItem,
  RegistryItem,
} from "../types";

/** A registry file or item that does not have the shape; `where` names the place. */
export class RegistryShapeError extends Error {
  override name = "RegistryShapeError";
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** True for a missing file only (`ENOENT`); any other failure is the caller's to report. */
export function isNotFound(error: unknown): boolean {
  return isRecord(error) && error.code === "ENOENT";
}

function stringAt(value: unknown, where: string): string {
  if (typeof value !== "string") throw new RegistryShapeError(`${where}: expected a string`);
  return value;
}

function optionalString(value: unknown, where: string): string | undefined {
  return value === undefined ? undefined : stringAt(value, where);
}

function optionalStrings(value: unknown, where: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
    throw new RegistryShapeError(`${where}: expected a list of strings`);
  }
  return value;
}

function optionalNshDependencies(value: unknown, where: string): NshDependency[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw new RegistryShapeError(`${where}: expected a list of nshDependencies`);
  }
  return value.map((entry, at) => {
    const entryWhere = `${where}[${at}]`;
    if (typeof entry === "string") {
      if (entry.trim() === "") {
        throw new RegistryShapeError(`${entryWhere}: expected a non-empty string`);
      }
      return entry;
    }
    if (!isRecord(entry)) {
      throw new RegistryShapeError(`${entryWhere}: expected a string or object`);
    }
    const name = stringAt(entry.name, `${entryWhere}.name`);
    if (name.trim() === "") {
      throw new RegistryShapeError(`${entryWhere}.name: expected a non-empty string`);
    }
    const checked: NshDependency = { name };
    if (entry.targets !== undefined) {
      if (
        !Array.isArray(entry.targets) ||
        entry.targets.length === 0 ||
        entry.targets.some((target) => typeof target !== "string" || target.trim() === "")
      ) {
        throw new RegistryShapeError(`${entryWhere}.targets: expected a non-empty list of strings`);
      }
      checked.targets = entry.targets;
    }
    const alias = optionalString(entry.alias, `${entryWhere}.alias`);
    if (alias !== undefined) {
      assertSafeRelativeTarget(alias, `${entryWhere}.alias`);
      checked.alias = alias;
    }
    return inSourceOrder(entry, checked);
  });
}

function assertSafeRelativeTarget(target: string, where: string) {
  if (target.trim() === "") {
    throw new RegistryShapeError(`${where}: expected a non-empty relative path`);
  }
  if (
    path.posix.isAbsolute(target) ||
    path.win32.isAbsolute(target) ||
    target.startsWith("/") ||
    target.startsWith("\\")
  ) {
    throw new RegistryShapeError(`${where}: absolute target path "${target}" is not allowed`);
  }
  if (target.split(/[\\/]/).includes("..")) {
    throw new RegistryShapeError(`${where}: target path "${target}" must not contain ".."`);
  }
}

function fileAt(value: unknown, where: string): RegistryFile {
  if (!isRecord(value)) throw new RegistryShapeError(`${where}: not an object`);
  const file: RegistryFile = {
    path: stringAt(value.path, `${where}.path`),
    type: stringAt(value.type, `${where}.type`),
  };
  const target = optionalString(value.target, `${where}.target`);
  if (target !== undefined) {
    assertSafeRelativeTarget(target, `${where}.target`);
    file.target = target;
  }
  const content = optionalString(value.content, `${where}.content`);
  if (content !== undefined) file.content = content;
  return inSourceOrder(value, file);
}

/**
 * `checked`'s fields in the order `source` wrote them: a checked item or file serialises as it
 * was written (the built `public/r` is compared byte for byte). Fields the type does not know are
 * dropped.
 */
function inSourceOrder<T extends object>(source: Record<string, unknown>, checked: T): T {
  const ordered: Record<string, unknown> = {};
  for (const key of Object.keys(source)) {
    if (key in checked) ordered[key] = checked[key as keyof T];
  }
  return Object.assign(ordered, checked) as T;
}

function itemCoreAt(
  value: unknown,
  where: string,
): { source: Record<string, unknown>; item: RegistryIndexItem } {
  if (!isRecord(value)) throw new RegistryShapeError(`${where}: not an object`);
  const type = stringAt(value.type, `${where}: type`);
  if (!type.startsWith("registry:")) {
    throw new RegistryShapeError(`${where}: type "${type}" is not a registry: type`);
  }
  if (!Array.isArray(value.files) || value.files.length === 0) {
    throw new RegistryShapeError(`${where}: no files`);
  }
  const item: RegistryIndexItem = {
    name: stringAt(value.name, `${where}: name`),
    type,
    files: value.files.map((file, at) => fileAt(file, `${where}: files[${at}]`)),
  };
  const title = optionalString(value.title, `${where}: title`);
  if (title !== undefined) item.title = title;
  const description = optionalString(value.description, `${where}: description`);
  if (description !== undefined) item.description = description;
  return { source: value, item };
}

/**
 * One registry item: a name, a `registry:` type and at least one file with a path and a type.
 * Optional fields are kept only when present.
 */
export function parseRegistryItem(value: unknown, where: string): RegistryItem {
  const { source, item: core } = itemCoreAt(value, where);
  const item: RegistryItem = { ...core };
  const registryDependencies = optionalStrings(
    source.registryDependencies,
    `${where}: registryDependencies`,
  );
  if (registryDependencies !== undefined) item.registryDependencies = registryDependencies;
  const dependencies = optionalStrings(source.dependencies, `${where}: dependencies`);
  if (dependencies !== undefined) item.dependencies = dependencies;
  const nshDependencies = optionalNshDependencies(
    source.nshDependencies,
    `${where}: nshDependencies`,
  );
  if (nshDependencies !== undefined) item.nshDependencies = nshDependencies;
  return inSourceOrder(source, item);
}

/** `index.json`: a name, a homepage and its catalog items, each checked. */
export function parseRegistryIndex(value: unknown, where = "index.json"): RegistryIndex {
  if (!isRecord(value)) throw new RegistryShapeError(`${where}: not a JSON object`);
  if (!Array.isArray(value.items)) throw new RegistryShapeError(`${where}: no items list`);
  return {
    name: stringAt(value.name, `${where}: name`),
    homepage: stringAt(value.homepage, `${where}: homepage`),
    items: value.items.map((item, at) => {
      const { source, item: parsed } = itemCoreAt(item, `${where}: items[${at}]`);
      return inSourceOrder(source, parsed);
    }),
  };
}

/** `registry.json`: a name, a homepage and its items, each checked. */
export function parseRegistry(value: unknown, where: string): Registry {
  if (!isRecord(value)) throw new RegistryShapeError(`${where}: not a JSON object`);
  if (!Array.isArray(value.items)) throw new RegistryShapeError(`${where}: no items list`);
  return {
    name: stringAt(value.name, `${where}: name`),
    homepage: stringAt(value.homepage, `${where}: homepage`),
    items: value.items.map((item, at) => parseRegistryItem(item, `${where}: items[${at}]`)),
  };
}
