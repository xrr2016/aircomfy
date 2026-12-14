import { expect, open, test } from "nsh/test";

test("log window resizes from its top handle and keeps the height", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    height: 800,
    storage: { "ui.language.v1": "en" },
  });
  await app.waitFor("Start");
  await app.press("id:toggle-log");
  await app.waitFor("label:ComfyUI output");

  expect(app.shows("label:Resize log window")).toBe(true);
  const before = app.layout("id:log-panel");
  expect(before?.height).toBe(320);

  await app.hover("label:Resize log window");
  await app.drag("label:Resize log window", { y: -120 });
  await app.waitUntil(
    () => (app.layout("id:log-panel")?.height ?? 0) > before!.height + 100,
    { timeout: 5000 },
  );
  const after = app.layout("id:log-panel")!;
  expect(after.height).toBeLessThanOrEqual(800);
  expect(app.storage()["log.height.v1"]).toBe(String(Math.round(after.height)));

  await app.keyboard.press("ctrl+up");
  await app.waitUntil(
    () => Math.abs((app.layout("id:log-panel")?.height ?? 0) - (after.height + 32)) < 1,
    { timeout: 5000 },
  );
  await app.keyboard.press("ctrl+down");
  await app.waitUntil(
    () => Math.abs((app.layout("id:log-panel")?.height ?? 0) - after.height) < 1,
    { timeout: 5000 },
  );

  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:log-panel"), { timeout: 5000 });
  await app.press("id:toggle-log");
  await app.waitFor("id:log-panel");
  expect(app.layout("id:log-panel")?.height).toBe(after.height);
});

test("log window restores its saved height", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    height: 800,
    storage: { "ui.language.v1": "en", "log.height.v1": "500" },
  });
  await app.waitFor("Start");
  await app.press("id:toggle-log");
  await app.waitFor("id:log-panel");
  await app.waitUntil(() => app.layout("id:log-panel")?.height === 500, { timeout: 5000 });
});

test("log window clamps an oversized saved height", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    height: 800,
    storage: { "ui.language.v1": "en", "log.height.v1": "5000" },
  });
  await app.waitFor("Start");
  await app.press("id:toggle-log");
  await app.waitFor("id:log-panel");
  await app.waitUntil(
    () => {
      const panel = app.layout("id:log-panel");
      return panel !== null && panel.height >= 700 && panel.height <= 704 && panel.y >= 96;
    },
    { timeout: 5000 },
  );
});

test("pressing the area above the log dismisses it", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1280,
    height: 800,
    storage: { "ui.language.v1": "en" },
  });
  await app.waitFor("Start");
  await app.press("id:toggle-log");
  await app.waitFor("id:log-panel");
  await app.press("id:log-dismiss-area");
  await app.waitUntil(() => !app.shows("id:log-panel"), { timeout: 5000 });
});
