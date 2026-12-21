import { expect, open, test } from "nsh/test";
import process from "process";
import fs from "fs/promises";
import { applySettings, cmdWithEnv, launchEnv, proxyEnabled, proxyUrl } from "../src/comfy/process";
import { routeModelDir } from "../src/comfy/models";
import { useWorkflow } from "../src/comfy/workflows";
import { checkNodeUpdate, updateNode } from "../src/comfy/nodes";
import { normalizeProxyUrl } from "../src/features/settings";

const WF_ROOT = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_test__\\ComfyUI\\user\\default\\workflows";
const WF_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_test__";
const WF_DROP_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_drop_test__";
const WF_DROP_ROOT = `${WF_DROP_DIR}\\ComfyUI\\user\\default\\workflows`;
const PLUGIN_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_plugins_test__";
const PLUGIN_ROOT = `${PLUGIN_DIR}\\ComfyUI\\custom_nodes`;
const PROXY_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_proxy_test__";
const DROP_CN_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_drop_cn_test__";
const DROP_CN_ROOT = `${DROP_CN_DIR}\\ComfyUI\\user\\default\\workflows`;
const SETTINGS_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_settings_test__";
const RESET_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_reset_test__";
const CANVAS_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_canvas_dir_test__";
const MODELS_DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_models_test__";
const MODELS_CHECKPOINTS = `${MODELS_DIR}\\ComfyUI\\models\\checkpoints`;

const comfyStorage = (dir: string) => ({
  "settings.v1": JSON.stringify({ comfyDir: dir, port: 8188 }),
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

test("app opens with the sections", async () => {
  const app = await open("../App.tsx", { platform: "windows", width: 1280 });
  await app.waitFor("Start");
  expect(app.shows("id:nav-workflows")).toBe(true);
  expect(app.texts()).toContain("Workflows");
  expect(app.texts()).toContain("Plugins");
  expect(app.texts()).toContain("Models");
  expect(app.shows("id:nav-settings")).toBe(true);
  expect(app.shows("id:open-github")).toBe(true);
  expect(app.shows("label:Show log")).toBe(true);
  expect(app.texts()).toContain("Choose the ComfyUI folder to get started");
  expect(app.texts()).toContain("Choose");
  expect(app.texts()).not.toContain("D:\\Programs\\ComfyUI_windows_portable\\ComfyUI\\custom_nodes");
});

test("prompts can be created, edited, and deleted", async () => {
  const app = await open("../App.tsx", { platform: "windows", width: 1280 });
  await app.waitFor("Start");
  await app.press("id:nav-prompts");
  await app.waitFor("id:prompt-new");

  // Create with an explicit usage title and a positive body.
  await app.press("id:prompt-new");
  await app.waitFor("label:Prompt title");
  await app.paste("label:Prompt title", { text: "Test usage" });
  await app.paste("label:Prompt content", { text: "A test prompt body" });
  expect(app.value("label:Prompt content")).toBe("A test prompt body");
  await app.press("id:prompt-save");
  await app.waitFor("A test prompt body");
  expect(app.value("label:Edit title Test usage")).toBe("Test usage");
  expect(app.texts()).toContain("Positive");

  // Copy puts the content on the clipboard and confirms.
  await app.press("label:Copy Test usage");
  await app.waitFor("Copied");

  // Content edits in place; the title stays as the usage label.
  await app.clear("label:Edit Test usage");
  await app.paste("label:Edit Test usage", { text: "Updated body" });
  await app.waitFor("Updated body");

  // A prompt created as negative keeps its kind and its own title.
  await app.press("id:prompt-new");
  await app.waitFor("label:Prompt title");
  await app.press("Negative");
  await app.paste("label:Prompt title", { text: "Negative usage" });
  await app.paste("label:Prompt content", { text: "Negative body" });
  await app.press("id:prompt-save");
  await app.waitFor("Negative body");
  expect(app.value("label:Edit title Negative usage")).toBe("Negative usage");
  expect(app.texts()).toContain("Negative");

  // Delete one row, then select the rest and delete them together.
  await app.press("label:Delete Test usage");
  await app.press("id:confirm-delete");
  await app.waitUntil(() => !app.texts().includes("Updated body"), { timeout: 10000 });

  await app.press("id:prompt-select-all");
  await app.waitFor("Delete selected (1)", { timeout: 5000 });
  await app.press("id:prompt-delete-selected");
  await app.press("id:confirm-delete");
  await app.waitFor("No prompts", { timeout: 10000 });
});

test("title bar and status bar buttons show a hover background", async () => {
  const app = await open("../App.tsx", { platform: "windows", width: 1280 });
  await app.waitFor("Workflows");
  for (const id of ["id:nav-workflows", "id:nav-settings", "id:toggle-log"]) {
    const before = app.viewStyle(id)?.backgroundColor;
    await app.hover(id);
    const after = app.viewStyle(id)?.backgroundColor;
    expect(after).not.toBe(before);
    expect(after).toBeTruthy();
  }
});

test("the app checks for updates on launch and offers the install at the bottom", async () => {
  const checks: number[] = [];
  const downloads: number[] = [];
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    modules: {
      "nsh/updater": {
        checkForUpdate: () => {
          checks.push(1);
          return {
            version: "9.9.9",
            notes: "Test release",
            url: "https://example.com/9.9.9",
            canInstall: true,
            shell: false,
          };
        },
        downloadUpdate: (onProgress: any) => {
          downloads.push(1);
          onProgress?.({ received: 50, total: 100 });
          return Promise.resolve();
        },
        installAndRestart: () => Promise.resolve(),
      },
    },
  });
  await app.waitFor("Start");
  // The bottom bar names the running version by default.
  await app.waitFor("id:app-version");
  expect(app.texts().some((t) => /^v\d+\.\d+\.\d+$/.test(t))).toBe(true);
  // The launch check finds the update and downloads it without a click.
  await app.waitUntil(() => checks.length > 0 && downloads.length > 0, { timeout: 10000 });
  // The bottom bar turns into the install button once the download finishes.
  await app.waitFor("id:update-install", { timeout: 10000 });
  expect(app.texts().join(" ")).toContain("Install 9.9.9");
  // The settings sheet no longer carries its own update card.
  await app.press("id:nav-settings");
  await app.waitFor("not checked");
  expect(app.texts().join(" ")).not.toContain("App update");
});

