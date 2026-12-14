import { expect, open, test } from "nsh/test";
import fs from "fs/promises";
import { pickVariant } from "../src/comfy/install";

const DIR = "D:\\Programs\\ComfyUI_windows_portable\\__aircomfy_install_test__";

async function cleanTree(dir: string) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const path = `${dir}\\${entry.name}`;
    if (entry.isDirectory()) await cleanTree(path);
    else await fs.unlink(path).catch(() => {});
  }
  await fs.rmdir(dir).catch(() => {});
}

test("pickVariant matches each GPU family to its portable package", () => {
  expect(pickVariant("NVIDIA GeForce RTX 5070", "AMD64")).toBe("nvidia");
  expect(pickVariant("NVIDIA GeForce GTX 1660 SUPER", "AMD64")).toBe("nvidia");
  expect(pickVariant("NVIDIA GeForce GTX 1080 Ti", "AMD64")).toBe("nvidia-cu126");
  expect(pickVariant("NVIDIA RTX 4090", "ARM64")).toBe("nvidia-arm64");
  expect(pickVariant("AMD Radeon RX 7900 XTX", "AMD64")).toBe("amd");
  expect(pickVariant("Intel(R) Arc(TM) A770 Graphics", "AMD64")).toBe("intel");
});

test("the download dialog detects the GPU, installs ComfyUI and the manager", async () => {
  const commands: string[][] = [];
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    modules: {
      process: {
        run: async (command: string, args: string[]) => {
          commands.push([command, ...args]);
          if (command === "powershell.exe") {
            return {
              code: 0,
              stdout: `NVIDIA GeForce RTX 5070\nAMD Radeon(TM) Graphics\nAMD64\n${DIR}`,
              stderr: "",
            };
          }
          const script = args.join(" ");
          if (script.includes("curl")) {
            const out = args[args.indexOf("-o") + 1];
            await fs.writeFile(out, "archive");
            return { code: 0, stdout: "", stderr: "" };
          }
          if (script.includes(" tar ")) {
            const target = args[args.indexOf("-C") + 1];
            await fs.mkdir(`${target}\\ComfyUI_windows_portable\\python_embeded`, { recursive: true });
            await fs.mkdir(`${target}\\ComfyUI_windows_portable\\ComfyUI`, { recursive: true });
            await fs.writeFile(`${target}\\ComfyUI_windows_portable\\python_embeded\\python.exe`, "");
            await fs.writeFile(`${target}\\ComfyUI_windows_portable\\ComfyUI\\main.py`, "");
            return { code: 0, stdout: "", stderr: "" };
          }
          // The node installer's python run.
          return { code: 0, stdout: '{"name":"ComfyUI-Manager","source":"github"}', stderr: "" };
        },
      },
    },
  });
  try {
    await app.waitFor("Start");
    await app.press("id:download-comfyui");
    await app.waitFor("id:install-comfyui", { timeout: 10000 });
    expect(app.texts()).toContain("NVIDIA GeForce RTX 5070");
    expect(app.texts()).toContain("Download and install");

    await app.press("id:install-comfyui");
    await app.waitFor("Installed", { timeout: 20000 });
    expect(app.texts().join(" ")).toContain("ComfyUI_windows_portable");
    expect(await fs.exists(`${DIR}\\ComfyUI\\ComfyUI_windows_portable\\ComfyUI\\main.py`)).toBe(true);

    await app.press("id:install-manager");
    await app.waitFor("ComfyUI Manager installed", { timeout: 20000 });

    // The Nvidia CUDA 13 package is the one downloaded.
    expect(commands.some((call) => call.some((arg) => arg.includes("ComfyUI_windows_portable_nvidia.7z")))).toBe(true);

    await app.press("id:install-done");
    await app.waitUntil(() => app.texts().includes("Start"), { timeout: 5000 });
    expect(app.shows("id:download-comfyui")).toBe(false);
  } finally {
    await cleanTree(DIR);
  }
});
