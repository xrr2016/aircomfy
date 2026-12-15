<div align="center">
  <a href="https://github.com/xrr2016/aircomfy" target="_blank">
    <img src="../icon.png" alt="AirComfy" width="200">
  </a>

  <h1>
    <a href="https://github.com/xrr2016/aircomfy" target="_blank" style="text-decoration: none; color: inherit;">AirComfy</a>
  </h1>

  <p>🚀 一个舒适的 ComfyUI 桌面启动器 —— 无需碰终端，即可启动、管理和更新你的工作流。</p>

  <p>
    <a href="https://github.com/xrr2016/aircomfy/blob/main/README.md"><strong>English</strong></a> • <a href="https://github.com/xrr2016/aircomfy/blob/main/docs/README.zh-CN.md">简体中文</a>
  </p>

  <p>
    <a href="https://github.com/xrr2016/aircomfy/releases/latest"><img src="https://img.shields.io/github/v/release/xrr2016/aircomfy?style=flat&logo=github&label=release" alt="Release"></a>
    <a href="https://github.com/xrr2016/aircomfy/releases"><img src="https://img.shields.io/github/downloads/xrr2016/aircomfy/total?style=flat&logo=github&label=downloads" alt="Downloads"></a>
    <a href="https://nsh.dev"><img src="https://img.shields.io/badge/Built%20with-NSH-54AEFF?style=flat" alt="NSH"></a>
    <a href="https://github.com/comfyanonymous/ComfyUI"><img src="https://img.shields.io/badge/ComfyUI-FF6B35?style=flat" alt="ComfyUI"></a>
    <a href="https://github.com/xrr2016/aircomfy/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-Apache%202.0-blue?style=flat" alt="License: Apache-2.0"></a>
  </p>

  <img src="screenshot.jpg" alt="AirComfy" width="820">
</div>

> [!TIP]
> AirComfy 把真正的 ComfyUI 网页界面嵌入原生窗口，你得到的是完整的工作区 —— 而不是一个简陋的套壳。

## ✨ 功能

- **一键控制服务** —— 在窗口或系统托盘中启动、停止、重启 ComfyUI 服务，状态实时可见，并内置日志面板。
- **内嵌工作区** —— ComfyUI 界面运行在应用内的 WebView 中，外部链接会用默认浏览器打开。
- **一键安装 ComfyUI** —— 还没有 ComfyUI？AirComfy 会自动检测你的显卡（NVIDIA / AMD / Intel）并安装匹配的便携版 ComfyUI。
- **模型浏览与下载** —— 从 Hugging Face、`hf-mirror.com`、ModelScope 和 Gitcode 搜索并拉取权重，直接进入你的 ComfyUI 目录。
- **插件管理** —— 从 GitHub 仓库（支持分支）、`.zip` 包或本地文件夹安装自定义节点；可按需启用/禁用。
- **工作流库** —— 扫描、导入、预览和删除已保存的工作流。
- **提示词管理** —— 新增、编辑、删除和一键复制提示词，方便在工作流中复用。
- **输出图库** —— 不离开应用即可浏览 `ComfyUI\output` 目录中的图片和视频。
- **网络友好** —— 可选 HTTP 代理与 Hugging Face 镜像开关（`HF_ENDPOINT`），原站不可达时也能用。
- **自动更新** —— 检查 GitHub Releases 的新版本并就地安装。

## 📥 下载