test("settings chooses the ComfyUI directory", async () => {
  await fs.mkdir(`${SETTINGS_DIR}\\python_embeded`, { recursive: true });
  await fs.writeFile(`${SETTINGS_DIR}\\python_embeded\\python.exe`, "");
  await fs.mkdir(`${SETTINGS_DIR}\\ComfyUI`, { recursive: true });
  await fs.writeFile(`${SETTINGS_DIR}\\ComfyUI\\main.py`, "");
  const folderPickerCalls: string[][] = [];
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    modules: {
      process: {
        run: async (command: string, args: string[]) => {
          if (command !== "powershell.exe") return { code: 0, stdout: "", stderr: "" };
          folderPickerCalls.push([command, ...args]);
          return { code: 0, stdout: SETTINGS_DIR, stderr: "" };
        },
      },
    },
  });
  try {
    await app.waitFor("Start");
    await app.press("id:nav-settings");
    await app.waitFor("not checked");
    expect(app.accessibility("label:ComfyUI install path")?.value ?? "").not.toContain(
      "D:\\Programs\\ComfyUI_windows_portable",
    );
    await app.press("Check");
    await app.waitFor("choose a ComfyUI folder");
    await app.press("label:ComfyUI install path");
    await app.waitFor("valid ComfyUI directory");
    expect(folderPickerCalls.length).toBe(1);
    expect(folderPickerCalls[0]?.join(" ") ?? "").toContain("FolderBrowserDialog");
  } finally {
    await cleanTree(SETTINGS_DIR);
  }
});

