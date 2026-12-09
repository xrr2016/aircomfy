#!/usr/bin/env node
// Bump the launcher version in nsh.json, commit it, tag the repo and push,
// release-it style: `node scripts/release.mjs patch`.
//
// CI builds on `v*` tags and publishes a GitHub release, so the script only
// has to move the version, commit, tag and push; the release is CI's job.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST = resolve(ROOT, "nsh.json");

const USAGE = `Usage: node scripts/release.mjs [patch|minor|major] [options]

Bump the launcher version in nsh.json, commit it, tag the repo and push.

Options:
  --version <x.y.z>   Set this exact version instead of bumping
  --build <n>         Set the build number (default: reset to 1)
  --keep-build        Leave the build number unchanged
  --tag-prefix <p>    Tag prefix (default "v")
  --commit-msg <m>    Commit message; "{tag}" expands to the tag
  --add <path>        Also stage this file/dir (repeatable)
  --no-push           Commit and tag locally, do not push
  --dry-run           Print the steps without doing anything
  --yes               Do not ask for confirmation
  --force             Proceed even if the working tree is not clean`;

function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

function sh(cmd, args) {
  return execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8" }).trim();
}

function git(...args) {
  return sh("git", args);
}

function parseArgs(argv) {
  const opts = {
    bump: "patch",
    build: undefined,
    keepBuild: false,
    tagPrefix: "v",
    commitMsg: "release: {tag}",
    add: [],
    push: true,
    dryRun: false,
    yes: false,
    force: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => (i + 1 < argv.length ? argv[++i] : fail(`missing value for ${a}`));
    if (a === "patch" || a === "minor" || a === "major") opts.bump = a;
    else if (a === "--version") opts.version = next();
    else if (a === "--build") opts.build = Number(next());
    else if (a === "--keep-build") opts.keepBuild = true;
    else if (a === "--tag-prefix") opts.tagPrefix = next();
    else if (a === "--commit-msg") opts.commitMsg = next();
    else if (a === "--add") opts.add.push(next());
    else if (a === "--no-push") opts.push = false;
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--yes" || a === "-y") opts.yes = true;
    else if (a === "--force") opts.force = true;
    else if (a === "--help" || a === "-h") {
      console.log(USAGE);
      process.exit(0);
    } else fail(`unknown argument: ${a}`);
  }
  return opts;
}

function readManifest() {
  const text = readFileSync(MANIFEST, "utf8");
  const version = text.match(/"version"\s*:\s*"([^"]+)"/)?.[1];
  const build = text.match(/"build"\s*:\s*(\d+)/)?.[1];
  if (!version || !build) fail(`could not read version/build from nsh.json`);
  return { text, version, build: Number(build) };
}

function bumpVersion(v, kind) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  if (!m) fail(`cannot ${kind}-bump non-semver version "${v}"; use --version`);
  let [, x, y, z] = m.map(Number);
  if (kind === "major") { x += 1; y = 0; z = 0; }
  else if (kind === "minor") { y += 1; z = 0; }
  else { z += 1; }
  return `${x}.${y}.${z}`;
}

function writeManifest(m, nextVersion, nextBuild) {
  let text = m.text;
  if (nextBuild !== m.build) {
    text = text.replace(/"build"\s*:\s*\d+/, `"build": ${nextBuild}`);
  }
  text = text.replace(/"version"\s*:\s*"[^"]+"/, `"version": "${nextVersion}"`);
  return text;
}

async function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await new Promise((res) => rl.question(question, res));
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

const opts = parseArgs(process.argv.slice(2));
const m = readManifest();
const nextVersion = opts.version ?? bumpVersion(m.version, opts.bump);
const nextBuild = opts.build ?? (opts.keepBuild ? m.build : 1);
const tag = `${opts.tagPrefix}${nextVersion}`;
const commitMsg = opts.commitMsg.replaceAll("{tag}", tag);

const steps = [];
const dirty = git("status", "--porcelain");
if (dirty && !opts.force) {
  fail(`working tree is not clean:\n${dirty}\ncommit or stash first, or pass --force`);
}

steps.push(`edit  ${MANIFEST}  ${m.version} (build ${m.build}) -> ${nextVersion} (build ${nextBuild})`);
steps.push(`git add ${["nsh.json", ...opts.add].join(" ")}`);
steps.push(`git commit -m "${commitMsg}"`);
steps.push(`git tag ${tag}`);
if (opts.push) {
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  steps.push(`git push origin ${branch}`);
  steps.push(`git push origin ${tag}`);
}

console.log(`bump  ${m.version} -> ${nextVersion}  (build ${m.build} -> ${nextBuild}, tag ${tag})`);
for (const s of steps) console.log(`  ${s}`);

if (opts.dryRun) process.exit(0);
if (git("tag", "--list", tag)) fail(`tag ${tag} already exists`);

if (!opts.yes && !(await confirm("Proceed? [y/N] "))) {
  console.log("aborted");
  process.exit(0);
}

writeFileSync(MANIFEST, writeManifest(m, nextVersion, nextBuild));
git("add", "nsh.json", ...opts.add);
git("commit", "-m", commitMsg);
git("tag", tag);
if (opts.push) {
  git("push", "origin", git("rev-parse", "--abbrev-ref", "HEAD"));
  git("push", "origin", tag);
}
console.log(`released ${tag}`);
