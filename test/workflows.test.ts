import { expect, open, test } from "nsh/test";
import fs from "fs/promises";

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
