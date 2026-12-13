import fs from "node:fs/promises";
import path from "node:path";

import { DEFAULT_CONFIG, type NshUiConfig } from "../types";
import { isRecord } from "./registry-schema";

export const CONFIG_FILE = "nsh-ui.json";

export async function readConfig(cwd: string): Promise<NshUiConfig | null> {
  const file = path.join(cwd, CONFIG_FILE);
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const defaults = DEFAULT_CONFIG();
    return {
      ...defaults,
      ...parsed,
      aliases: {
        ...defaults.aliases,
        ...(isRecord(parsed.aliases) ? parsed.aliases : {}),
      },
    } as NshUiConfig;
  } catch {
    return null;
  }
}

export async function writeConfig(cwd: string, config: NshUiConfig) {
  const file = path.join(cwd, CONFIG_FILE);
  await fs.writeFile(file, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

export async function findNshJson(cwd: string) {
  const file = path.join(cwd, "nsh.json");
  try {
    await fs.access(file);
    return file;
  } catch {
    return null;
  }
}
