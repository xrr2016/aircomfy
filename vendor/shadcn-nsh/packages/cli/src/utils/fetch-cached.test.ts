import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { fetchJson } from "./fetch-cached";

let server: ReturnType<typeof Bun.serve> | null = null;
let cacheDir: string | null = null;
let prevCacheDir: string | undefined;

afterEach(async () => {
  await server?.stop(true);
  server = null;
  if (prevCacheDir === undefined) delete process.env.SHADCN_NSH_CACHE_DIR;
  else process.env.SHADCN_NSH_CACHE_DIR = prevCacheDir;
  if (cacheDir) fs.rmSync(cacheDir, { recursive: true, force: true });
  cacheDir = null;
});

describe("fetchJson", () => {
  test("throws an error containing the request URL when response body is invalid JSON", async () => {
    prevCacheDir = process.env.SHADCN_NSH_CACHE_DIR;
    cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "shadcn-nsh-fetch-cache-"));
    process.env.SHADCN_NSH_CACHE_DIR = cacheDir;

    server = Bun.serve({
      port: 0,
      fetch: () =>
        new Response("<html>not json</html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
    });

    const url = `http://127.0.0.1:${server.port}/button.json`;
    let caught: unknown;
    try {
      await fetchJson(url, () => new Error("http error"));
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(String(caught)).toContain(`Invalid JSON from ${url}`);
  });
});
