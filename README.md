<div align="center">
  <a href="https://github.com/xrr2016/aircomfy" target="_blank">
    <img src="icon.png" alt="AirComfy" width="200">
  </a>

  <h1>
    <a href="https://github.com/xrr2016/aircomfy" target="_blank" style="text-decoration: none; color: inherit;">AirComfy</a>
  </h1>
</div>

<!-- Project Description -->
<p align="center">
  🚀 A comfy desktop launcher for ComfyUI — start, manage and update your workflow without touching a terminal.
</p>
<p align="center">
  <a href="https://github.com/xrr2016/aircomfy/blob/main/README.md"><strong>English</strong></a> • <a href="https://github.com/xrr2016/aircomfy/blob/main/docs/README.zh-CN.md">简体中文</a>
</p>
<p align="center">
  <a href="https://github.com/xrr2016/aircomfy/releases/latest"><img src="https://img.shields.io/github/v/release/xrr2016/aircomfy?style=flat&logo=github&label=release" alt="Release"></a>
  <a href="https://github.com/xrr2016/aircomfy/releases"><img src="https://img.shields.io/github/downloads/xrr2016/aircomfy/total?style=flat&logo=github&label=downloads" alt="Downloads"></a>
  <a href="https://nsh.dev"><img src="https://img.shields.io/badge/Built%20with-NSH-54AEFF?style=flat" alt="NSH"></a>
  <a href="https://github.com/comfyanonymous/ComfyUI"><img src="https://img.shields.io/badge/ComfyUI-FF6B35?style=flat" alt="ComfyUI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache%202.0-blue?style=flat" alt="License: Apache-2.0"></a>
</p>

<!-- Screenshot -->
<div align="center">
  <img src="docs/screenshot.jpg" alt="AirComfy" width="820">
</div>

<!-- Themes -->
<div align="center">
  <img src="docs/themes.png" alt="AirComfy built-in themes" width="820">
  <p><sub>Built-in themes — AirComfy · NSH Gallery · shadcn · Solid Glass · Apple · Material 3 · Fluent 2</sub></p>
</div>

> [!TIP]
> AirComfy embeds the real ComfyUI web interface in a native window, so you get the full workspace — not a thin wrapper.

## ✨ Features

- **One-click server control** — start, stop and restart the ComfyUI server from the window or the system tray, with live status and a built-in log panel.
- **Embedded workspace** — the ComfyUI UI runs in an in-app web view, with external links opening in your default browser.
- **Model browser & download** — search and pull weights from Hugging Face, `hf-mirror.com`, ModelScope and Gitcode, straight into your ComfyUI folders.
- **Plugin manager** — install custom nodes from a GitHub repo (with branch), a `.zip`, or a local folder; enable and disable them on demand.
- **Workflow library** — scan, import, preview and delete your saved workflows.
- **Prompt library** — create, edit, delete and one-click copy reusable prompts.
- **Network-friendly** — optional HTTP proxy and a Hugging Face mirror toggle (`HF_ENDPOINT`) for when the original host is unreachable.
- **Auto update** — checks GitHub Releases for new versions and installs them in place.

## 📥 Download

Grab the latest build from [GitHub Releases](https://github.com/xrr2016/aircomfy/releases/latest):

- `AirComfy-<version>-setup.exe` — the installer.
- `AirComfy-<version>-windows-x86_64.zip` — the portable package.

The app updates itself from these releases, so you only need to install once.

## 🚀 Quick start

1. Install and launch AirComfy.
2. In **Settings**, choose your portable ComfyUI folder — the one that contains `python_embeded\python.exe` and `ComfyUI\main.py`.
3. Pick a port (ComfyUI listens on `127.0.0.1`).
4. Press **Start**. The ComfyUI workspace opens inside the window.

That's it — no terminal, no manual `pip install`, no environment juggling.

## 🛠️ Build from source

AirComfy is a [NSH](https://nsh.dev) app, so it builds with the `nsh` toolchain instead of a language-specific compiler.

### 📋 Prerequisites

- **Windows** — the target platform. Install the NSH toolchain:

  ```powershell
  irm https://nsh.dev/install.ps1 | iex
  nsh --version
  ```

- **Inno Setup 6** _(optional)_ — only needed if you want the `-setup.exe` installer; the portable `.zip` builds without it.

### 🔧 Configure and build

From the project root (the directory containing `nsh.json`):

```bash
nsh package --target windows
```

Artifacts are written to `.nsh/out/`:

- `AirComfy-<version>-windows-x86_64.zip` — portable package.
- `AirComfy-<version>-setup.exe` — installer (when Inno Setup is present).

### 🧪 Tests

The test suite runs with the NSH test runner:

```bash
nsh test
```

## 📦 Release

Releases are cut from version tags. Pushing a `v*` tag triggers the **Build** workflow, which installs NSH, packages the Windows app, stamps the version into the artifact names, regenerates the update manifest, and publishes everything to GitHub Releases.

```bash
git tag v1.11.1
git push origin v1.11.1
```

## ⚙️ Settings

| Setting             | Description                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| ComfyUI directory   | Path to the portable ComfyUI folder. Validated for `python_embeded\python.exe` and `ComfyUI\main.py`. Reset clears the saved path. |
| Port                | The port ComfyUI listens on (bound to `127.0.0.1`).                                                   |
| Language            | Switches the launcher between Chinese and English. Saved for the next launch.                         |
| Network proxy       | Optional `http://host:port` proxy, applied on the next start and on node installs.                    |
| Hugging Face mirror | Sets `HF_ENDPOINT` to `hf-mirror.com` on start, for when Hugging Face is unreachable.                 |
| App update          | Check GitHub Releases for a new version and install it.                                               |

## ❓ FAQ

### Where does AirComfy store my data?

Settings and state are kept locally. AirComfy does not bundle analytics or ad tooling, and the embedded web view only talks to your local ComfyUI server.

### Why does it need a portable ComfyUI install?

AirComfy drives the Python interpreter that ships with the portable ComfyUI build (`python_embeded\python.exe`). Point it at a portable folder and it reuses that environment as-is — it does not install or manage Python for you.

### Which model sources are supported?

Model search and download pull from Hugging Face, `hf-mirror.com`, ModelScope and Gitcode, covering `.safetensors`, `.gguf`, `.ckpt`, `.pth`, `.pt`, `.bin`, `.onnx` and `.sft` weight files.

## 📜 License

Released under the [Apache License 2.0](LICENSE). You are free to use, modify and distribute this project, provided you retain the copyright and license notices.

## 🧭 Technical notes

AirComfy is written in TypeScript with [NSH](https://nsh.dev), a desktop framework that renders TSX to native windows backed by the system web view. The app keeps ComfyUI's real web UI in an embedded web view while NSH handles the native shell — process control, file system access, tray, dialogs and the auto-updater. Core logic lives in [`src/comfy`](src/comfy):

- [`process.ts`](src/comfy/process.ts) — start / stop / restart the server, stream logs, track status.
- [`models.ts`](src/comfy/models.ts) & [`modelSearch.ts`](src/comfy/modelSearch.ts) — scan local models and search remote sources.
- [`nodes.ts`](src/comfy/nodes.ts) — install and manage custom nodes.
- [`workflows.ts`](src/comfy/workflows.ts) — manage the workflow library.
- [`settings.ts`](src/features/settings.ts) — persist directory, port, proxy and mirror choices.
- [`updater.ts`](src/features/updater.ts) — check for and install app updates.

---

<div align="center">

Copyright © 2026 - **AirComfy**\
By 冷石Boy\
Made with ❤️ & ⚡

</div>