test("settings resets the ComfyUI directory without touching the port", async () => {
  await fs.mkdir(`${RESET_DIR}\\python_embeded`, { recursive: true });
  await fs.writeFile(`${RESET_DIR}\\python_embeded\\python.exe`, "");
  await fs.mkdir(`${RESET_DIR}\\ComfyUI`, { recursive: true });
  await fs.writeFile(`${RESET_DIR}\\ComfyUI\\main.py`, "");
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: RESET_DIR, port: 8199 }) },
  });
  try {
    await app.waitFor("Start");
    await app.press("id:nav-settings");
    await app.waitUntil(() => app.value("label:ComfyUI install path") === RESET_DIR, { timeout: 5000 });
    await app.press("Check");
    await app.waitFor("valid ComfyUI directory");
    expect(app.enabled("id:settings-reset-dir")).toBe(true);
    await app.press("id:settings-reset-dir");
    await app.waitUntil(() => app.value("label:ComfyUI install path") === "", { timeout: 5000 });
    await app.waitFor("not checked");
    expect(app.enabled("id:settings-reset-dir")).toBe(false);
    const saved = JSON.parse(app.storage()["settings.v1"] ?? "{}");
    expect(saved.comfyDir).toBeUndefined();
    expect(saved.port).toBe(8199);
    await app.back();
    await app.waitFor("Choose the ComfyUI folder to get started");
  } finally {
    await cleanTree(RESET_DIR);
  }
});

test("settings chooses the folder with a semantic button", async () => {
  await fs.mkdir(`${SETTINGS_DIR}\\python_embeded`, { recursive: true });
  await fs.writeFile(`${SETTINGS_DIR}\\python_embeded\\python.exe`, "");
  await fs.mkdir(`${SETTINGS_DIR}\\ComfyUI`, { recursive: true });
  await fs.writeFile(`${SETTINGS_DIR}\\ComfyUI\\main.py`, "");
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    modules: {
      process: {
        run: async (command: string) =>
          command === "powershell.exe"
            ? { code: 0, stdout: SETTINGS_DIR, stderr: "" }
            : { code: 0, stdout: "", stderr: "" },
      },
    },
  });
  try {
    await app.waitFor("Start");
    await app.press("id:nav-settings");
    await app.waitFor("not checked");
    expect(app.accessibility("id:settings-choose-dir")?.role).toBe("button");
    await app.press("id:settings-choose-dir");
    await app.waitFor("valid ComfyUI directory");
  } finally {
    await cleanTree(SETTINGS_DIR);
  }
});

test("canvas empty state picks and applies the ComfyUI directory", async () => {
  await fs.mkdir(`${CANVAS_DIR}\\python_embeded`, { recursive: true });
  await fs.writeFile(`${CANVAS_DIR}\\python_embeded\\python.exe`, "");
  await fs.mkdir(`${CANVAS_DIR}\\ComfyUI`, { recursive: true });
  await fs.writeFile(`${CANVAS_DIR}\\ComfyUI\\main.py`, "");
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    modules: {
      process: {
        run: async (command: string) =>
          command === "powershell.exe"
            ? { code: 0, stdout: CANVAS_DIR, stderr: "" }
            : { code: 0, stdout: "", stderr: "" },
      },
    },
  });
  try {
    await app.waitFor("Choose");
    await app.press("Choose");
    await app.waitFor(CANVAS_DIR);
    expect(app.texts()).not.toContain("Choose");
  } finally {
    await cleanTree(CANVAS_DIR);
  }
});

test("settings switches the launcher between English and Chinese", async () => {
  const app = await open("../App.tsx", { platform: "windows", width: 1280 });
  try {
    await app.waitFor("Workflows");
    await app.press("id:nav-settings");
    await app.waitFor("Language");
    await app.press("简体中文");
    await app.waitFor("工作流");
    expect(app.texts()).toContain("设置");
    await app.waitUntil(() => app.storage()["ui.language.v1"] === "zh-CN", { timeout: 5000 });
    await app.press("English");
    await app.waitFor("Workflows");
    expect(app.texts()).toContain("Settings");
  } finally {
    // no fixtures to clean: the locale lives in this test's storage only
  }
});

test("the saved language applies on the next launch", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "ui.language.v1": "zh-CN" },
  });
  await app.waitFor("工作流");
  expect(app.texts()).toContain("插件");
  expect(app.texts()).toContain("模型");
});

