import { afterAll, afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { DEFAULT_CONFIG, type Registry } from "../types";
import { checkRegistryDependencies, fetchIndex, fetchItem, itemUrl, resolveTree } from "./registry";
import { RegistryShapeError } from "./registry-schema";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "registry-deps-"));
fs.mkdirSync(path.join(dir, "lib"));
fs.writeFileSync(path.join(dir, "lib/format.ts"), "export const format = 1;\n");
fs.writeFileSync(path.join(dir, "picker.tsx"), 'import { format } from "./lib/format";\n');
fs.writeFileSync(path.join(dir, "clock.tsx"), 'import { Clock } from "lucide";\n');
fs.writeFileSync(
  path.join(dir, "label.tsx"),
  'import { Text } from "nsh";\nimport { Button } from "nsh/base";\n',
);

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

// The theme item's layout: `theme` ships schema.ts, nsh-gallery/index.ts (`base.ts`), preset.ts, and theme.ts;
// `theme-shadcn` ships sparse override under `themes/shadcn/index.ts` importing `../../schema` and `../nsh-gallery`.
fs.mkdirSync(path.join(dir, "theme/themes/nsh-gallery"), { recursive: true });
fs.mkdirSync(path.join(dir, "theme/themes/shadcn"), { recursive: true });
fs.writeFileSync(
  path.join(dir, "theme/schema.ts"),
  "export const defineTheme = (x: unknown) => x;\n",
);
fs.writeFileSync(
  path.join(dir, "theme/themes/nsh-gallery/index.ts"),
  'import { defineTheme } from "../../schema";\nexport const base = defineTheme({});\nexport default base;\n',
);
fs.writeFileSync(
  path.join(dir, "theme/preset.ts"),
  'export { base as presetTheme } from "./themes/nsh-gallery";\n',
);
fs.writeFileSync(path.join(dir, "theme/theme.ts"), "export const colors = {};\n");
fs.writeFileSync(path.join(dir, "theme/themes/shadcn/theme.json"), "{}\n");
fs.writeFileSync(path.join(dir, "theme/themes/shadcn/DESIGN.md"), "# shadcn\n");
fs.writeFileSync(
  path.join(dir, "theme/themes/shadcn/index.ts"),
  'import { defineTheme } from "../../schema";\nimport { base } from "../nsh-gallery";\nexport default defineTheme({ base });\n',
);
fs.writeFileSync(path.join(dir, "themed.tsx"), 'import { colors } from "@shadcn-nsh/theme";\n');
fs.writeFileSync(path.join(dir, "relative.tsx"), 'import { colors } from "../theme";\n');
fs.writeFileSync(path.join(dir, "lib/deeper.tsx"), 'import { colors } from "../../theme";\n');

fs.writeFileSync(path.join(dir, "system.tsx"), 'import { Switch } from "nsh-system-controls";\n');

fs.mkdirSync(path.join(dir, "locales"));
fs.writeFileSync(path.join(dir, "locales/ui.yml"), "_version: 2\n\nui.close:\n  en: Close\n");
fs.writeFileSync(
  path.join(dir, "closer.tsx"),
  'import { t } from "nsh/i18n";\nexport const label = t("ui.close");\n',
);
fs.writeFileSync(
  path.join(dir, "plain.tsx"),
  'import { Text } from "nsh";\nexport const label = "Close";\n',
);

const picker = {
  name: "picker",
  type: "registry:ui",
  files: [{ path: "picker.tsx", type: "registry:ui" }],
};

const libraryTheme = {
  name: "theme",
  type: "registry:theme",
  files: [
    { path: "theme/schema.ts", type: "registry:lib", target: "lib/ui/schema.ts" },
    {
      path: "theme/themes/nsh-gallery/index.ts",
      type: "registry:lib",
      target: "lib/ui/base.ts",
    },
    { path: "theme/preset.ts", type: "registry:lib", target: "lib/ui/preset.ts" },
    { path: "theme/theme.ts", type: "registry:lib", target: "lib/ui/theme.ts" },
  ],
};

