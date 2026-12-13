import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { captured } from "../testing/fixture";
import type { NshDependency, RegistryItem } from "../types";
import {
  dependenciesOf,
  ensurePackageJson,
  installDependencies,
  installNshDependencies,
  missingFrom,
  nshDependenciesOf,
  projectOf,
  satisfies,
} from "./deps";

const roots: string[] = [];

/** A directory tree: each path is a file (its parent directories are made), empty means a dir. */
function tree(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "shadcn-nsh-deps-"));
  roots.push(root);
  for (const [relative, content] of Object.entries(files)) {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

const item = (name: string, dependencies?: string[]): RegistryItem => ({
  name,
  type: "registry:ui",
  files: [],
  ...(dependencies === undefined ? {} : { dependencies }),
});

const moduleItem = (name: string, modules?: NshDependency[]): RegistryItem => ({
  name,
  type: "registry:ui",
  files: [],
  ...(modules === undefined ? {} : { nshDependencies: modules }),
});

describe("projectOf", () => {
  test("reads the manager off the lock file", async () => {
    for (const [lock, manager] of [
      ["bun.lock", "bun"],
      ["pnpm-lock.yaml", "pnpm"],
      ["yarn.lock", "yarn"],
    ] as const) {
      const root = tree({ [`app/${lock}`]: "", "app/package.json": "{}" });
      expect(await projectOf(path.join(root, "app"))).toEqual({
        root: path.join(root, "app"),
        manager,
      });
    }
  });

  test("installs with npm when the app has no lock file", async () => {
    const root = tree({ "package.json": "{}" });
    expect((await projectOf(root)).manager).toBe("npm");
  });

  test("runs where the nearest package.json is, with the manager the whole tree names", async () => {
    const root = tree({ "bun.lock": "", "package.json": "{}", "packages/ui/keep": "" });
    expect(await projectOf(path.join(root, "packages/ui"))).toEqual({
      root,
      manager: "bun",
    });
  });

  test("a workspace member installs with the manager its workspace's lock file names", async () => {
    const root = tree({ "bun.lock": "", "package.json": "{}", "apps/client/package.json": "{}" });
    expect(await projectOf(path.join(root, "apps/client"))).toEqual({
      root: path.join(root, "apps/client"),
      manager: "bun",
    });
  });

  test("an app with no package.json at all is its own root", async () => {
    const root = tree({ "app/nsh.json": "{}" });
    expect(await projectOf(path.join(root, "app"))).toEqual({
      root: path.join(root, "app"),
      manager: "npm",
    });
  });
});

describe("dependenciesOf", () => {
  test("collects each package once, as the first item said it", () => {
    expect(
      dependenciesOf([item("a", ["lucide@^1.66.0"]), item("b"), item("c", ["lucide@^1.60.0"])]),
    ).toEqual(["lucide@^1.66.0"]);
  });

  test("is empty when no item declares one", () => {
    expect(dependenciesOf([item("a"), item("b")])).toEqual([]);
  });
});

describe("ensurePackageJson", () => {
  test("writes a minimal one for an app that has none", async () => {
    const root = tree({ "My App/nsh.json": "{}" });
    const app = path.join(root, "My App");

    expect(await ensurePackageJson(app)).toBe(path.join(app, "package.json"));
    expect(JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8"))).toEqual({
      name: "my-app",
      private: true,
      dependencies: {},
    });
  });

  test("leaves the app's own package.json alone", async () => {
    const root = tree({ "package.json": '{"name":"mine"}\n' });
    expect(await ensurePackageJson(root)).toBeNull();
    expect(fs.readFileSync(path.join(root, "package.json"), "utf8")).toBe('{"name":"mine"}\n');
  });
});