test("proxy addresses are validated before reaching cmd.exe", () => {
  expect(normalizeProxyUrl("127.0.0.1:7890")).toBe("http://127.0.0.1:7890");
  expect(normalizeProxyUrl("http://127.0.0.1:7890/")).toBe("http://127.0.0.1:7890");
  expect(normalizeProxyUrl("socks5://127.0.0.1:1080")).toBe("socks5://127.0.0.1:1080");
  expect(normalizeProxyUrl("")).toBe("");
  expect(normalizeProxyUrl("http://127.0.0.1:7890 & calc")).toBeNull();
  expect(normalizeProxyUrl("127.0.0.1:99999")).toBeNull();
  expect(cmdWithEnv(["python", "main.py"]).join(" ")).toBe("/c python main.py");
  expect(cmdWithEnv(["python", "main.py"], { HTTP_PROXY: "http://127.0.0.1:7890" }).join(" ")).toBe(
    '/c set "HTTP_PROXY=http://127.0.0.1:7890" && python main.py',
  );
});

test("proxy setting saves the address and rejects an unsafe one", async () => {
  const app = await open("../App.tsx", { platform: "windows", width: 1280 });
  await app.press("id:nav-settings");
  await app.type("label:Proxy address", "127.0.0.1:7890");
  await app.press("label:Enable proxy");
  await app.waitUntil(() => {
    const raw = app.storage()["proxy.v1"];
    if (!raw) return false;
    const state = JSON.parse(raw) as { enabled?: boolean; url?: string };
    return state.enabled === true && state.url === "127.0.0.1:7890";
  });
  await app.clear("label:Proxy address");
  await app.type("label:Proxy address", "http://127.0.0.1:7890 & calc");
  await app.waitFor("Use http://host:port");
});

test("proxy variables reach node installs", async () => {
  await fs.mkdir(`${PROXY_DIR}\\python_embeded`, { recursive: true });
  await fs.writeFile(`${PROXY_DIR}\\python_embeded\\python.exe`, "");
  const calls: string[][] = [];
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: {
      "settings.v1": JSON.stringify({ comfyDir: PROXY_DIR, port: 8188 }),
      "proxy.v1": JSON.stringify({ url: "http://127.0.0.1:7890", enabled: true }),
    },
    modules: {
      process: {
        run: async (command: string, args: string[]) => {
          calls.push([command, ...args]);
          return { code: 1, stdout: "", stderr: "install failed" };
        },
      },
    },
  });
  try {
    await app.press("id:nav-plugins");
    await app.type("label:GitHub repository", "owner/repo");
    await app.press("Install");
    await app.waitUntil(() => calls.length > 0, { timeout: 10000 });
    expect(calls[0].join(" ")).toContain('set "HTTP_PROXY=http://127.0.0.1:7890"');
    expect(calls[0].join(" ")).toContain('set "NO_PROXY=127.0.0.1,localhost,::1"');
  } finally {
    await cleanTree(PROXY_DIR);
  }
});

test("launch env carries the proxy and keeps localhost off it", () => {
  proxyUrl.set("http://127.0.0.1:7890");
  proxyEnabled.set(true);
  const command = cmdWithEnv(["python", "ComfyUI\\main.py"], launchEnv()).join(" ");
  expect(command).toContain('set "HF_ENDPOINT=https://hf-mirror.com"');
  expect(command).toContain('set "PYTHONIOENCODING=utf-8"');
  expect(command).toContain('set "HTTP_PROXY=http://127.0.0.1:7890"');
  expect(command).toContain('set "NO_PROXY=127.0.0.1,localhost,::1"');
  expect(command).toContain("ComfyUI\\main.py");
  proxyEnabled.set(false);
  expect(cmdWithEnv(["python"], launchEnv()).join(" ")).toBe(
    '/c set "HF_ENDPOINT=https://hf-mirror.com" && set "PYTHONIOENCODING=utf-8" && set "PYTHONUTF8=1" && python',
  );
  proxyUrl.set("");
});

test("models scan lists groups", async () => {
  await fs.mkdir(MODELS_CHECKPOINTS, { recursive: true });
  await fs.writeFile(`${MODELS_CHECKPOINTS}\\demo.safetensors`, "");
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: comfyStorage(MODELS_DIR),
  });
  try {
    await app.waitFor("Start");
    await app.press("id:nav-models");
    await app.press("Rescan");
    await app.wait(1500);
    const texts = app.texts().join(" ");
    expect(texts).toContain("1 file");
    expect(texts).not.toContain("The models folder doesn't exist");
    expect(app.shows("label:Open checkpoints folder")).toBe(true);
  } finally {
    await cleanTree(MODELS_DIR);
  }
});

