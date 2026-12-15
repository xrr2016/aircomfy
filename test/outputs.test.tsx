import { expect, open, test } from "nsh/test";
import fs from "fs/promises";

const DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_outputs_test__";
const OUT = `${DIR}\\ComfyUI\\output`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("outputs panel lists files, previews, filters and deletes them", async () => {
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(`${OUT}\\demo.png`, PNG);
  await fs.writeFile(`${OUT}\\demo.mp4`, "video");
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: DIR, port: 8188 }) },
  });
  try {
    await app.press("id:nav-outputs");
    await app.waitFor("demo.png", { timeout: 10000 });
    expect(app.texts()).toContain("2 files");
    expect(app.accessibility("id:output-demo.png")?.role).toBe("button");

    await app.press("id:output-demo.png");
    await app.waitUntil(() => app.texts().filter((t) => t === "demo.png").length >= 2, { timeout: 5000 });
    expect(app.texts().join(" ")).toContain("demo.png");
    await app.keyboard.press("escape");
    await app.waitUntil(() => app.texts().filter((t) => t === "demo.png").length === 1, { timeout: 5000 });

    await app.press("Videos");
    await app.waitUntil(() => app.texts().includes("1 file"), { timeout: 5000 });
    expect(app.shows("id:output-demo.png")).toBe(false);
    expect(app.shows("id:output-demo.mp4")).toBe(true);

    await app.press("id:output-demo.mp4");
    await app.waitUntil(() => app.texts().filter((t) => t === "demo.mp4").length >= 2, { timeout: 5000 });
    await app.press("Delete");
    await app.waitFor("id:confirm-delete");
    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.shows("id:confirm-delete"), { timeout: 5000 });
    expect(app.texts().filter((t) => t === "demo.mp4").length).toBeGreaterThanOrEqual(2);
    await app.press("Delete");
    await app.press("id:confirm-delete");
    await app.waitUntil(() => !app.texts().includes("demo.mp4"), { timeout: 10000 });
  } finally {
    await cleanTree(DIR);
  }
});

test("outputs panel virtualizes long lists and picks up new files", async () => {
  const dir = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_outputs_long_test__";
  const out = `${dir}\\ComfyUI\\output`;
  await fs.mkdir(out, { recursive: true });
  // Written oldest first, so many-00.png is the newest and sits at the top.
  for (let i = 59; i >= 0; i--) {
    const path = `${out}\\many-${String(i).padStart(2, "0")}.png`;
    await fs.writeFile(path, PNG);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: dir, port: 8188 }) },
  });
  try {
    await app.press("id:nav-outputs");
    await app.waitFor("60 files", { timeout: 10000 });
    await app.waitFor("id:output-many-00.png");
    expect(app.shows("id:output-many-59.png")).toBe(false);
    await app.scroll("id:outputs-scroll", 8000);
    await app.waitFor("id:output-many-59.png", { timeout: 5000 });
    expect(app.shows("id:output-many-00.png")).toBe(false);
    await fs.writeFile(`${out}\\fresh.png`, PNG);
    await app.waitFor("61 files", { timeout: 8000 });
    await app.scroll("id:outputs-scroll", -8000);
    await app.waitFor("id:output-fresh.png", { timeout: 5000 });
  } finally {
    await cleanTree(dir);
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
