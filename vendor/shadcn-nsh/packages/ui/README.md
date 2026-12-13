# @shadcn-nsh/ui

Copy-into-app 的样式组件。行为与无障碍在 [`nsh/base`](https://nsh.dev/elements)；外观从 [`@shadcn-nsh/theme`](../theme/README.md) 读，组件代码不写颜色字面量。一个文件一个组件：私有 Look 加外壳。起源于上游的文件在文件头一行致谢。

`lib/` 是没有所属控件、至少两个组件复用的原语，分四层、import 只向下，`check:ui` 检查；各层与模块见 [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md#layout)。只被一个控件用的收回该控件。

写法见 [`docs/component-authoring.md`](../../docs/component-authoring.md)。目录、规则与词汇见 [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md)。

```sh
bun run new:component <id> --base <Symbol>
bun run check:demos
nsh check apps/website/demos
bun run registry:build
```

装进应用：`npx shadcn-nsh@latest add <id>`。
