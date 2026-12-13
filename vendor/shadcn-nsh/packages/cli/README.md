# shadcn-nsh

CLI for adding styled NSH components (copy-into-app) from the shadcn-nsh registry.

```sh
bunx shadcn-nsh@latest init -c apps/web
bunx shadcn-nsh@latest add button
```

Default registry: `https://raw.githubusercontent.com/aningdev/shadcn-nsh/v<version>/public/r/{name}.json`, where `<version>` is this package's version. A CLI reads the files its own release published.

`init` writes `nsh-ui.json`, installs a theme (`theme.json`, `DESIGN.md`, the readers under `lib/ui/`), points each `nsh.json` at it, and sets up the `@/` alias in an app. `add [items…]` copies the items and their `registryDependencies` into the app, dependencies first. `list`, `view` and `diff` mark what the app has, print what `add` would write, and show where the copies drifted; `build` and `serve` maintain a registry.

Every command takes `-c, --cwd <cwd>`, and `init`, `add`, `list`, `view` and `diff` take `--registry <url>`, a template with `{name}` in it. [Every command, flag and default](https://shadcn-nsh.aning.dev/docs/cli) is in the docs.

## add

```sh
shadcn-nsh add button -c apps/web
shadcn-nsh add --all
shadcn-nsh add button --dry-run
shadcn-nsh add button --overwrite
```

- A file the app does not have is written; one identical to the registry's is skipped.
- A file the app changed is kept and reported: `kept components/ui/button.tsx, differs (run diff)`.
  `--overwrite` (`-o`) replaces it and prints the change: `overwrite components/ui/button.tsx (+2 -1)`.
- `theme.json` is merged by key: the app keeps its colors and gains any keys it lacks.
  `DESIGN.md` is an ordinary file: a local edit is kept unless `--overwrite` replaces it.
- `theme`, named or as a dependency, is the theme in `nsh-ui.json`: in an app on `theme-shadcn`
  it writes shadcn's data at the build-time paths — `theme.json`, `DESIGN.md`, `lib/ui/preset.ts`,
  `themes/shadcn.ts` — so `add theme --overwrite`, `add button --overwrite` and `add --all --overwrite`
  never write another theme back.
- Naming another theme (`add theme-shadcn`) installs **one more**: `themes/shadcn.ts`, a sparse
  `defineTheme()` delta the app switches to while it runs (`selectTheme`). It does not touch the
  app's build-time theme, and `nsh-ui.json` stays as it is; to make a theme the build-time one,
  re-run `init --theme <name> --overwrite`.
- `--all` (`-a`) adds every `registry:ui` item the catalog lists, dependencies included.
- UI components ship built-in icon paths and declare zero runtime npm dependencies. When a
  custom registry item declares npm `dependencies`, they are installed with the app's package
  manager, keeping existing versions already in range (`keep <pkg> (package.json has it in range)`).
- `--dry-run` prints the same lines as `would write …` / `would overwrite …` and writes nothing —
  not even `nsh-ui.json` or the theme `init` would install first.

## nsh-ui.json

`init` writes it where components install:

```json
{
  "registry": "https://raw.githubusercontent.com/aningdev/shadcn-nsh/v<version>/public/r/{name}.json",
  "theme": "theme",
  "aliases": {
    "components": "./components",
    "ui": "./components/ui",
    "lib": "./lib/ui",
    "theme": "./lib/ui/theme"
  }
}
```

`theme` is the `registry:theme` item the app's **build-time** theme came from (`theme`, or
`theme-shadcn` after `init --theme shadcn`); a file without it is on `theme`. A theme added later
(`add theme-shadcn`) changes nothing here: it lives in `themes/shadcn.ts`, and the app lists it.

In a monorepo (`apps/*` + `packages/ui`) it lives in `packages/ui`, and `add -c apps/web`
installs there.

## Develop in this monorepo

```sh
bun run shadcn-nsh -- --help
bun run cli:build
bun run registry:build   # public/r, then e2e against it
bun run shadcn-nsh -- add button -c apps/web --registry "file://$PWD/public/r/{name}.json"
```

`bun test packages/cli` runs the command tests against a temporary app and a `file://` registry
built from `public/r`.
