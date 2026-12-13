# Apple

iOS 与 macOS 的平台主题（`id: "apple"`）。`nativeTheme()` 在 `platform.os` 为 `ios` 或 `macos` 时返回它。依据是 Apple Human Interface Guidelines 与 UIKit 系统色：`systemBackground`、`systemBlue`、`secondaryLabel`、连续曲率圆角，以及 iOS 26 / macOS 26 的 Liquid Glass。

## 核心实现映射

**色彩。** 亮色 `background` / `card` / `popover` 为白 `#FFFFFF`，`foreground` 为黑；`primary` / `ring` / `info` 为 systemBlue `#007AFF`（`oklch(0.60276 0.21771 257.424)`）。暗色背景为黑，`primary` 为 `oklch(0.62425 0.20558 255.486)`。`inset` 亮色 `#F2F2F7`（`oklch(0.96257 0.00665 286.274)`），暗色 `oklch(0.29471 0.00718 285.951)`。调色板覆写自带 `primary`，不再有单独的强调色键。`tintAlpha` 为 `0.12`。`scrim` 为 `oklch(0 0 0 / 0.4)`。`chart` 固定取 `primary` / `info` / `success` / `warning` / `destructive`。

**Surface 与材质。** `appleGlass()` 故意省略 `macos.backdrop`：macOS 26+ 走原生 `NSGlassEffectView`（`glassEffect`，填充画在玻璃下面），更早的 macOS 与 web 回退 `backdropFilter`。玻璃保留系统的 tint：填充只经 `backgroundColor` 叠一次，不写 `glassTintColor`（iOS 会把两者各叠一次，#632）。高光亮色 `oklch(1 0 0 / 0.55)`、暗色 `/ 0.16`，铺在全部材质层上。折射只属装饰用的 `glass`：预设 `liquid-glass/clear`，该层另写 `backdrop`（模糊 26、饱和 2，把预设的 exact 模糊从 2 改成 26），`optics` 为凸面（`convexity: 1`）、色散 0.12、rim 宽 1.22pt（亮色 shine 0.3、暗色 0.13），取自 glisse；边带再按短边 35% 的上限收窄。阅读面板（`overlay` / `modal` / `hint`：菜单、弹出层、对话框、提示）不加折射，只取 `vibrancy` 与一层填充 α 0.88–0.9：web 上背景模糊缺席时（Safari），背后的内容不透过文字；Safari 上折射还会把面板画成反色的浅色（#507）。iPhone 16（iOS 27.2.1）真机实测（#634）确认 `regular` 具有真实背景模糊（裸玻璃 `σ ≈ 12.7 pt`，带填充 `14.3–15.1 pt`，与 macOS 同量级），而 `clear` 在 iOS 上几乎无高斯模糊（`σ ≈ 1.1–1.2 pt`、系统 veil ~`0.11–0.16`）；`glass` 角色仅用于照片/媒体上方的悬浮控件（如 `Carousel`）与主题展示卡，因此 `glass` 用 `clear`、文字阅读面板用 `vibrancy`（#641）。

| 角色      | 预设                                   | 模糊 / 饱和 / 回退不透明度                                          | 该层的底                           | 额外                     |
| --------- | -------------------------------------- | ------------------------------------------------------------------- | ---------------------------------- | ------------------------ |
| `raised`  | `vibrancy/thin`                        | 16 / 1.7 / 0.84                                                     | `surface` α 0.72                   | sheen                    |
| `overlay` | `vibrancy/regular`                     | 24 / 1.8 / 0.88                                                     | `popover` α 0.88                   | sheen                    |
| `modal`   | `vibrancy/thick`                       | 32 / 1.8 / 0.92                                                     | `card` α 0.9；暗色 `popover` α 0.9 | sheen                    |
| `hint`    | `vibrancy/regular`                     | 24 / 1.8 / 0.88                                                     | `popover` α 0.88                   | sheen                    |
| `glass`   | `liquid-glass/clear`（`native: true`） | 26 / 2 / 0.78（该层写 `backdrop`，把预设的 exact 模糊从 2 改成 26） | `popover` α 0.6                    | `optics`：凸面、rim 1.22 |

阴影是 0.5px 发丝描边加投影（`lg` / `xl`）。`card` 无投影。

**圆角与曲线。** `control` / `container` / `modal` 为 8 / 12 / 16，`curve: "continuous"`。按钮角：指针档 `sm` / `md` 为 5 / 6 pt，`lg` 与触屏档为 `"full"`（macOS large push button 是胶囊）。控件文字（`typography.label`）为 400，与 AppKit 按钮的 regular 一致。`badge` 为胶囊，字段内徽章（`badge.field`，组合框的已选值）也是胶囊，对应 macOS token field 的扁平 token。发丝 `stroke.hairline` 为 0.5 点（Retina 的一条设备像素：运行时按屏幕密度取整，3x 上是 1/3 点），控件描边为 1。分隔线 `line` 取 `UIColor.separator`（亮 rgb 60 60 67 / 29%，暗 84 84 88 / 60%），半透明，压在卡片、字段填充或步进器上都浮得出来。