describe("installDependencies", () => {
  test("--dry-run prints the command and writes nothing", async () => {
    const root = tree({ "app/bun.lock": "" });
    const app = path.join(root, "app");

    const out = await captured(() =>
      installDependencies(app, [item("tabs", ["lucide@^1.66.0"])], { dryRun: true }),
    );

    expect(out.lines).toEqual(["would install lucide@^1.66.0 (bun add lucide@^1.66.0)"]);
    expect(out.result).toEqual({
      manager: "bun",
      root: app,
      command: "bun add lucide@^1.66.0",
      ok: true,
    });
    expect(fs.existsSync(path.join(app, "package.json"))).toBe(false);
  });

  test("nothing to install when no item declares a package", async () => {
    const root = tree({ "package.json": "{}" });
    expect(await installDependencies(root, [item("tabs")], { dryRun: true })).toBeNull();
  });

  test("an app that pins the package in range keeps its pin: nothing runs", async () => {
    const root = tree({ "bun.lock": "", "package.json": '{"dependencies":{"lucide":"1.66.0"}}' });
    const out = await captured(() =>
      installDependencies(root, [item("tabs", ["lucide@^1.66.0"])], { dryRun: true }),
    );
    expect(out.result).toBeNull();
    expect(out.lines).toEqual(["keep lucide (package.json has it in range)"]);
  });
});

describe("nshDependenciesOf", () => {
  test("one entry per module, the first one said", () => {
    expect(
      nshDependenciesOf([
        moduleItem("system-switch", ["nsh-system-controls@^0.2"]),
        moduleItem("system-tabs", ["nsh-system-controls@^0.3"]),
        item("tabs"),
      ]),
    ).toEqual(["nsh-system-controls@^0.2"]);
  });

  test("nothing when no item declares a module", () => {
    expect(nshDependenciesOf([item("tabs", ["lucide@^1.66.0"])])).toEqual([]);
  });

  test("merges targets across items restricting the same module, or keeps unrestricted if any omits targets", () => {
    expect(
      nshDependenciesOf([
        moduleItem("system-segmented-control", [
          {
            name: "nsh-system-controls@^0.2",
            targets: ["ios"],
            alias: "lib/ui/nsh-system-controls.tsx",
          },
        ]),
        moduleItem("system-switch", [
          {
            name: "nsh-system-controls@^0.2",
            targets: ["ios", "android"],
            alias: "lib/ui/nsh-system-controls.tsx",
          },
        ]),
      ]),
    ).toEqual([
      {
        name: "nsh-system-controls@^0.2",
        targets: ["ios", "android"],
        alias: "lib/ui/nsh-system-controls.tsx",
      },
    ]);

    expect(
      nshDependenciesOf([
        moduleItem("a", [{ name: "nsh-system-controls@^0.2", targets: ["ios"] }]),
        moduleItem("b", ["nsh-system-controls@^0.2"]),
      ]),
    ).toEqual(["nsh-system-controls@^0.2"]);
  });
});

