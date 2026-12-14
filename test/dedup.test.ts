import { expect, open, test } from "nsh/test";
import fs from "fs/promises";
import { applySettings } from "../src/comfy/process";
import { scanDuplicates, duplicates, deleteDuplicateFiles } from "../src/comfy/modelDedup";

const DEDUP_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_dedup_test__";
const MODELS = `${DEDUP_DIR}\\ComfyUI\\models`;
const CHECKPOINTS = `${MODELS}\\checkpoints`;
const VAE = `${MODELS}\\vae`;
const LORAS = `${MODELS}\\loras`;

const WEIGHT = Buffer.from("the same weights, copied into two folders", "utf8");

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
  await fs.mkdir(VAE, { recursive: true });
  await fs.mkdir(LORAS, { recursive: true });
  await fs.writeFile(`${CHECKPOINTS}\\shared.safetensors`, WEIGHT);
  await fs.writeFile(`${VAE}\\shared.safetensors`, WEIGHT);
  await fs.writeFile(`${LORAS}\\other.safetensors`, Buffer.from("a different model", "utf8"));
}

test("duplicate scan groups same-content files and deletes the copies", async () => {
  await seed();
  applySettings(DEDUP_DIR, 8188);
  try {
    await scanDuplicates();
    const groups = duplicates();
    expect(groups.length).toBe(1);
    expect(groups[0].files.length).toBe(2);
    const paths = groups[0].files.map((f) => f.path).sort();
    expect(paths).toEqual([`${CHECKPOINTS}\\shared.safetensors`, `${VAE}\\shared.safetensors`].sort());

    // The most recently modified copy is the recommended keep.
    const keep = groups[0].files[0].path;
    const copy = groups[0].files[1].path;
    await deleteDuplicateFiles([copy]);
    expect(await fs.exists(copy)).toBe(false);
    expect(await fs.exists(keep)).toBe(true);
    expect(duplicates().length).toBe(0);  } finally {
    await cleanTree(DEDUP_DIR);
  }
});

test("the models panel finds duplicates and removes a copy", async () => {
  await seed();
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: DEDUP_DIR, port: 8188 }) },
  });
  try {
    await app.press("id:nav-models");
    await app.press("Duplicates");
    await app.press("Scan duplicates");
    await app.waitFor("Delete 1 duplicate", { timeout: 10000 });
    expect(app.texts().join(" ")).toContain("Keep");
  expect(app.texts().join(" ")).toContain("Duplicate groups: 1");

    await app.press("Delete 1 duplicate");
    await app.waitFor("id:confirm-delete", { timeout: 5000 });
    await app.press("id:confirm-delete");
    await app.waitUntil(() => app.texts().join(" ").includes("Deleted 1 duplicate file"), { timeout: 10000 });
    const left = await fs.exists(`${VAE}\\shared.safetensors`);
    const right = await fs.exists(`${CHECKPOINTS}\\shared.safetensors`);
    expect(left !== right).toBe(true);
    expect(await fs.exists(`${LORAS}\\other.safetensors`)).toBe(true);
  } finally {
    await cleanTree(DEDUP_DIR);
  }
});