const neutralTheme = {
  name: "theme-shadcn",
  type: "registry:theme",
  files: [
    {
      path: "theme/themes/shadcn/theme.json",
      type: "registry:file",
      target: "themes/shadcn/theme.json",
    },
    {
      path: "theme/themes/shadcn/DESIGN.md",
      type: "registry:file",
      target: "themes/shadcn/DESIGN.md",
    },
    {
      path: "theme/themes/shadcn/index.ts",
      type: "registry:lib",
      target: "themes/shadcn.ts",
    },
  ],
  registryDependencies: ["theme"],
};

const themed = {
  name: "themed",
  type: "registry:ui",
  files: [{ path: "themed.tsx", type: "registry:ui" }],
};

/** The item that ships the words `t("ui.…")` looks up: a data file, not an import. */
const translations = {
  name: "i18n",
  type: "registry:file" as const,
  files: [{ path: "locales/ui.yml", type: "registry:file" as const, target: "locales/ui.yml" }],
};

const closer = {
  name: "closer",
  type: "registry:ui" as const,
  files: [{ path: "closer.tsx", type: "registry:ui" as const }],
};

const plain = {
  name: "plain",
  type: "registry:ui" as const,
  files: [{ path: "plain.tsx", type: "registry:ui" as const }],
};

describe("checkRegistryDependencies", () => {
  test("reports a relative import that no item ships", async () => {
    const registry: Registry = { name: "t", homepage: "", items: [picker] };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([
      'picker: imports "./lib/format", which no registry item ships',
    ]);
  });

  test("passes once an item ships it and the importer declares it", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "format",
          type: "registry:lib",
          files: [{ path: "lib/format.ts", type: "registry:lib" }],
        },
        { ...picker, registryDependencies: ["format"] },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([]);
  });

  test("reports a package import the item does not install", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        { name: "clock", type: "registry:ui", files: [{ path: "clock.tsx", type: "registry:ui" }] },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([
      'clock: imports "lucide" but does not declare it in dependencies',
    ]);
  });

  test("passes once the item declares the package it imports", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "clock",
          type: "registry:ui",
          dependencies: ["lucide@^1.66.0"],
          files: [{ path: "clock.tsx", type: "registry:ui" }],
        },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([]);
  });

  test("reports a package it declares but nothing imports", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "label",
          type: "registry:ui",
          dependencies: ["lucide@^1.66.0"],
          files: [{ path: "label.tsx", type: "registry:ui" }],
        },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([
      'label: declares "lucide@^1.66.0" but never imports it',
    ]);
  });

  test("reports an nshm import the item does not install", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "system",
          type: "registry:ui",
          files: [{ path: "system.tsx", type: "registry:ui" }],
        },
        {
          name: "other",
          type: "registry:ui",
          nshDependencies: ["nsh-system-controls@^0.2"],
          files: [{ path: "system.tsx", type: "registry:ui" }],
        },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([
      'system: imports "nsh-system-controls" but does not declare it in nshDependencies',
    ]);
  });

  test("reports an nshm import as a package when nothing in the registry declares it", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "system",
          type: "registry:ui",
          files: [{ path: "system.tsx", type: "registry:ui" }],
        },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([
      'system: imports "nsh-system-controls" but does not declare it in dependencies',
    ]);
  });

  test("passes once the item declares the nshm it imports", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "system",
          type: "registry:ui",
          nshDependencies: ["nsh-system-controls@^0.2"],
          files: [{ path: "system.tsx", type: "registry:ui" }],
        },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([]);
  });

  test("passes when object nshDependencies ships its stand-in alias file", async () => {
    fs.writeFileSync(path.join(dir, "stub.tsx"), "export function Switch() { return null; }\n");
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "system",
          type: "registry:ui",
          nshDependencies: [
            {
              name: "nsh-system-controls@^0.2",
              targets: ["ios", "android"],
              alias: "lib/ui/nsh-system-controls.tsx",
            },
          ],
          files: [
            { path: "system.tsx", type: "registry:ui", target: "components/ui/system.tsx" },
            { path: "stub.tsx", type: "registry:lib", target: "lib/ui/nsh-system-controls.tsx" },
          ],
        },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([]);
  });

  test("reports an nshDependencies alias whose target is not shipped by the item", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "system",
          type: "registry:ui",
          nshDependencies: [
            {
              name: "nsh-system-controls@^0.2",
              targets: ["ios"],
              alias: "lib/ui/missing.tsx",
            },
          ],
          files: [{ path: "system.tsx", type: "registry:ui" }],
        },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([
      'system: declares alias "lib/ui/missing.tsx" for "nsh-system-controls" which neither its files nor its registryDependencies ship',
    ]);
  });

  test("reports an nshm it declares but nothing imports", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "label",
          type: "registry:ui",
          nshDependencies: ["nsh-system-controls@^0.2"],
          files: [{ path: "label.tsx", type: "registry:ui" }],
        },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([
      'label: declares "nsh-system-controls@^0.2" in nshDependencies but never imports it',
    ]);
  });

  test("nsh, which the runtime supplies, needs no dependencies entry", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        { name: "label", type: "registry:ui", files: [{ path: "label.tsx", type: "registry:ui" }] },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([]);
  });

  test("a second theme importing schema/base resolves cleanly against theme", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [libraryTheme, neutralTheme],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([]);
  });

  test("a component's theme package import is the build-time theme's", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [libraryTheme, neutralTheme, themed],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([
      'themed: imports "theme" but does not declare it',
    ]);

    const declared: Registry = {
      ...registry,
      items: [libraryTheme, neutralTheme, { ...themed, registryDependencies: ["theme"] }],
    };
    expect(await checkRegistryDependencies(declared, dir)).toEqual([]);
  });

  test("a relative theme import is the build-time theme's", async () => {
    const relative = {
      name: "relative",
      type: "registry:ui" as const,
      files: [{ path: "relative.tsx", type: "registry:ui" as const }],
    };
    const deeper = {
      name: "deeper",
      type: "registry:lib" as const,
      files: [{ path: "lib/deeper.tsx", type: "registry:lib" as const }],
    };
    const undeclared: Registry = {
      name: "t",
      homepage: "",
      items: [libraryTheme, relative, deeper],
    };
    expect(await checkRegistryDependencies(undeclared, dir)).toEqual([
      'relative: imports "theme" but does not declare it',
      'deeper: imports "theme" but does not declare it',
    ]);

    const declared: Registry = {
      ...undeclared,
      items: [
        libraryTheme,
        { ...relative, registryDependencies: ["theme"] },
        { ...deeper, registryDependencies: ["theme"] },
      ],
    };
    expect(await checkRegistryDependencies(declared, dir)).toEqual([]);
  });

  test("a relative theme import is ignored when the registry ships no theme", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [
        {
          name: "relative",
          type: "registry:ui",
          files: [{ path: "relative.tsx", type: "registry:ui" }],
        },
      ],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([]);
  });

  test('a component that says t("ui.…") declares the item shipping the words', async () => {
    const undeclared: Registry = { name: "t", homepage: "", items: [translations, closer] };
    expect(await checkRegistryDependencies(undeclared, dir)).toEqual([
      'closer: imports "i18n" but does not declare it',
    ]);

    const declared: Registry = {
      ...undeclared,
      items: [translations, { ...closer, registryDependencies: ["i18n"] }],
    };
    expect(await checkRegistryDependencies(declared, dir)).toEqual([]);
  });

  test("a component that says no ui.… word does not declare the words", async () => {
    const registry: Registry = {
      name: "t",
      homepage: "",
      items: [translations, { ...plain, registryDependencies: ["i18n"] }],
    };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([
      'plain: declares "i18n" but never imports it',
    ]);
  });

  test('a t("ui.…") call needs no item when the registry ships no words', async () => {
    const registry: Registry = { name: "t", homepage: "", items: [closer] };
    expect(await checkRegistryDependencies(registry, dir)).toEqual([]);
  });
});

