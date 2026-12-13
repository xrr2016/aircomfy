import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { DEFAULT_CONFIG, type RegistryIndexItem, type RegistryItem } from "../types";
import { isItemInstalled, planItems } from "./plan";

let tempDir: string | null = null;

function setupApp(): { uiRoot: string; sibling: string } {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "shadcn-nsh-plan-"));
  const uiRoot = path.join(tempDir, "ui");
  const sibling = path.join(tempDir, "ui2");
  fs.mkdirSync(uiRoot, { recursive: true });
  fs.mkdirSync(sibling, { recursive: true });
  return { uiRoot, sibling };
}

afterEach(() => {
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  tempDir = null;
});

async function captureError(fn: () => Promise<unknown>): Promise<unknown> {
  try {
    await fn();
    return undefined;
  } catch (err) {
    return err;
  }
}

describe("planItems and isItemInstalled target safety", () => {
  test("planItems rejects absolute and escaping target paths with item and target in error", async () => {
    const { uiRoot } = setupApp();
    const config = DEFAULT_CONFIG();

    const escaping: RegistryItem = {
      name: "evil-escape",
      type: "registry:ui",
      files: [
        {
          path: "packages/ui/evil.tsx",
          type: "registry:ui",
          target: "../ui2/pwned.tsx",
          content: "export const x = 1;\n",
        },
      ],
    };
    const escapingErr = await captureError(() => planItems(uiRoot, config, [escaping]));
    expect(escapingErr).toBeInstanceOf(Error);
    expect(String(escapingErr)).toContain("evil-escape");
    expect(String(escapingErr)).toContain("../ui2/pwned.tsx");

    const absolute: RegistryItem = {
      name: "evil-abs",
      type: "registry:ui",
      files: [
        {
          path: "packages/ui/evil.tsx",
          type: "registry:ui",
          target: "/tmp/pwned.tsx",
          content: "export const x = 1;\n",
        },
      ],
    };
    const absErr = await captureError(() => planItems(uiRoot, config, [absolute]));
    expect(absErr).toBeInstanceOf(Error);
    expect(String(absErr)).toContain("evil-abs");
  });

  test("planItems rejects config aliases that escape uiRoot", async () => {
    const { uiRoot } = setupApp();
    const config = DEFAULT_CONFIG();
    config.aliases.ui = "../ui2/components";

    const item: RegistryItem = {
      name: "button",
      type: "registry:ui",
      files: [
        {
          path: "packages/ui/button.tsx",
          type: "registry:ui",
          content: "export const Button = () => null;\n",
        },
      ],
    };
    const aliasErr = await captureError(() => planItems(uiRoot, config, [item]));
    expect(aliasErr).toBeInstanceOf(Error);
    expect(String(aliasErr)).toContain("button");
  });

  test("isItemInstalled rejects escaping target paths", () => {
    const { uiRoot, sibling } = setupApp();
    fs.writeFileSync(path.join(sibling, "secret.tsx"), "export {};\n");
    const config = DEFAULT_CONFIG();
    const item: RegistryIndexItem = {
      name: "bad-index-item",
      type: "registry:ui",
      files: [
        {
          path: "packages/ui/secret.tsx",
          type: "registry:ui",
          target: "../ui2/secret.tsx",
        },
      ],
    };
    expect(() => isItemInstalled(uiRoot, config, item)).toThrow(/bad-index-item/);
  });
});
