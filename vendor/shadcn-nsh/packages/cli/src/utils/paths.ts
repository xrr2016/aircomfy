import fs from "node:fs";
import path from "node:path";

/** True when `candidate` sits strictly inside `root` (`root` itself and sibling prefixes return false). */
export function isSubpath(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function resolveRealTarget(targetPath: string, seen = new Set<string>()): string {
  const missing: string[] = [];
  let current = path.resolve(targetPath);
  for (;;) {
    try {
      const real = fs.realpathSync(current);
      return missing.length === 0 ? real : path.join(real, ...missing);
    } catch {
      try {
        const stat = fs.lstatSync(current);
        if (stat.isSymbolicLink()) {
          if (seen.has(current)) {
            throw new Error(`Symlink loop detected at ${targetPath}`);
          }
          seen.add(current);
          const resolvedLink = path.resolve(path.dirname(current), fs.readlinkSync(current));
          const realTarget = resolveRealTarget(resolvedLink, seen);
          return missing.length === 0 ? realTarget : path.join(realTarget, ...missing);
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("Symlink loop detected")) throw err;
      }
      const parent = path.dirname(current);
      if (parent === current) {
        return missing.length === 0 ? current : path.join(current, ...missing);
      }
      missing.unshift(path.basename(current));
      current = parent;
    }
  }
}

/**
 * Resolve `target` against `uiRoot` and verify it remains strictly inside `uiRoot`
 * (including after symlink resolution). Throws a descriptive error naming `itemName` and `target`
 * on absolute paths or escapes.
 */
export function resolveSafeTarget(uiRoot: string, target: string, itemName: string): string {
  if (!target || target.trim() === "") {
    throw new Error(`Invalid target path "${target}" for item "${itemName}": path is empty.`);
  }
  if (path.isAbsolute(target) || path.posix.isAbsolute(target) || path.win32.isAbsolute(target)) {
    throw new Error(
      `Refusing target path "${target}" for item "${itemName}": target must be relative to ${uiRoot}.`,
    );
  }
  const resolvedRoot = path.resolve(uiRoot);
  const absolute = path.resolve(resolvedRoot, target);
  if (!isSubpath(resolvedRoot, absolute)) {
    throw new Error(
      `Refusing target path "${target}" for item "${itemName}": path escapes ${uiRoot}.`,
    );
  }
  const realRoot = resolveRealTarget(resolvedRoot);
  const realTarget = resolveRealTarget(absolute);
  if (!isSubpath(realRoot, realTarget)) {
    throw new Error(
      `Refusing target path "${target}" for item "${itemName}": path escapes ${uiRoot} via symlink.`,
    );
  }
  return absolute;
}

/** Resolve a project-relative alias like `./lib/ui/theme` against cwd. */
export function resolveAlias(cwd: string, alias: string) {
  return path.resolve(cwd, alias);
}

/** Relative import from one absolute file path to another module (no extension). */
export function relativeImport(fromFile: string, toModuleFile: string) {
  let rel = path.relative(path.dirname(fromFile), toModuleFile);
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel.replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, "");
}

export function defaultTarget(
  file: { path: string; type: string; target?: string },
  aliases: {
    ui: string;
    lib: string;
  },
) {
  if (file.target) return file.target;
  const base = path.basename(file.path);
  if (file.type === "registry:ui") return path.posix.join(aliases.ui.replace(/^\.\//, ""), base);
  if (file.type === "registry:lib") return path.posix.join(aliases.lib.replace(/^\.\//, ""), base);
  return base;
}