test("model search lists HF results and opens or downloads a weight", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    network: {
      "https://hf-mirror.com/api/models?search=*": {
        body: [{ id: "numz/SeedVR2_comfyUI", downloads: 12345, likes: 67 }],
      },
      "https://hf-mirror.com/api/models/*/tree/main*": {
        body: [
          { path: "README.md", size: 100, type: "file" },
          { path: "seedvr2_ema_7b_fp8_e4m3fn.safetensors", size: 7_670_000_000, type: "file" },
          { path: "ema_vae_fp16.safetensors", size: 501_324_814, type: "file" },
        ],
      },
    },
  });
  await app.press("id:nav-models");
  await app.type("label:Model name", "seedvr2");
  await app.press("Search");
  await app.waitFor("numz/SeedVR2_comfyUI");
  expect(app.texts().join(" ")).toContain("12.3k downloads");
  await app.press("Open");
  await app.press("label:Models >> Download");
  await app.waitUntil(() => app.openedUrls().length >= 2, { timeout: 10000 });
  expect(app.openedUrls()).toContain("https://huggingface.co/numz/SeedVR2_comfyUI");
  expect(app.openedUrls()).toContain(
    "https://hf-mirror.com/numz/SeedVR2_comfyUI/resolve/main/seedvr2_ema_7b_fp8_e4m3fn.safetensors",
  );
});

test("model search switches to ModelScope and submits with Return", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    network: {
      "https://www.modelscope.cn/openapi/v1/models?search=*": {
        body: {
          success: true,
          data: {
            models: [
              { id: "Comfy-Org/SeedVR2", downloads: 999, likes: 12, file_size: 6_784_268_336 },
            ],
          },
        },
      },
      "https://www.modelscope.cn/api/v1/models/*/repo/files*": {
        body: {
          Code: 200,
          Data: {
            Files: [
              { Path: "diffusion_models/seedvr2_3b_fp16.safetensors", Size: 6_784_268_336 },
              { Path: "README.md", Size: 100 },
            ],
          },
        },
      },
    },
  });
  await app.press("id:nav-models");
  await app.press("ModelScope");
  await app.type("label:Model name", "seedvr2");
  await app.submit("label:Model name");
  await app.waitFor("Comfy-Org/SeedVR2");
  expect(app.texts().join(" ")).toContain("6.3 GB");
  await app.press("Open");
  await app.press("label:Models >> Download");
  await app.waitUntil(() => app.openedUrls().length >= 2, { timeout: 10000 });
  expect(app.openedUrls()).toContain("https://www.modelscope.cn/models/Comfy-Org/SeedVR2");
  expect(app.openedUrls()).toContain(
    "https://www.modelscope.cn/models/Comfy-Org/SeedVR2/resolve/master/diffusion_models/seedvr2_3b_fp16.safetensors",
  );
});

test("model search reports a repository without a weight file and clears", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    network: {
      "https://hf-mirror.com/api/models?search=*": {
        body: [{ id: "org/readme-only", downloads: 0, likes: 0 }],
      },
      "https://hf-mirror.com/api/models/*/tree/main*": {
        body: [{ path: "README.md", size: 100, type: "file" }],
      },
    },
  });
  await app.press("id:nav-models");
  await app.type("label:Model name", "readme-only");
  await app.press("Search");
  await app.waitFor("org/readme-only");
  await app.press("label:Models >> Download");
  await app.waitFor("No weight file in this repository. Open its page instead.");
  await app.press("Clear");
  await app.waitFor("Rescan");
});

test("header navigation opens panels over the canvas", async () => {
  const app = await open("../App.tsx", { platform: "windows", width: 1280 });
  await app.waitFor("Start");
  // Canvas stays put; panels open over it.
  expect(app.texts()).toContain("Choose the ComfyUI folder to get started");
  await app.press("id:nav-models");
  await app.waitUntil(() => app.texts().includes("Rescan"), { timeout: 5000 });
  expect(app.shows("id:nav-models")).toBe(true);
  await app.press("id:dialog-models-close");
  await app.waitUntil(() => !app.texts().includes("Rescan"), { timeout: 5000 });
  await app.press("id:nav-settings");
  await app.waitUntil(() => app.texts().includes("not checked"), { timeout: 5000 });
  await app.back();
  await app.waitUntil(() => !app.texts().includes("not checked"), { timeout: 5000 });
  // Canvas chrome is still there underneath.
  expect(app.texts()).toContain("Choose the ComfyUI folder to get started");
});