从 [GitHub Releases](https://github.com/xrr2016/aircomfy/releases/latest) 获取最新版本：

- `AirComfy-<version>-setup.exe` —— 安装版。
- `AirComfy-<version>-windows-x86_64.zip` —— 便携版。

应用会从 Releases 自动更新，安装一次即可。

## 🚀 快速开始

1. 安装并启动 AirComfy。
2. 在 **Settings（设置）** 中选择你的 ComfyUI 便携版文件夹 —— 即包含 `python_embeded\python.exe` 和 `ComfyUI\main.py` 的目录。还没有？直接用内置安装器自动装一个。
3. 选择端口（ComfyUI 监听 `127.0.0.1`）。
4. 点击 **Start（启动）**，ComfyUI 工作区会在窗口内打开。

就这么简单 —— 不用终端，不用手动 `pip install`，也不用折腾环境。

## ⚙️ 设置

| 设置              | 说明                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| ComfyUI 目录      | 便携版 ComfyUI 文件夹路径，会校验其中的 `python_embeded\python.exe` 与 `ComfyUI\main.py`。重置会清除已保存的路径。 |
| 端口              | ComfyUI 监听的端口（绑定 `127.0.0.1`）。                                                                           |
| 语言              | 在中文和英文之间切换启动器界面，选择会在下次启动时保留。                                                           |
| 网络代理          | 可选的 `http://host:port` 代理，在下次启动与节点安装时生效。                                                       |
| Hugging Face 镜像 | 启动时将 `HF_ENDPOINT` 设为 `hf-mirror.com`，用于 Hugging Face 不可达的场景。                                      |
| 应用更新          | 检查 GitHub Releases 的新版本并安装。                                                                              |

## ❓ 常见问题

### AirComfy 把数据存在哪里？

设置与状态都保存在本地。AirComfy 不内置任何统计或广告组件，内嵌 WebView 只与你的本地 ComfyUI 服务通信。

### 为什么需要便携版 ComfyUI？

AirComfy 驱动的是便携版 ComfyUI 自带的 Python 解释器（`python_embeded\python.exe`）。指向一个便携版文件夹后，它会原样复用该环境 —— 也可以用内置安装器自动创建。除此之外它不会替你安装或管理 Python。

### 支持哪些模型来源？

模型搜索与下载支持 Hugging Face、`hf-mirror.com`、ModelScope 和 Gitcode，覆盖 `.safetensors`、`.gguf`、`.ckpt`、`.pth`、`.pt`、`.bin`、`.onnx` 与 `.sft` 权重文件。

## 🛠️ 从源码构建

AirComfy 是一个 [NSH](https://nsh.dev) 应用，使用 `nsh` 工具链构建，而不是特定语言的编译器。

### 前置要求

- **Windows** —— 目标平台。安装 NSH 工具链：

  ```powershell
  irm https://nsh.dev/install.ps1 | iex
  nsh --version
  ```

- **Inno Setup 6** _（可选）_ —— 仅在需要 `-setup.exe` 安装包时使用；便携版 `.zip` 不需要它。

### 配置与构建

在项目根目录（包含 `nsh.json` 的目录）执行：

```bash
nsh package --target windows
```

构建产物输出到 `.nsh/out/`：

- `AirComfy-<version>-windows-x86_64.zip` —— 便携版。
- `AirComfy-<version>-setup.exe` —— 安装版（装有 Inno Setup 时）。

### 测试

```bash
nsh test
```

## 📦 发布

发布基于版本标签。推送 `v*` 标签会触发 **Build** 工作流：安装 NSH、打包 Windows 应用、把版本号写入产物名称、重新生成更新清单，并全部发布到 GitHub Releases。

```bash
git tag v1.40.0
git push origin v1.40.0
```

## 🐛 参与贡献

欢迎提交 Issue 和 PR！发现 bug 或有功能想法，请先[提交 Issue](https://github.com/xrr2016/aircomfy/issues) 讨论。

参与开发：

1. Fork 并克隆本仓库。
2. 安装 [NSH 工具链](https://nsh.dev)（见[从源码构建](#️-从源码构建)）。
3. 新建分支修改代码，提交 PR 前先运行 `nsh test`。

## 🧭 技术说明

AirComfy 使用 [NSH](https://nsh.dev) 以 TypeScript 编写。NSH 是一个把 TSX 渲染为原生窗口的桌面框架（底层由系统 WebView 承载）。应用把 ComfyUI 真实的 Web UI 放在内嵌 WebView 中，NSH 负责原生外壳 —— 进程控制、文件系统访问、托盘、对话框和自动更新。核心逻辑位于 [`src/comfy`](../src/comfy)：

- [`process.ts`](../src/comfy/process.ts) —— 启动 / 停止 / 重启服务，输出日志，跟踪状态。
- [`models.ts`](../src/comfy/models.ts) 与 [`modelSearch.ts`](../src/comfy/modelSearch.ts) —— 扫描本地模型并搜索远程来源。
- [`nodes.ts`](../src/comfy/nodes.ts) —— 安装并管理自定义节点。
- [`workflows.ts`](../src/comfy/workflows.ts) —— 管理工作流库。
- [`outputs.ts`](../src/comfy/outputs.ts) —— 扫描并预览 ComfyUI 输出图库。
- [`settings.ts`](../src/features/settings.ts) —— 持久化目录、端口、代理与镜像设置。
- [`updater.ts`](../src/features/updater.ts) —— 检查并安装应用更新。

## 📜 许可证

本项目基于 [Apache License 2.0](https://github.com/xrr2016/aircomfy/blob/main/LICENSE) 发布。你可以自由使用、修改和分发本项目，但需保留版权与许可声明。

---

<div align="center">

Copyright © 2026 - **AirComfy**\
By 冷石Boy\
Made with ❤️ & ⚡

</div>
