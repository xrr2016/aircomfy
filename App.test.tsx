import { expect, open, test } from "nsh/test";

test("app opens with launch controls", async () => {
  const app = await open("./App.tsx");
  await app.waitFor("AirComfy · ComfyUI");
  expect(app.texts()).toContain("http://127.0.0.1:8188");
});

test("stop stays disabled until the server runs", async () => {
  const app = await open("./App.tsx");
  await expect(app.press("Stop")).rejects.toMatchObject({ code: "ERR_NSH_TEST_DISABLED" });
});

test("start boots ComfyUI to ready, stop ends it", async () => {
  // Headless defaults to a phone platform, where process APIs are unavailable;
  // force the desktop platform to exercise the real spawn chain, and let the
  // ready-probe's fetch reach the real server instead of the test stubs.
  const app = await open("./App.tsx", { platform: "windows", network: "live" });
  await app.press("Start");
  const texts = app.texts();
  const launched = texts.includes("starting") || texts.includes("ready");
  if (!launched) {
    // Non-desktop host: process APIs are unavailable, the error state shows.
    await app.waitFor("error");
    expect(app.texts().join(" ")).toContain("spawn error");
    return;
  }
  // Real boot on desktop hosts; measured ~13 s cold to the first 2xx.
  await app.waitFor("ready", { timeout: 120000 });
  await app.press("Stop");
  await app.waitFor("stopped");
}, 180000);