test("workflow page lists, views, imports and deletes workflows", async () => {
  // An isolated comfyDir keeps the test off the machine's real workflows.
  await fs.mkdir(WF_ROOT, { recursive: true });
  await fs.writeFile(`${WF_ROOT}\\demo.json`, '{"nodes":[{"type":"KSampler"},{"type":"SaveImage"}]}');
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: WF_DIR, port: 8188 }) },
  });
  try {
    await app.press("id:nav-workflows");
    await app.waitFor("demo.json", { timeout: 10000 });
    expect(app.texts()).toContain("1 workflow");
    expect(app.texts()).toContain("Created");
    expect(app.shows("id:workflow-use-demo.json")).toBe(true);
    await app.hover("id:workflow-use-demo.json");
    await app.waitFor("Use", { timeout: 5000 });

    // View opens the panel with the workflow's size and node count.
    await app.press("id:workflow-view-demo.json");
    expect(app.texts().join(" ")).toContain("2 nodes");
    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.texts().join(" ").includes("2 nodes"), { timeout: 5000 });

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
    await app.press("id:workflow-delete-imported.json");
    await app.press("id:cancel-delete");
    expect(listed()).toBe(before);
    await app.press("id:workflow-delete-imported.json");
    await app.press("id:confirm-delete");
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

test("workflow page imports dropped JSON files", async () => {
  await fs.mkdir(WF_DROP_ROOT, { recursive: true });
  await fs.writeFile(`${WF_DROP_DIR}\\dropped.json`, '{"nodes":[{"type":"KSampler"}]}');
  await fs.writeFile(`${WF_DROP_DIR}\\bad.txt`, "not json");
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: comfyStorage(WF_DROP_DIR),
  });
  try {
    await app.press("id:nav-workflows");
    await app.waitFor("No workflows", { timeout: 10000 });
    await app.dropFiles("text:No workflows", [
      `file:///${WF_DROP_DIR.replace(/\\/g, "/")}/dropped.json`,
    ]);
    await app.waitFor("dropped.json", { timeout: 10000 });
    expect(app.texts()).toContain("1 workflow");
    expect(await fs.readFile(`${WF_DROP_ROOT}\\dropped.json`, "utf8")).toBe(
      '{"nodes":[{"type":"KSampler"}]}',
    );

    await app.dropFiles("text:dropped.json", [
      `file:///${WF_DROP_DIR.replace(/\\/g, "/")}/bad.txt`,
    ]);
    await app.waitFor("1 file is not valid JSON", { timeout: 10000 });
    expect(app.texts()).toContain("1 workflow");
  } finally {
    await cleanTree(WF_DROP_DIR);
  }
});

test("models panel routes dropped model files into category folders", async () => {
  const DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_models_drop_test__";
  const MODELS = `${DIR}\\ComfyUI\\models`;
  const SRC = `${DIR}\\drops`;
  await fs.mkdir(MODELS, { recursive: true });
  await fs.mkdir(SRC, { recursive: true });
  const files = [
    "my-style-lora.safetensors",
    "ae.safetensors",
    "wan2.2_t2v_14B.safetensors",
    "sd_xl_base_1.0.ckpt",
  ];
  for (const f of files) await fs.writeFile(`${SRC}\\${f}`, "weights");
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: comfyStorage(DIR),
  });
  try {
    await app.press("id:nav-models");
    await app.waitFor("Rescan", { timeout: 10000 });
    await app.dropFiles(
      "text:Rescan",
      files.map((f) => `file:///${SRC.replace(/\\/g, "/")}/${f}`),
    );
    await app.waitFor("my-style-lora.safetensors", { timeout: 20000 });
    expect(await fs.exists(`${MODELS}\\loras\\my-style-lora.safetensors`)).toBe(true);
    expect(await fs.exists(`${MODELS}\\vae\\ae.safetensors`)).toBe(true);
    expect(await fs.exists(`${MODELS}\\diffusion_models\\wan2.2_t2v_14B.safetensors`)).toBe(true);
    expect(await fs.exists(`${MODELS}\\checkpoints\\sd_xl_base_1.0.ckpt`)).toBe(true);
  } finally {
    await cleanTree(DIR);
  }
});

