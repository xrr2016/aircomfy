// Render scripts/icon.svg into the app's launcher icon PNG with sharp.
//
// Usage: node scripts/render-icon.mjs
//
// Writes icon.png (1024x1024, the master nsh.json names) at the project root.
// The SVG is the source of truth: a brand-blue squircle carrying the white wind
// glyph (the same Kubai "wind" mark the sidebar draws), so the launcher icon and
// the in-app brand stay one identity. Deterministic: no network, no AI.

import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const SRC = resolve(HERE, "icon.svg");
const OUT = resolve(ROOT, "icon.png");

const sharp = require("sharp");

async function main() {
  await sharp(SRC, { density: 300 })
    .resize(1024, 1024, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toFile(OUT);
  console.log(`wrote ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });