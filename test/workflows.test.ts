import { expect, open, test } from "nsh/test";
import fs from "fs/promises";
import { applySettings } from "../src/comfy/process";
import { createWorkflowFolder, moveWorkflow, scanWorkflows, workflows } from "../src/comfy/workflows";

const DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_wf_table_test__";
const WF = `${DIR}\\ComfyUI\\user\\default\\workflows`;
const BODY = JSON.stringify({ nodes: [] });

async function cleanTree(dir: string) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const path = `${dir}\\${entry.name}`;
    if (entry.isDirectory()) await cleanTree(path);
    else await fs.unlink(path).catch(() => {});
  }
  await fs.rmdir(dir).catch(() => {});
}

test("the workflow tree selects all rows and deletes them in one go", async () => {
  await fs.mkdir(WF, { recursive: true });
  await fs.writeFile(`${WF}\\alpha.json`, BODY);
  await fs.writeFile(`${WF}\\beta.json`, BODY);
  await fs.mkdir(`${WF}\\nested`, { recursive: true });
  await fs.writeFile(`${WF}\\nested\\gamma.json`, BODY);
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: DIR, port: 8188 }) },
  });
  try {
    await app.press("id:nav-workflows");
    await app.waitFor("alpha.json", { timeout: 10000 });
    expect(app.texts()).toContain("nested");
    expect(app.texts()).toContain("gamma.json");

    await app.press("id:select-alpha.json");
    await app.waitFor("Delete selected (1)", { timeout: 5000 });

    await app.press("text:nested");
    await app.waitUntil(() => !app.texts().includes("gamma.json"), { timeout: 5000 });
    await app.press("text:nested");
    await app.waitFor("gamma.json", { timeout: 5000 });

    await app.press("id:workflow-select-all");
    await app.waitFor("Delete selected (3)", { timeout: 5000 });

    await app.press("id:delete-selected-workflows");
    await app.press("id:confirm-delete");
    await app.waitUntil(
      () =>
        !app.texts().includes("alpha.json") &&
        !app.texts().includes("beta.json") &&
        !app.texts().includes("gamma.json"),
      { timeout: 10000 },
    );
    expect(await fs.exists(`${WF}\\alpha.json`)).toBe(false);
    expect(await fs.exists(`${WF}\\beta.json`)).toBe(false);
    expect(await fs.exists(`${WF}\\nested\\gamma.json`)).toBe(false);
  } finally {
    await cleanTree(DIR);
  }
});

test("createWorkflowFolder makes nested folders and rejects bad or duplicate names", async () => {
  await fs.mkdir(WF, { recursive: true });
  applySettings(DIR, 8188);
  try {
    expect(await createWorkflowFolder("", "New")).toBe("New");
    expect(await fs.exists(`${WF}\\New`)).toBe(true);

    expect(await createWorkflowFolder("New", "Child")).toBe("New\\Child");
    expect(await fs.exists(`${WF}\\New\\Child`)).toBe(true);

    let threw = false;
    try {
      await createWorkflowFolder("", "New");
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);

    threw = false;
    try {
      await createWorkflowFolder("", "a/b");
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);

    threw = false;
    try {
      await createWorkflowFolder("..", "escape");
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  } finally {
    await cleanTree(DIR);
  }
});

test("moveWorkflow moves a file between folders and back to the root", async () => {
  await fs.mkdir(`${WF}\\sub`, { recursive: true });
  await fs.writeFile(`${WF}\\a.json`, BODY);
  applySettings(DIR, 8188);
  try {
    await scanWorkflows();
    const file = workflows().find((f) => f.name === "a.json");
    expect(file !== undefined).toBe(true);
    await moveWorkflow(file!, "sub");
    expect(await fs.exists(`${WF}\\a.json`)).toBe(false);
    expect(await fs.exists(`${WF}\\sub\\a.json`)).toBe(true);

    const moved = workflows().find((f) => f.relativePath === "sub\\a.json");
    expect(moved !== undefined).toBe(true);
    await moveWorkflow(moved!, "");
    expect(await fs.exists(`${WF}\\a.json`)).toBe(true);
    expect(await fs.exists(`${WF}\\sub\\a.json`)).toBe(false);
  } finally {
    await cleanTree(DIR);
  }
});

test("workflow panel creates a folder that shows before any file lands in it", async () => {
  await fs.mkdir(WF, { recursive: true });
  await fs.writeFile(`${WF}\\alpha.json`, BODY);
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: DIR, port: 8188 }) },
  });
  try {
    await app.press("id:nav-workflows");
    await app.waitFor("alpha.json", { timeout: 10000 });
    await app.press("id:new-workflow-folder");
    await app.waitFor("label:Folder name", { timeout: 5000 });
    await app.type("label:Folder name", "Brand New");
    await app.press("id:new-folder-create");
    await app.waitFor("Brand New", { timeout: 5000 });
    expect(await fs.exists(`${WF}\\Brand New`)).toBe(true);
  } finally {
    await cleanTree(DIR);
  }
});

test("dragging a workflow onto a folder moves it in", async () => {
  await fs.mkdir(`${WF}\\target`, { recursive: true });
  await fs.writeFile(`${WF}\\move.json`, BODY);
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: DIR, port: 8188 }) },
  });
  try {
    await app.press("id:nav-workflows");
    await app.waitFor("move.json", { timeout: 10000 });
    expect(app.texts()).toContain("target");

    // The file row sits one 40px row below the folder row; drag up onto it.
    await app.drag("text:move.json", { x: 0, y: -40 });
    await app.waitUntil(() => app.texts().some((text) => text.includes("Moved")), { timeout: 8000 });
    expect(await fs.exists(`${WF}\\move.json`)).toBe(false);
    expect(await fs.exists(`${WF}\\target\\move.json`)).toBe(true);
    // The moved file now shows nested under the (expanded) folder.
    expect(app.texts()).toContain("target");
    expect(app.texts()).toContain("move.json");
  } finally {
    await cleanTree(DIR);
  }
});

test("dragging a workflow onto the header moves it back to the root", async () => {
  await fs.mkdir(`${WF}\\target`, { recursive: true });
  await fs.writeFile(`${WF}\\target\\nested.json`, BODY);
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: DIR, port: 8188 }) },
  });
  try {
    await app.press("id:nav-workflows");
    await app.waitFor("nested.json", { timeout: 10000 });

    // Drag the nested file up to the column header (the root drop zone).
    await app.drag("text:nested.json", { x: 0, y: -100 });
    await app.waitUntil(() => app.texts().some((text) => text.includes("Moved")), { timeout: 8000 });
    expect(await fs.exists(`${WF}\\nested.json`)).toBe(true);
    expect(await fs.exists(`${WF}\\target\\nested.json`)).toBe(false);
  } finally {
    await cleanTree(DIR);
  }
});