test("routeModelDir picks the ComfyUI folder for a model file", () => {
  expect(routeModelDir("my-lora.safetensors")).toBe("loras");
  expect(routeModelDir("clip_vision_h.safetensors")).toBe("clip_vision");
  expect(routeModelDir("ae.safetensors")).toBe("vae");
  expect(routeModelDir("wan2.2_i2v_14B.safetensors")).toBe("diffusion_models");
  expect(routeModelDir("sd_xl_base_1.0.ckpt")).toBe("checkpoints");
  expect(routeModelDir("t5xxl_fp8_e4m3fn.safetensors")).toBe("text_encoders");
});

test("checkNodeUpdate flags folders that are not git checkouts", async () => {
  const DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_node_update_test__";
  const ROOT = `${DIR}\\ComfyUI\\custom_nodes`;
  await fs.mkdir(`${ROOT}\\plain-node`, { recursive: true });
  try {
    applySettings(DIR, 8188);
    const notGit = await checkNodeUpdate("plain-node");
    expect(notGit.state).toBe("not-git");
    const invalid = await checkNodeUpdate("bad/name");
    expect(invalid.state).toBe("error");
  } finally {
    applySettings("", 8188);
    await cleanTree(DIR);
  }
});

test("useWorkflow rejects a file that is not a workflow", async () => {
  const DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_use_wf_test__";
  await fs.mkdir(DIR, { recursive: true });
  const path = `${DIR}\\bad.json`;
  await fs.writeFile(path, "not json");
  try {
    const result = await useWorkflow({ name: "bad.json", relativePath: "bad.json", size: 8, birthtimeMs: 0, mtimeMs: 0, path });
    expect(result.ok).toBe(false);
    expect(result.error ?? "").toContain("valid workflow");
  } finally {
    await cleanTree(DIR);
  }
});

test("workflow page rejects dropped files on a Chinese path", async () => {
  await fs.mkdir(DROP_CN_ROOT, { recursive: true });
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: comfyStorage(DROP_CN_DIR),
  });
  try {
    await app.press("id:nav-workflows");
    await app.waitFor("No workflows", { timeout: 10000 });
    await app.dropFiles("text:No workflows", ["file:///D:/BaiduNetdiskDownload/第6节 wan2.2文生视频/Wan2.2文生视频.json"]);
    await app.waitFor("Choose workflow files without non-ASCII characters in their paths", { timeout: 10000 });
    expect(app.texts()).toContain("Choose workflow files without non-ASCII characters in their paths");
  } finally {
    await cleanTree(DROP_CN_DIR);
  }
});

