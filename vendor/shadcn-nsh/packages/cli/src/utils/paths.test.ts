import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { isSubpath, resolveSafeTarget } from "./paths";

let tempDir: string | null = null;

function setupDir(): { root: string; uiRoot: string; sibling: string } {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "shadcn-nsh-paths-"));
  const uiRoot = path.join(tempDir, "ui");
  const sibling = path.join(tempDir, "ui2");
  fs.mkdirSync(uiRoot, { recursive: true });
  fs.mkdirSync(sibling, { recursive: true });
  return { root: tempDir, uiRoot, sibling };
}

afterEach(() => {
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  tempDir = null;
});

describe("isSubpath", () => {
  test("accepts nested paths and rejects root, parents, and prefix siblings", () => {
    expect(isSubpath("/tmp/ui", "/tmp/ui/button.tsx")).toBe(true);
    expect(isSubpath("/tmp/ui", "/tmp/ui")).toBe(false);
    expect(isSubpath("/tmp/ui", "/tmp/ui2/button.tsx")).toBe(false);
    expect(isSubpath("/tmp/ui", "/tmp/other/button.tsx")).toBe(false);
  });
});

describe("resolveSafeTarget", () => {
  test("resolves relative paths inside uiRoot", () => {
    const { uiRoot } = setupDir();
    expect(resolveSafeTarget(uiRoot, "components/ui/button.tsx", "button")).toBe(
      path.join(uiRoot, "components/ui/button.tsx"),
    );
    expect(resolveSafeTarget(uiRoot, "theme.json", "theme")).toBe(path.join(uiRoot, "theme.json"));
  });

  test("rejects empty and absolute target paths", () => {
    const { uiRoot } = setupDir();
    for (const target of ["", "   ", "/etc/passwd", "C:\\Windows\\System32\\evil.tsx"]) {
      expect(() => resolveSafeTarget(uiRoot, target, "evil")).toThrow(/evil/);
    }
  });

  test("rejects parent traversal and sibling-prefix escapes", () => {
    const { uiRoot } = setupDir();
    for (const target of [".", "../ui2/secret.tsx", "components/../../ui2/secret.tsx", "../x"]) {
      expect(() => resolveSafeTarget(uiRoot, target, "bad-item")).toThrow(/bad-item/);
    }
  });

  test("rejects symlinks (including dangling ones) escaping uiRoot", () => {
    const { uiRoot, sibling } = setupDir();
    const outsideDir = path.join(sibling, "dir");
    fs.mkdirSync(outsideDir, { recursive: true });
    fs.symlinkSync(outsideDir, path.join(uiRoot, "linked-dir"));
    expect(() => resolveSafeTarget(uiRoot, "linked-dir/sub/pwn.tsx", "sym-dir")).toThrow(
      /symlink/i,
    );

    fs.symlinkSync(path.join(sibling, "dangling.tsx"), path.join(uiRoot, "dangling.tsx"));
    expect(() => resolveSafeTarget(uiRoot, "dangling.tsx", "sym-file")).toThrow(/symlink/i);
  });
});
