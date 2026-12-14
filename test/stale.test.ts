import { expect, open, test } from "nsh/test";
import fs from "fs/promises";
import { applySettings } from "../src/comfy/process";
import { deleteStaleModels, scanStaleModels, staleModels } from "../src/comfy/modelStale";

const DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_stale_test__";
const CHECKPOINTS = `${DIR}\\ComfyUI\\models\\checkpoints`;
const LORAS = `${DIR}\\ComfyUI\\models\\loras`;

async function cleanTree(dir: string) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const path = `${dir}\\${entry.name}`;
    if (entry.isDirectory()) await cleanTree(path);
    else await fs.unlink(path).catch(() => {});
  }
  await fs.rmdir(dir).catch(() => {});
}

async function seed() {
  await fs.mkdir(CHECKPOINTS, { recursive: true });
  await fs.mkdir(LORAS, { recursive: true });
  await fs.writeFile(`${CHECKPOINTS}\\old.safetensors`, "weights");
  await fs.writeFile(`${LORAS}\\fresh.safetensors`, "weights");
}

test("the old-model scan keeps only the files past the threshold", async () => {
  await seed();
  applySettings(DIR, 8188);
  try {
    await scanStaleModels(0);
    expect(staleModels().length).toBe(2);

    await scanStaleModels(365);
    expect(staleModels().length).toBe(0);

    await scanStaleModels(0);
    const stale = staleModels();
    expect(stale.length).toBe(2);
    expect(stale[0].rel).toBe("old.safetensors");
    expect(stale[0].group).toBe("checkpoints");
    expect(stale[0].days).toBe(0);

    await deleteStaleModels([stale[0].path]);
    expect(await fs.exists(`${CHECKPOINTS}\\old.safetensors`)).toBe(false);
    expect(staleModels().length).toBe(1);
  } finally {
    await cleanTree(DIR);
  }
});

test("the models panel lists old models and deletes one", async () => {
  await seed();
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: DIR, port: 8188 }) },
  });
  try {
    await app.press("id:nav-models");
    await app.press("Old models");
    await app.waitFor("Scan old models");
    await app.clear("label:Days");
    await app.type("label:Days", "0");
    await app.press("Scan old models");
    await app.waitFor("old.safetensors", { timeout: 10000 });
    expect(app.texts().join(" ")).toContain("2 old models");
    expect(app.texts().join(" ")).toContain("checkpoints");

    await app.press("Delete >> nth=0");
    await app.press("id:confirm-delete");
    await app.waitUntil(() => app.texts().join(" ").includes("Deleted 1 old model file"), { timeout: 10000 });
    expect(staleModels().length).toBe(1);
  } finally {
    await cleanTree(DIR);
  }
});