test("plugin page installs and deletes plugins while ComfyUI is off", async () => {
  await fs.mkdir(`${PLUGIN_DIR}\\python_embeded`, { recursive: true });
  await fs.writeFile(`${PLUGIN_DIR}\\python_embeded\\python.exe`, "");
  await fs.mkdir(`${PLUGIN_ROOT}\\demo-plugin`, { recursive: true });
  await fs.writeFile(`${PLUGIN_ROOT}\\demo-plugin\\__init__.py`, "");
  const installCalls: string[][] = [];
  const copyCalls: string[] = [];
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: PLUGIN_DIR, port: 8188 }) },
    modules: {
      process: {
        run: async (command: string, args: string[]) => {
          if (typeof args[1] === "string" && args[1].startsWith("copy /b")) {
            copyCalls.push(args[1]);
            return { code: 0, stdout: "", stderr: "" };
          }
          installCalls.push([command, ...args]);
          const mode = args[3] ?? "";
          const root = args[args.length - 1] ?? "";
          const rawName = mode === "url"
            ? (args[4] ?? "").split("/").pop() ?? ""
            : args[5] ?? "";
          const name = rawName.replace(/@.*$/, "").replace(/\.git$/i, "").replace(/\.zip$/i, "") || "plugin";
          const source = mode === "url" ? "github" : "zip";
          const target = `${root}\\${name}`;
          await fs.mkdir(target, { recursive: true });
          await fs.writeFile(`${target}\\__init__.py`, "");
          await fs.writeFile(`${target}\\.aircomfy-plugin.json`, JSON.stringify({ source }));
          return { code: 0, stdout: JSON.stringify({ name, source }), stderr: "" };
        },
      },
    },
  });
  try {
    await app.press("id:nav-plugins");
    await app.waitFor("demo-plugin", { timeout: 10000 });
    expect(app.texts().join(" ")).toContain("1 plugin");
    expect(app.shows("text:Update all")).toBe(true);
    expect(app.shows("text:Check")).toBe(true);

    // Return installs a GitHub repository without starting the server.
    await app.type("label:GitHub repository", "https://github.com/owner/new-plugin/tree/main");
    await app.submit("label:GitHub repository");
    await app.waitFor("new-plugin", { timeout: 10000 });
    expect(app.texts().join(" ")).toContain("2 plugins");

    // A picked ZIP follows the same offline install path.
    app.onPick(() => [
      {
        name: "zip-plugin.zip",
        type: "application/zip",
        data: new TextEncoder().encode("zip"),
      },
    ]);
    await app.press("Import ZIP");
    await app.waitFor("zip-plugin", { timeout: 10000 });
    expect(app.texts().join(" ")).toContain("3 plugins");
    expect(
      app.picks().some(
        (pick) => pick.kind === "files" && pick.filters.some((filter) => filter.extensions.includes("zip")),
      ),
    ).toBe(true);
    expect(installCalls.length).toBe(2);
    expect(installCalls.every((call) => call[0] === "cmd.exe")).toBe(true);

    // A ZIP larger than nsh's 8 MiB single-write cap is written in parts and
    // joined with cmd's binary copy before the same install path runs.
    app.onPick(() => [
      {
        name: "big-plugin.zip",
        type: "application/zip",
        data: new Uint8Array(9 * 1024 * 1024),
      },
    ]);
    await app.press("Import ZIP");
    await app.waitFor("big-plugin", { timeout: 20000 });
    expect(copyCalls.length).toBe(1);
    expect(app.texts().join(" ")).toContain("4 plugins");

    // Cancelling keeps the node; confirming removes it.
    await app.press("id:delete-demo-plugin");
    await app.press("id:cancel-delete");
    expect(app.texts()).toContain("demo-plugin");
    await app.press("id:delete-demo-plugin");
    await app.press("id:confirm-delete");
    await app.waitUntil(() => !app.texts().includes("demo-plugin"), { timeout: 10000 });
    expect(app.texts().join(" ")).toContain("3 plugins");
  } finally {
    await cleanTree(PLUGIN_DIR);
  }
});

test("plugin page rejects a non-GitHub source", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    storage: { "settings.v1": JSON.stringify({ comfyDir: `${PLUGIN_DIR}-empty`, port: 8188 }) },
    modules: {
      process: {
        run: () => {
          throw new Error("process.run should not be called");
        },
      },
    },
  });
  await app.press("id:nav-plugins");
  await app.type("label:GitHub repository", "https://example.com/owner/repo");
  await app.press("Install");
  await app.waitFor("Enter owner/repo or a GitHub URL.");
});

// CI 没有本机 ComfyUI 可启动，真实启动测试只在本地跑
const liveBoot = process.env.CI === "true" ? test.skip : test;

liveBoot("start boots ComfyUI to ready", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    network: "live",
    storage: comfyStorage("D:\\Programs\\ComfyUI_windows_portable"),
  });
  await app.waitFor("Start");
  await app.press("Start");
  // Real boot on desktop hosts; measured ~13 s cold to the first 2xx.
  await app.waitFor("ready", { timeout: 120000 });
  // The log lives in a side drawer now; open it, and the Terminal shows the
  // server's startup output (its cells are not in texts(), so check the node).
  await app.press("Terminal");
  await app.waitUntil(() => app.accessibility("label:ComfyUI output") !== null, { timeout: 10000 });
  // Stop now lives in the tray menu, not the status bar, so the harness can no
  // longer press it; the host tears the server down when the app closes.
}, 180000);