describe("installNshDependencies", () => {
  test("--dry-run prints `nsh add` and writes nothing", async () => {
    const root = tree({ "app/nsh.json": "{}" });
    const app = path.join(root, "app");

    const out = await captured(() =>
      installNshDependencies(app, [moduleItem("system-switch", ["nsh-system-controls@^0.2"])], {
        dryRun: true,
      }),
    );

    expect(out.lines).toEqual([
      "would install nsh-system-controls@^0.2 (nsh add nsh-system-controls@^0.2)",
    ]);
    expect(out.result).toEqual({
      root: app,
      command: "nsh add nsh-system-controls@^0.2",
      ok: true,
    });
    expect(fs.readFileSync(path.join(app, "nsh.json"), "utf8")).toBe("{}");
  });

  test("--dry-run reports targets and alias configuration without touching nsh.json", async () => {
    const initial = JSON.stringify({ dependencies: { "nsh-system-controls": "^0.2" } }, null, 2);
    const root = tree({ "nsh.json": initial });
    const out = await captured(() =>
      installNshDependencies(
        root,
        [
          moduleItem("system-switch", [
            {
              name: "nsh-system-controls@^0.2",
              targets: ["ios", "android"],
              alias: "lib/ui/nsh-system-controls.tsx",
            },
          ]),
        ],
        { dryRun: true },
      ),
    );
    expect(out.lines).toEqual([
      "keep nsh-system-controls (nsh.json has it in range)",
      "would configure nsh.json (nsh-system-controls.targets → [ios, android]; alias nsh-system-controls → ./lib/ui/nsh-system-controls.tsx)",
    ]);
    expect(fs.readFileSync(path.join(root, "nsh.json"), "utf8")).toBe(initial);
  });

  test("nothing to install when no item declares a module", async () => {
    const root = tree({ "nsh.json": "{}" });
    expect(
      await installNshDependencies(root, [item("tabs", ["lucide@^1.66.0"])], { dryRun: true }),
    ).toBeNull();
  });

  test("an app whose nsh.json holds the module in range keeps it (string and object forms)", async () => {
    const root = tree({
      "nsh.json": JSON.stringify({ dependencies: { "nsh-system-controls": "^0.2" } }),
    });
    const out = await captured(() =>
      installNshDependencies(root, [moduleItem("system-switch", ["nsh-system-controls@^0.2"])], {
        dryRun: true,
      }),
    );
    expect(out.result).toBeNull();
    expect(out.lines).toEqual(["keep nsh-system-controls (nsh.json has it in range)"]);

    const objRoot = tree({
      "nsh.json": JSON.stringify({
        dependencies: {
          "nsh-system-controls": { version: "^0.2", targets: ["ios", "android"] },
        },
        resolve: { alias: { "nsh-system-controls": "./lib/ui/nsh-system-controls.tsx" } },
      }),
    });
    const outObj = await captured(() =>
      installNshDependencies(objRoot, [
        moduleItem("system-switch", [
          {
            name: "nsh-system-controls@^0.2",
            targets: ["ios", "android"],
            alias: "lib/ui/nsh-system-controls.tsx",
          },
        ]),
      ]),
    );
    expect(outObj.result).toBeNull();
    expect(outObj.lines).toEqual(["keep nsh-system-controls (nsh.json has it in range)"]);
  });

  test("configures targets and relative alias in single-app and monorepo nsh.json, preserving custom entries", async () => {
    const singleRoot = tree({
      "nsh.json": '{\n  "dependencies": {\n    "nsh-system-controls": "^0.2"\n  }\n}\n',
    });
    await installNshDependencies(singleRoot, [
      moduleItem("system-switch", [
        {
          name: "nsh-system-controls@^0.2",
          targets: ["ios", "android"],
          alias: "lib/ui/nsh-system-controls.tsx",
        },
      ]),
    ]);
    const singleManifest = JSON.parse(fs.readFileSync(path.join(singleRoot, "nsh.json"), "utf8"));
    expect(singleManifest).toEqual({
      dependencies: {
        "nsh-system-controls": { version: "^0.2", targets: ["ios", "android"] },
      },
      resolve: {
        alias: {
          "nsh-system-controls": "./lib/ui/nsh-system-controls.tsx",
        },
      },
    });

    const monoRoot = tree({
      "apps/web/nsh.json": JSON.stringify({
        dependencies: {
          "nsh-system-controls": { version: "^0.2", targets: ["ios"] },
        },
        resolve: {
          alias: { "@": "./" },
        },
      }),
      "apps/desktop/nsh.json": JSON.stringify({
        dependencies: { "nsh-system-controls": "^0.2" },
        resolve: { alias: { "nsh-system-controls": "./custom-stub.ts" } },
      }),
    });
    const uiRoot = path.join(monoRoot, "packages/ui");
    await installNshDependencies(
      uiRoot,
      [
        moduleItem("system-switch", [
          {
            name: "nsh-system-controls@^0.2",
            targets: ["ios", "android"],
            alias: "lib/ui/nsh-system-controls.tsx",
          },
        ]),
      ],
      { apps: [path.join(monoRoot, "apps/web"), path.join(monoRoot, "apps/desktop")] },
    );

    const webManifest = JSON.parse(
      fs.readFileSync(path.join(monoRoot, "apps/web/nsh.json"), "utf8"),
    );
    expect(webManifest).toEqual({
      dependencies: {
        "nsh-system-controls": { version: "^0.2", targets: ["ios", "android"] },
      },
      resolve: {
        alias: {
          "@": "./",
          "nsh-system-controls": "../../packages/ui/lib/ui/nsh-system-controls.tsx",
        },
      },
    });
    const desktopManifest = JSON.parse(
      fs.readFileSync(path.join(monoRoot, "apps/desktop/nsh.json"), "utf8"),
    );
    expect(desktopManifest.dependencies["nsh-system-controls"]).toEqual({
      version: "^0.2",
      targets: ["ios", "android"],
    });
    expect(desktopManifest.resolve.alias["nsh-system-controls"]).toBe("./custom-stub.ts");
  });

  test("an app whose nsh.json holds an older module installs the registry's range", async () => {
    const root = tree({
      "nsh.json": JSON.stringify({ dependencies: { "nsh-system-controls": "^0.1.0" } }),
    });
    const out = await captured(() =>
      installNshDependencies(root, [moduleItem("system-switch", ["nsh-system-controls@^0.2"])], {
        dryRun: true,
      }),
    );
    expect(out.lines).toEqual([
      "would install nsh-system-controls@^0.2 (nsh add nsh-system-controls@^0.2)",
    ]);

    const objRoot = tree({
      "nsh.json": JSON.stringify({
        dependencies: { "nsh-system-controls": { version: "^0.1.0", targets: ["ios"] } },
      }),
    });
    const objOut = await captured(() =>
      installNshDependencies(objRoot, [moduleItem("system-switch", ["nsh-system-controls@^0.2"])], {
        dryRun: true,
      }),
    );
    expect(objOut.lines).toEqual([
      "would install nsh-system-controls@^0.2 (nsh add nsh-system-controls@^0.2)",
    ]);
  });

  test("an install that cannot start says so and keeps the command to run", async () => {
    const root = tree({ "nsh.json": "{}" });
    const previous = process.env.PATH;
    process.env.PATH = "/nonexistent";
    try {
      const out = await captured(() =>
        installNshDependencies(root, [moduleItem("system-switch", ["nsh-system-controls@^0.2"])]),
      );
      expect(out.result?.ok).toBe(false);
      expect(out.errors[0]).toStartWith("shadcn-nsh: `nsh add nsh-system-controls@^0.2` failed");
      expect(out.errors[1]).toBe(
        `      run it yourself: cd ${root} && nsh add nsh-system-controls@^0.2`,
      );
    } finally {
      process.env.PATH = previous;
    }
  });
});