**密度。** 指针高度继承 NSH Gallery 的 24 / 28 / 32；触屏覆写为 32 / 44 / 56。`density` 两档 `pad` 16、`gap` 12。触屏行 `inset` 0、`pad` 16。命中区继承指针 0、触屏 44。

**Motion。** 时长继承基线 120 / 150 / 250 / 350 ms、`out-cubic`。弹簧 `360/30/1`；`snappy` `520/34`、`smooth` `340/34`、`bouncy` `380/26`。`popoverEnter` 自 0.94 / −4，`dialogEnter` 自 0.94 / 8（`bouncy`）。按下用 `snappy`。`themeSwitch` 为 `dissolve` 240 ms。悬停叠 6% `foreground`；按下 `scale` 0.97，强调面透明度 0.72；禁用内容透明度 0.4。

## 关键控件与有意取舍

| 控件        | 本主题怎么画                                                                                                                                                                                        | 为什么这样做 / 不做什么                                                                                                                                                                                           |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button      | 指针档 `sm` / `md` 小圆角 5 / 6，`lg` 与触屏是胶囊。选中面是 12% `primary` 色晕、墨为 `primary`。次要面 `surface`、无自有边。破坏性无边。`shade: "none"`                                            | 桌面不是一律胶囊。跨端仍是同一套 `controls.button` 槽，不按 `theme.id` 分支                                                                                                                                       |
| Field       | 亮色底 `card`、暗色底 `surface`；边亮色 `border`、暗色 `input`（AppKit 文本框的浅发丝边）；焦点色 `ring`                                                                                            | 四边沿用基线的 `input` 边，不改成下划线                                                                                                                                                                           |
| Choice      | 指针角 4、触屏角 7；未勾选面亮色 `muted`、暗色 `surface`，无边（AppKit 复选框与单选框未选中是灰底无边）                                                                                             | 方圆角勾选，不是圆形 radio 盘                                                                                                                                                                                     |
| Calendar    | 日期是圆（`choice.cell: "full"`）：选中、今天、悬停与区间两端都是圆，区间带在周首尾收成半圆                                                                                                         | macOS / iOS 的日历与 `UIDatePicker` 的日期都是圆，不是控件圆角的方块                                                                                                                                              |
| Switch      | 轨道指针 54×24、触屏 63×28；旋钮 31×20 / 37×24，按下浮起约三分之一（41×27 / 49×32），不透明度 0.5，透出轨道。边宽 0。关态轨道亮色自定义浅灰、暗色取 `surface(inset)`                                | Liquid Glass 的按下浮起用几何与不透明度表达；没有拖拽透镜或折射槽，光学折射只在玻璃 surface                                                                                                                       |
| Slider      | 轨 4 / 6，带宽 24 / 32；轨道与进度条共读 `track`，亮色 `muted`、暗色 `0.34609`，无阴影、无边宽。旋钮指针 20×16 → 按下 27×21，触屏 37×24 → 按下 49×32，拖动时不透明度 0.5；旋钮面为白，边为 `border` | 同上：按下是几何与透明度，不是透镜                                                                                                                                                                                |
| Progress    | 高 8（`NSProgressIndicator` bar），轨道共读 `track`（与滑块同一个面、无阴影无边）                                                                                                                   | 进度条不单独另写一套轨道：滑块与进度条是一根轨                                                                                                                                                                    |
| Spinner     | `trackOpacity: 0`                                                                                                                                                                                   | 不画轨道环                                                                                                                                                                                                        |
| Tabs        | 轨道为 `tertiarySystemFill`（rgb 118 118 128，亮 12% / 暗 24%），无边；选中段亮色白（0.5px 发丝描边 6% + 单层浅投影 `0 1px 2px` 6%）、暗色 `systemGray`（#636366）无阴影；触控档选中标签 semibold   | 取 `UISegmentedControl` / `NSSegmentedControl` 的分段控件底：选中段在暗色下比轨道亮一级，不再取页面凹槽色。亮色用发丝描边定轮廓，不照搬系统的 `0 3px 8px` 12% 两层投影——3x 屏上它放大成一圈灰晕，重得不像系统控件 |
| Well        | `edge: "none"`                                                                                                                                                                                      | 凹槽不另加边                                                                                                                                                                                                      |
| AlertDialog | 全平台调用 `nsh/base` 的 `AlertDialog.show`，不绘制本库 `modal`                                                                                                                                     | 桌面与移动都是系统对话框。本主题的 Liquid Glass modal 不套到警告框上                                                                                                                                              |

对比度豁免：`muted-foreground` 对 `background` / `muted` / `card` / `surface`（`secondaryLabel` `#3C3C43` at 60%）、白字 on systemBlue、`primary` on `background` / `card` / `popover`。

## 验证

`bun run theme:contrast`、`bun run theme:diff`。不要用粗边或 `circular` 取代 0.5px 连续角。数值以 `packages/theme/themes/apple/index.ts` 为准；改后跑 `bun run theme:build`。契约见 [`docs/theme.md`](../../../../docs/theme.md)。