describe("itemUrl", () => {
  test("accepts valid item slugs and rejects path traversal or injection", () => {
    const config = { ...DEFAULT_CONFIG(), registry: "https://example.test/r/{name}.json" };
    expect(itemUrl(config, "button")).toBe("https://example.test/r/button.json");
    expect(itemUrl(config, "theme-apple")).toBe("https://example.test/r/theme-apple.json");
    expect(itemUrl(config, "shadcn-ui")).toBe("https://example.test/r/shadcn-ui.json");

    for (const bad of ["", "../secret", "a/b", "button?x=1", "Button", "foo.bar", "a\\b"]) {
      expect(() => itemUrl(config, bad)).toThrow(/Invalid registry item name/);
    }
  });
});

describe("fetchItem / fetchIndex / resolveTree", () => {
  let server: ReturnType<typeof Bun.serve> | null = null;
  let cacheDir: string | null = null;
  let prevCache: string | undefined;

  function withCache(handler: (pathname: string) => Response | Promise<Response>) {
    prevCache = process.env.SHADCN_NSH_CACHE_DIR;
    cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "shadcn-nsh-reg-"));
    process.env.SHADCN_NSH_CACHE_DIR = cacheDir;
    server = Bun.serve({
      port: 0,
      fetch: (req) => handler(new URL(req.url).pathname),
    });
    return {
      ...DEFAULT_CONFIG(),
      registry: `http://127.0.0.1:${server.port}/{name}.json`,
    };
  }

  afterEach(async () => {
    await server?.stop(true);
    server = null;
    if (prevCache === undefined) delete process.env.SHADCN_NSH_CACHE_DIR;
    else process.env.SHADCN_NSH_CACHE_DIR = prevCache;
    if (cacheDir) fs.rmSync(cacheDir, { recursive: true, force: true });
    cacheDir = null;
  });

  test("fetchItem and fetchIndex reject malformed registry payloads", async () => {
    const config = withCache((pathname) => {
      if (pathname === "/bad-item.json") return Response.json({ name: "bad-item" });
      if (pathname === "/index.json") return Response.json({ name: "r", items: "oops" });
      return new Response("not found", { status: 404 });
    });

    let itemErr: unknown;
    try {
      await fetchItem(config, "bad-item");
    } catch (err) {
      itemErr = err;
    }
    expect(itemErr).toBeInstanceOf(RegistryShapeError);

    let indexErr: unknown;
    try {
      await fetchIndex(config);
    } catch (err) {
      indexErr = err;
    }
    expect(indexErr).toBeInstanceOf(RegistryShapeError);
  });

  test("resolveTree bounds concurrent fetches to at most 8 while keeping dedupe and order", async () => {
    let active = 0;
    let peak = 0;
    const requested: string[] = [];

    const names = Array.from({ length: 20 }, (_, i) => `item-${i}`);
    const config = withCache(async (pathname) => {
      const name = pathname.slice(1, -".json".length);
      requested.push(name);
      active++;
      peak = Math.max(peak, active);
      await Bun.sleep(15);
      active--;
      return Response.json({
        name,
        type: "registry:ui",
        registryDependencies: name === "item-0" ? ["shared-dep"] : [],
        files: [
          {
            path: `packages/ui/${name}.tsx`,
            type: "registry:ui",
            content: `export const x = "${name}";\n`,
          },
        ],
      });
    });

    const items = await resolveTree(config, [...names, "item-0", "shared-dep"]);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(8);
    expect(requested.filter((n) => n === "shared-dep").length).toBe(1);
    expect(items.map((item) => item.name)).toEqual(["shared-dep", ...names]);
  });
});