describe("satisfies", () => {
  test("a caret range takes its own version and later ones of the same major", () => {
    for (const ok of [
      "1.66.0",
      "^1.66.0",
      "~1.68.2",
      "1.70.1",
      ">=1.66.0",
      "workspace:*",
      "latest",
    ]) {
      expect(satisfies(ok, "lucide@^1.66.0")).toBe(true);
    }
    for (const no of ["1.50.0", "^1.65.9", "2.0.0", "0.9.0"]) {
      expect(satisfies(no, "lucide@^1.66.0")).toBe(false);
    }
  });

  test("a two-part range reads as a version (`^0.2` is `0.2.0`)", () => {
    expect(satisfies("0.2.0", "x@^0.2")).toBe(true);
    expect(satisfies("0.1.0", "x@^0.2")).toBe(false);
  });

  test("a caret on 0.x holds its minor", () => {
    expect(satisfies("0.4.2", "x@^0.4.0")).toBe(true);
    expect(satisfies("0.5.0", "x@^0.4.0")).toBe(false);
  });
});

describe("missingFrom", () => {
  test("drops what package.json declares in range, in any dependency field", async () => {
    const root = tree({
      "package.json": JSON.stringify({
        dependencies: { lucide: "1.66.0" },
        devDependencies: { old: "1.0.0" },
      }),
    });
    expect(await missingFrom(root, ["lucide@^1.66.0", "old@^2.0.0", "new@^1.0.0"])).toEqual([
      "old@^2.0.0",
      "new@^1.0.0",
    ]);
  });
});
