import { expect, open, test } from "nsh/test";

test("app opens with the four sections", async () => {
  const app = await open("./App.tsx");
  await app.waitFor("AirComfy");
  expect(app.texts()).toContain("Dashboard");
  expect(app.texts()).toContain("Models");
  expect(app.texts()).toContain("Settings");
  expect(app.texts()).toContain("Web");
});

test("settings show the directory check", async () => {
  const app = await open("./App.tsx", { platform: "windows" });
  await app.waitFor("Dashboard");
  await app.press("Settings");
  await app.waitFor("not checked");
  await app.press("Check");
  await app.waitFor("valid ComfyUI directory");
});

test("models scan lists groups", async () => {
  const app = await open("./App.tsx", { platform: "windows" });
  await app.waitFor("Dashboard");
  await app.press("Models");
  await app.press("Rescan");
  await app.wait(1500);
  const texts = app.texts().join(" ");
  expect(texts).toContain("files");
  expect(texts).not.toContain("models 目录不存在");
});

test("start boots ComfyUI to ready, stop ends it", async () => {
  const app = await open("./App.tsx", { platform: "windows", network: "live" });
  await app.waitFor("Dashboard");
  await app.press("Start");
  // Real boot on desktop hosts; measured ~13 s cold to the first 2xx.
  await app.waitFor("ready", { timeout: 120000 });
  // The streaming TextView renders the server's startup output.
  await app.waitUntil(() => app.texts().join(" ").includes("Starting server"), { timeout: 10000 });
  await app.press("Stop");
  await app.waitFor("stopped");
}, 180000);
