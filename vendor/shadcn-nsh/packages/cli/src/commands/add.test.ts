import { afterEach, describe, expect, test } from "bun:test";

import { captured, makeFixture, type Fixture } from "../testing/fixture";
import { runAdd } from "./add";

const fixture = (): Fixture =>
  makeFixture({
    items: [
      "theme",
      "sizes",
      "surface",
      "feedback",
      "motion",
      "press-stretch",
      "spinner",
      "utils",
      "look",
      "measure",
      "icons",
      "button",
    ],
    installed: true,
  });

let current: Fixture | null = null;

afterEach(() => {
  current?.remove();
  current = null;
});

describe("add", () => {
  test("writes the item and its dependencies, imports rewritten", async () => {
    current = fixture();
    const out = await captured(() =>
      runAdd(["button"], { cwd: current!.app, registry: current!.url }),
    );

    expect(out.result).toBe(0);
    expect(current.exists("nsh-ui.json")).toBe(true);
    expect(current.exists("components/ui/button.tsx")).toBe(true);
    expect(current.exists("components/ui/spinner.tsx")).toBe(true);
    expect(current.exists("lib/ui/motion.tsx")).toBe(true);
    expect(current.exists("lib/ui/theme.ts")).toBe(true);
    expect(current.exists("theme.json")).toBe(true);
    expect(current.exists("DESIGN.md")).toBe(true);
    expect(current.exists("lib/ui/schema.ts")).toBe(true);
    expect(current.exists("lib/ui/base.ts")).toBe(true);
    expect(current.exists("lib/ui/preset.ts")).toBe(true);
    expect(current.exists("light.tokens.json")).toBe(false);
    expect(current.exists("dark.tokens.json")).toBe(false);
    expect(current.exists("lib/ui/semantics.json")).toBe(false);
    expect(current.read("components/ui/button.tsx")).toContain('from "../../lib/ui/theme"');
    expect(out.lines).toContain("write components/ui/button.tsx");
  });

  test("skips a file that is identical", async () => {
    current = fixture();
    await captured(() => runAdd(["button"], { cwd: current!.app, registry: current!.url }));

    const again = await captured(() =>
      runAdd(["button"], { cwd: current!.app, registry: current!.url }),
    );
    expect(again.lines).toContain("skip components/ui/button.tsx (identical)");
  });

  test("keeps a file the app changed, and says how to see it", async () => {
    current = fixture();
    await captured(() => runAdd(["button"], { cwd: current!.app, registry: current!.url }));
    const changed = `${current.read("components/ui/button.tsx")}// mine\n`;
    current.write("components/ui/button.tsx", changed);

    const again = await captured(() =>
      runAdd(["button"], { cwd: current!.app, registry: current!.url }),
    );

    expect(again.lines).toContain("kept components/ui/button.tsx, differs (run diff)");
    expect(current.read("components/ui/button.tsx")).toBe(changed);
  });

  test("--overwrite replaces it and summarises what that changes", async () => {
    current = fixture();
    await captured(() => runAdd(["button"], { cwd: current!.app, registry: current!.url }));
    const original = current.read("components/ui/button.tsx");
    current.write("components/ui/button.tsx", `${original}// mine\n`);

    const again = await captured(() =>
      runAdd(["button"], { cwd: current!.app, registry: current!.url, overwrite: true }),
    );

    expect(again.lines).toContain("overwrite components/ui/button.tsx (+0 -1)");
    expect(current.read("components/ui/button.tsx")).toBe(original);
  });

  test("--dry-run prints what would happen and writes nothing", async () => {
    current = fixture();
    const out = await captured(() =>
      runAdd(["button"], { cwd: current!.app, registry: current!.url, dryRun: true }),
    );

    expect(out.result).toBe(0);
    expect(out.lines).toContain("would write components/ui/button.tsx");
    expect(out.lines).toContain("would write theme.json");
    expect(out.lines).toContain("would write DESIGN.md");
    expect(out.lines).toContain("would write lib/ui/schema.ts");
    expect(out.text).toContain("Dry run: nothing written.");
    expect(current.exists("components/ui/button.tsx")).toBe(false);
    expect(current.exists("theme.json")).toBe(false);
    expect(current.exists("DESIGN.md")).toBe(false);
    expect(current.exists("nsh-ui.json")).toBe(false);
  });

  test("--dry-run of icons installs no package, and writes no package.json", async () => {
    current = makeFixture({ items: ["theme", "utils", "look", "icons"] });
    const out = await captured(() =>
      runAdd(["icons"], { cwd: current!.app, registry: current!.url, dryRun: true }),
    );

    expect(out.result).toBe(0);
    // Built-in icons declare no npm package. Naming a declared package stays in `utils/deps.test.ts`.
    expect(out.lines.some((line) => line.includes("would install"))).toBe(false);
    expect(out.lines).toContain("would write lib/ui/icons.tsx");
    expect(current.exists("package.json")).toBe(false);
  });

  test("--dry-run --overwrite reports the diff it would apply", async () => {
    current = fixture();
    await captured(() => runAdd(["button"], { cwd: current!.app, registry: current!.url }));
    const changed = `${current.read("components/ui/button.tsx")}// mine\n`;
    current.write("components/ui/button.tsx", changed);

    const out = await captured(() =>
      runAdd(["button"], {
        cwd: current!.app,
        registry: current!.url,
        dryRun: true,
        overwrite: true,
      }),
    );

    expect(out.lines).toContain("would overwrite components/ui/button.tsx (+0 -1)");
    expect(current.read("components/ui/button.tsx")).toBe(changed);
  });

  test("--all adds every registry:ui item", async () => {
    current = fixture();
    const out = await captured(() =>
      runAdd([], { cwd: current!.app, registry: current!.url, all: true }),
    );

    expect(out.result).toBe(0);
    expect(current.exists("components/ui/button.tsx")).toBe(true);
    expect(current.exists("components/ui/spinner.tsx")).toBe(true);
    // The theme is a dependency of both, not a ui item itself.
    expect(current.exists("theme.json")).toBe(true);
    expect(out.text).toContain("Added: all 2 registry:ui items");
  });

  test("keeps a recolored theme without sending the reader to diff", async () => {
    current = fixture();
    await captured(() => runAdd(["button"], { cwd: current!.app, registry: current!.url }));
    const theme = JSON.parse(current.read("theme.json")) as {
      cssVars: { light: Record<string, string> };
    };
    theme.cssVars.light.primary = "#123456";
    current.write("theme.json", `${JSON.stringify(theme, null, 2)}\n`);

    const again = await captured(() =>
      runAdd(["button"], { cwd: current!.app, registry: current!.url }),
    );

    expect(again.lines).toContain("kept theme.json (the app's colors stay)");
    const kept = JSON.parse(current.read("theme.json")) as {
      cssVars: { light: Record<string, string> };
    };
    expect(kept.cssVars.light.primary).toBe("#123456");
  });

  test("merges a theme.json that only lacks keys", async () => {
    current = fixture();
    await captured(() => runAdd(["button"], { cwd: current!.app, registry: current!.url }));
    const theme = JSON.parse(current.read("theme.json")) as {
      cssVars: { light: Record<string, string> };
    };
    delete theme.cssVars.light.primary;
    current.write("theme.json", `${JSON.stringify(theme, null, 2)}\n`);

    const again = await captured(() =>
      runAdd(["button"], { cwd: current!.app, registry: current!.url }),
    );

    expect(again.lines.some((line) => line.startsWith("merge theme.json (added 1 key"))).toBe(true);
    const merged = JSON.parse(current.read("theme.json")) as {
      cssVars: { light: Record<string, string> };
    };
    expect(typeof merged.cssVars.light.primary).toBe("string");
  });

  test("keeps a modified DESIGN.md unless --overwrite replaces it", async () => {
    current = fixture();
    await captured(() => runAdd(["button"], { cwd: current!.app, registry: current!.url }));
    const originalDesign = current.read("DESIGN.md");
    const editedDesign = `${originalDesign}\n`;
    current.write("DESIGN.md", editedDesign);

    const kept = await captured(() =>
      runAdd(["button"], { cwd: current!.app, registry: current!.url }),
    );
    expect(kept.lines).toContain("kept DESIGN.md, differs (run diff)");
    expect(current.read("DESIGN.md")).toBe(editedDesign);

    const replaced = await captured(() =>
      runAdd(["button"], { cwd: current!.app, registry: current!.url, overwrite: true }),
    );
    expect(replaced.lines.some((line) => line.startsWith("overwrite DESIGN.md "))).toBe(true);
    expect(current.read("DESIGN.md")).toBe(originalDesign);
  });

  test("asks for a name when neither components nor --all are given", async () => {
    current = fixture();
    let error: unknown;
    try {
      await runAdd([], { cwd: current.app, registry: current.url });
    } catch (caught) {
      error = caught;
    }
    expect(String(error)).toContain("Name at least one component, or pass --all.");
    expect(current.exists("nsh-ui.json")).toBe(false);
  });
});

