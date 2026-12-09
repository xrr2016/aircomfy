import { expect, open, test } from "nsh/test";
import process from "process";
import fs from "fs/promises";

const WF_ROOT = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_test__\\ComfyUI\\user\\default\\workflows";
const WF_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_test__";

test("app opens with the three sections", async () => {
  const app = await open("./App.tsx");
  await app.waitFor("AirComfy");
  expect(app.texts()).toContain("ComfyUI");
  expect(app.texts()).toContain("Models");
  expect(app.texts()).toContain("Settings");
});

test("settings show the directory check", async () => {
  const app = await open("./App.tsx", { platform: "windows" });
  await app.waitFor("ComfyUI");
  await app.press("Settings");
  await app.waitFor("not checked");
  await app.press("Check");
  await app.waitFor("valid ComfyUI directory");
});

test("models scan lists groups", async () => {
  const app = await open("./App.tsx", { platform: "windows" });
  await app.waitFor("ComfyUI");
  await app.press("Models");
  await app.press("Rescan");
  await app.wait(1500);
  const texts = app.texts().join(" ");
  expect(texts).toContain("files");
  expect(texts).not.toContain("models 目录不存在");
});

test("sidebar collapses to an icon rail and reopens by its button and mod+b", async () => {
  const app = await open("./App.tsx", { platform: "windows" });
  await app.waitFor("AirComfy");
  const paneX = () => app.layout("id:content-pane")?.x;
  await app.waitUntil(() => paneX() === 184, { timeout: 5000 });
  await app.press("id:sidebar-toggle");
  await app.waitUntil(() => paneX() === 64, { timeout: 5000 });
  expect(app.shows("id:rail-toggle")).toBe(true);
  await app.press("id:rail-tab-models");
  await app.waitFor("Rescan");
  await app.press("id:rail-toggle");
  await app.waitUntil(() => paneX() === 184, { timeout: 5000 });
  await app.keyboard.press("mod+b");
  await app.waitUntil(() => paneX() === 64, { timeout: 5000 });
  await app.keyboard.press("mod+b");
  await app.waitUntil(() => paneX() === 184, { timeout: 5000 });
});

test("the sidebar's state comes back at the next launch", async () => {
  const app = await open("./App.tsx", { platform: "windows", storage: { sidebarOpen: "false" } });
  await app.waitFor("Start");
  await app.waitUntil(() => app.layout("id:content-pane")?.x === 64, { timeout: 5000 });
  expect(app.shows("id:rail-toggle")).toBe(true);
});

test("the sidebar collapses at once with reduced motion", async () => {
  const app = await open("./App.tsx", { platform: "windows", reducedMotion: true });
  await app.waitFor("AirComfy");
  const paneX = () => app.layout("id:content-pane")?.x;
  await app.press("id:sidebar-toggle");
  await app.waitUntil(() => paneX() === 64, { timeout: 5000 });
  await app.keyboard.press("mod+b");
  await app.waitUntil(() => paneX() === 184, { timeout: 5000 });
});

test("workflow page lists, views, imports and deletes workflows", async () => {
  // An isolated comfyDir keeps the test off the machine's real workflows.
  await fs.mkdir(WF_ROOT, { recursive: true });
  await fs.writeFile(`${WF_ROOT}\\demo.json`, '{"nodes":[{"type":"KSampler"},{"type":"SaveImage"}]}');
  const app = await open("./App.tsx", {
    platform: "windows",
    storage: { "settings.v1": JSON.stringify({ comfyDir: WF_DIR, port: 8188 }) },
  });
  try {
    await app.press("Workflows");
    await app.waitFor("demo.json", { timeout: 10000 });
    expect(app.texts()).toContain("1 workflows");

    // View opens the panel with the workflow's size and node count.
    await app.press("View >> nth=0");
    await app.waitFor("Close");
    expect(app.texts().join(" ")).toContain("2 nodes");
    await app.press("Close");

    // Import copies the picked workflow into the folder.
    app.onPick(() => [
      {
        name: "imported.json",
        type: "application/json",
        data: new TextEncoder().encode('{"nodes":[{"type":"KSampler"}]}'),
      },
    ]);
    await app.press("Import");
    await app.waitFor("imported.json", { timeout: 10000 });
    expect(app.picks().some((p) => p.kind === "files" && p.multiple)).toBe(true);
    expect(app.texts()).toContain("2 workflows");

    // Cancelling keeps the file; confirming removes it.
    const listed = () => app.texts().filter((t) => t.endsWith(".json")).length;
    const before = listed();
    app.onDialog(() => "Cancel");
    await app.press("Delete >> nth=0");
    expect(listed()).toBe(before);
    app.onDialog(() => "Delete");
    await app.press("Delete >> nth=0");
    await app.waitUntil(() => listed() === before - 1, { timeout: 10000 });
  } finally {
    for (const name of ["demo.json", "imported.json", "imported (1).json"]) {
      await fs.unlink(`${WF_ROOT}\\${name}`).catch(() => {});
    }
    for (const dir of [
      WF_ROOT,
      "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_test__\\ComfyUI\\user\\default",
      "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_test__\\ComfyUI\\user",
      "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_test__\\ComfyUI",
      WF_DIR,
    ]) {
      await fs.rmdir(dir).catch(() => {});
    }
  }
});

// CI 没有本机 ComfyUI 可启动，真实启动测试只在本地跑
const liveBoot = process.env.CI === "true" ? test.skip : test;

liveBoot("start boots ComfyUI to ready, stop ends it", async () => {
  const app = await open("./App.tsx", { platform: "windows", network: "live" });
  await app.waitFor("ComfyUI");
  await app.press("Start");
  // Real boot on desktop hosts; measured ~13 s cold to the first 2xx.
  await app.waitFor("ready", { timeout: 120000 });
  // The log lives in a side drawer now; open it, and the Terminal shows the
  // server's startup output (its cells are not in texts(), so check the node).
  await app.press("Log");
  await app.waitUntil(() => app.accessibility("label:ComfyUI output") !== null, { timeout: 10000 });
  await app.press("Stop");
  // The badge shows the raw status only while running; when the server stops
  // it reads "off" (and the WebView falls back to its blank overlay).
  await app.waitFor("off");
}, 180000);
