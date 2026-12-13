import { expect, open, test } from "nsh/test";
import fs from "fs/promises";

const DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_outputs_test__";
const OUT = `${DIR}\\ComfyUI\\output`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("outputs panel lists files, previews, filters and deletes them", async () => {
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(`${OUT}\\demo.png`, PNG);
  await fs.writeFile(`${OUT}\\demo.mp4`, "video");
  const app = await open("./App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: DIR, port: 8188 }) },
  });
  try {
    await app.press("id:nav-outputs");
    await app.waitFor("demo.png", { timeout: 10000 });
    expect(app.texts()).toContain("2 个文件");

    await app.press("id:output-demo.png");
    await app.waitFor("id:output-detail-close", { timeout: 5000 });
    expect(app.texts().join(" ")).toContain("demo.png");
    await app.press("id:output-detail-close");
    await app.waitUntil(() => !app.shows("id:output-detail-close"), { timeout: 5000 });

    await app.press("视频");
    await app.waitUntil(() => app.texts().includes("1 个文件"), { timeout: 5000 });
    expect(app.shows("id:output-demo.png")).toBe(false);
    expect(app.shows("id:output-demo.mp4")).toBe(true);

    await app.press("id:output-demo.mp4");
    await app.waitFor("id:output-detail-close", { timeout: 5000 });
    await app.press("删除");
    await app.press("id:confirm-delete");
    await app.waitUntil(() => !app.texts().includes("demo.mp4"), { timeout: 10000 });
  } finally {
    await cleanTree(DIR);
  }
});

async function cleanTree(dir: string) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const path = `${dir}\\${entry.name}`;
    if (entry.isDirectory()) await cleanTree(path);
    else await fs.unlink(path).catch(() => {});
  }
  await fs.rmdir(dir).catch(() => {});
}