describe("add with an item that declares an nshm", () => {
  const system = (): Fixture =>
    makeFixture({
      items: [
        "theme",
        "utils",
        "look",
        "measure",
        "feedback",
        "motion",
        "press-stretch",
        "icons",
        "choice",
        "field-state",
        "haptics",
        "state",
        "switch",
        "system-switch",
      ],
      installed: true,
    });

  test("--dry-run prints the `nsh add` it would run, and writes nothing", async () => {
    current = system();
    const out = await captured(() =>
      runAdd(["system-switch"], {
        cwd: current!.app,
        registry: current!.url,
        dryRun: true,
      }),
    );

    expect(out.result).toBe(0);
    expect(out.lines).toContain(
      "would install nsh-system-controls@^0.2 (nsh add nsh-system-controls@^0.2)",
    );
    expect(current.read("nsh.json")).not.toContain("nsh-system-controls");
    expect(current.exists("components/ui/system-switch.tsx")).toBe(false);
  });

  test("adds `nsh add` to an app whose nsh.json already holds the module in range", async () => {
    current = system();
    current.write(
      "nsh.json",
      `${JSON.stringify(
        {
          name: "T",
          id: "dev.t",
          version: "0.0.0",
          build: 1,
          dependencies: { "nsh-system-controls": "^0.2" },
        },
        null,
        2,
      )}\n`,
    );
    const out = await captured(() =>
      runAdd(["system-switch"], {
        cwd: current!.app,
        registry: current!.url,
        dryRun: true,
      }),
    );

    expect(out.lines).toContain("keep nsh-system-controls (nsh.json has it in range)");
    expect(out.lines.join("\n")).not.toContain("nsh add nsh-system-controls");
  });
});
