---
name: theme-designer
description: 'Author a shadcn-nsh Theme v7 theme from the eight L1 ThemeParadigm axes, sparse L2 defineTheme overrides, and L3 foundation materials, surface textures and WGSL shaders. Use when designing or changing a theme, palette, density, motion, surface, material, or theme-switch transition in this repo.'
---

# Theme designer

Author a theme in three layers; read `docs/theme.md` first. The numbers `expandParadigm` writes live in `packages/theme/paradigm.ts`; `scripts/theme/invariants.ts` rejects one.

Do not branch on `theme.id`. Do not put color literals in `packages/ui` or demos. Read `colors.*`, `tints.*`, `chart.*`, or `surface()` inside a reactive JSX thunk or style callback. A component body runs once.

## 3 layers

| Layer | What you write | Where it goes |
| --- | --- | --- |
| L1 | `ThemeParadigm`: up to eight axes | `expandParadigm()` → sparse L2 patch. `defineTheme` merges it after `extends` and drops `paradigm` from `ThemeSpec` |
| L2 | Sparse `tokens`, `metrics`, `elevation`, `surfaces`, `feedback`, `motion`, `controls` | Same `defineTheme` call. These fields win over the paradigm |
| L3 | `material` (a preset id or a `MaterialSpec`) and `texture: { kind }` | `surfaces.<role>`. Drawn by `<ThemedSurface>`. Theme switches use `motion.presets.themeSwitch` and `<ThemeTransition>` |

Merge order: extended theme, then `expandParadigm(paradigm)`, then the call's own L2 fields.

## Eight axes

| Axis | Preset | Pick it when | L2 it writes |
| --- | --- | --- | --- |
| `elevation` | `flat` | No lift | Elevation zeroed. `card` / `raised` / `overlay` / `modal` / `hint` lose shadow and gradient |
| `elevation` | `hairline` | A 1px edge is enough | Small ring in `elevation`, `shadow: "sm"` on card, raised, overlay, hint, modal |
| `elevation` | `soft-shadow` | Cards and dialogs float | Soft `elevation.{light,dark}`. Card `md`, overlay `lg`, modal `xl` |
| `material` | `none` | Opaque surfaces | `material: null` on chrome, overlay, modal, glass and the tab indicator |
| `material` | a role map, `...FOUNDATIONS[kind]` | Blurred panels | `vibrancy`, `liquid-glass`, `fluent-acrylic` or `fluent-mica` on chrome / overlay / modal / glass / `indicator` per `MATERIAL_SETS`; `liquid-glass` is a lens on `glass` alone, and reading panels keep blur and tint, `optics: null` |
| `physics` | `plain` | No spring | Press `0.98`, zero stretch, `out-cubic` entry |
| `physics` | `droplet` | Liquid Glass physics | Spring `420/30`, press `0.98` with volume-preserving stretch and light, popover and dialog from `0.94` and a 4pt blur |
| `physics` | `smooth` | Organic fades | Spring `420/38`, press `0.97` with a foreground wash, popover from `0.96` on the smooth spring |
| `physics` | `settled` | Rigid frost | Spring `420/42`, press `scale 1` with no deformation, popover from `0.98` / `-6` and no overshoot |
| `shape` | `sharp` | Editorial or dense tools | `radius` control/container/modal `4/4/6`, circular curve, small control corners |
| `shape` | `rounded` | Balanced product UI | `8/12/14`, continuous, `corner: "control"` |
| `shape` | `soft` | Generous curves | `12/16/20`, continuous |
| `shape` | `pill` | Capsule buttons and tabs | `button` / `badge` / `tabs` corner `"full"`. Container radii stay with the base |
| `stroke` | `crisp` | Standard 1px edges | `metrics.stroke` hairline `1`, control `1` |
| `stroke` | `hairline` | Apple-like hairline | Hairline `0.5`, control `1` |
| `stroke` | `translucent` | Quiet edges | 1px strokes plus `{ color: "border", alpha }` on card, raised, overlay, modal, field |
| `motion` | `instant` | No choreography | Durations `40/60/100/150` (floors; they cannot be 0). `themeSwitch` `{ kind: "none", duration: 0 }` |
| `motion` | `snappy` | Short CSS-like moves | `80/100/160/260`, `themeSwitch` `fade` `140` |
| `motion` | `fluid` | Organic fades | `120/140/220/360` easing `standard`, `themeSwitch` `dissolve` `280` |
| `motion` | `springy` | Physics | Spring `420/34/1` (damping ratio inside `[0.55, 1.5]`), `indicatorGlide` spring, `themeSwitch` `radial-wipe` `320` |
| `feedback` | `tint` | Fill answers the pointer | Hover overlay plus a foreground wash; press scale `0.98` |
| `feedback` | `underline` | Fields emphasize the bottom edge | `controls.field.edge.sides: false`, bottom and focus line `primary` |
| `feedback` | `lift` | The control rises | Press scale `0.94`, `translateY: -1` |
| `feedback` | `ring` | Keyboard focus is a ring | Focus outline width `2` offset `2`, field focus color `ring` |
| `density` | `compact` | Dense pointer tools | Shorter controls. Touch item height `md` `40`, hit `44` |
| `density` | `balanced` | The gallery default | Pointer/touch heights `28` / `40` at `md` |
| `density` | `airy` | Reading and touch | Pointer/touch heights `36` / `52` at `md`, larger padding |

`elevation`, `material` and `physics` are independent: pick one of each. `physics` lays the press, spring and entry presets; a stated `motion` or `feedback` axis, or an L2 field, wins over them. Axes expand in the order elevation, material, physics, shape, stroke, motion, feedback, density.

`0 <= radius.control <= radius.container <= radius.modal`. There is no separate `radius` token besides those three (plus `curve`). `texture` is `{ kind, intensity?, wgsl? }` (`paper-grain`, `specular-rim`), not a string; a layer has one shader slot, so a textured layer draws its material as CSS. `themeSwitch` has `kind` and `duration`; the shader comes from the kind (`dissolve`, `radial-wipe`). `fade` and `none` have no shader.

## Color roles

18 `CorePalette` keys per appearance (`docs/theme.md`).

7 shared `theme.json` keys: `font-sans` / `font-mono` (defaults `system-ui` / `monospace`), `radius` (= `radius-md`), `radius-md` / `radius-lg` / `radius-xl`, `scrim`. `tokens.font` overrides the font defaults only. `MEDIA_GROUND` / `MEDIA_INK` are constants in `media.ts`, not keys, and have no Tailwind class.

Replacing `tokens.light` or `tokens.dark` clears inherited `tints`; set them in that same patch. `tints.*` are runtime roles; `chart-1`…`chart-5` are always `var(--primary)`, `var(--info)`, `var(--success)`, `var(--warning)`, `var(--destructive)`, not theme keys. Never name a color after a component (`button`, `sidebar`, `field`).

## Foundation materials

A surface's `material` is a preset id (`"vibrancy/thick"`) or a `MaterialSpec` — `preset`, `fill`, `tintAlpha`, `backdrop`, `edge`, `sheen`, `grain`, `optics`, `ink`, `fallbackOpacity`, `native` — whose fields override the preset channel by channel. Four foundations cover translucency:

| Preset | What it is | Native | Use it on |
| --- | --- | --- | --- |
| `vibrancy/ultraThin`, `thin`, `regular`, `thick`, `chrome` | Blur 12 to 40, saturate 1.6 to 1.9, a lit top edge | iOS `backdropMaterial`; macOS `NSVisualEffectView` (`native: true`) | chrome, overlay, modal, hint, raised, card |
| `liquid-glass/clear`, `regular` | Exact blur 2 / 12, saturate 1.4 to 1.6, and the `optics` shader | `glassEffect` on macOS / iOS 26 (`native: true`) | glass both; overlay and modal `regular` only, with `optics: null` |
| `fluent-acrylic/thin`, `regular` | Blur 20 / 30, saturate 1.25, and a noise grain | Windows 11 acrylic (`native: true`) | overlay, modal, hint, glass |
| `fluent-mica/base`, `alt` | No blur: the role's background tinted | none; the window's own backdrop is the app's | chrome and page-long ground |

`tintAlpha` mixes the layer's `background` while the shader runs; `fallbackOpacity` is the fill without it. `native: true` hands the material to the platform. On macOS 26+ a stated `macos.backdrop` draws `NSVisualEffectView` over `NSGlassEffectView`, so a native Liquid Glass layer omits `macos`.

A surface that must keep an inherited hand-written blur out states `backdropFilter: null`; otherwise that filter wins. Built-in and base layers often set `background` inside `light` / `dark`; override it there too.

## Control lenses

A control face slot (`FaceExpr`) borrows a surface and its material by naming it, for example `controls: { button: { secondary: { face: { surface: "glass" } } } }`. Do not repeat material values on the control.

## Fallback tiers

Full shaders and springs on a GPU; under `reduceMotion()` shaders stay but `liquid-glass` `bend` and `dispersion` go to 0 and `zoom` to 1; with no GPU, CSS blur plus `fallbackOpacity`; where the platform has no blur (Android, an unknown OS) no `backdropFilter` and the fill rises to `fallbackOpacity`; `native: true` hands the material to the platform; a terminal gets a solid fill and a cell border.

## Shaders, springs and views

Surface shaders are built by the library from `material` and `texture`; a theme does not write an `effect`.

Theme-switch shaders (`TRANSITION_SHADERS`): `"dissolve"`, `"radial-wipe"`. Motion springs are `motion.spring` plus `motion.springs.{snappy,smooth,bouncy}`; presets (`popoverEnter`, `dialogEnter`, `indicatorGlide`, `reveal`, `press`) take `spring?: boolean | "snappy" | "smooth" | "bouncy"`. `motion.springCss()` emits native `spring(stiffness, damping)`.

```tsx
<ThemedSurface role="glass">
  <Text>Panel</Text>
</ThemedSurface>
<ProgressiveBlur edge="top" />
<ThemeTransition value={shown()} />
```

`<ProgressiveBlur />` fades a `backdropFilter` off the top or bottom edge via native `maskImage` (terminal renders `null`). `<ThemeTransition>` takes `value` (`string | number | boolean`) and an optional `duration`. It has no children. Put it next to the screen it switches. Change `value` in the same press that calls `selectTheme(theme)`.

## Invariants

`validateThemeInvariants` (`scripts/theme/invariants.ts`) must return `[]`.

- Pointer and touch sizes sit on a 4px grid; touch is at least the matching pointer size. Spacing values are `4`, `8`, `12`, `16`, `24` or `32` unless `meta.scaleCitations` names the path.
- `metrics.hit.pointer` is `0`, `metrics.hit.touch` at least `44`, and touch control height `lg` at least `44`. `metrics.density.touch.gap` and `metrics.control.touch.gap` are at least `8`; `metrics.item.touch` pad and inset together reach at least as far as the pointer pair.
- Motion durations stay ordered: `state <= fast <= default <= slow`, inside `[40, 220]`, `[60, 250]`, `[100, 350]`, `[150, 500]`; a `none` theme switch lasts `0`, any other switch `[0, 500]`. Spring damping ratio `damping / (2 * sqrt(stiffness * mass))` is inside `[0.55, 1.5]`, stiffness `[80, 1200]`, mass `[0.2, 5]`.
- `press.scale` and `press.compactScale` are inside `[0.85, 1.10]`; `press.light` inside `[0, 1]`. `|translateY| <= 4`. Accent opacity is inside `(0, 1]`.
- A material's `blur` is inside `[4, 60]`, `saturate` inside `[0.8, 2.5]`, `fallbackOpacity` inside `[0.55, 1]`; a texture's `intensity` inside `(0, 1]`. Reading panels (`overlay`, `modal`, `hint`) keep `fallbackOpacity >= 0.75` and never use `liquid-glass` `clear`.
- Only `glass` wears `optics`, apart from the switch and slider thumbs, which are a sheet of glass themselves; a lens needs a `backdrop`. `controls.tabs.indicator` may wear a lens too: the selected tab blurs and tints only.
- A `fluent-mica` layer states no `backdropFilter`.
- `liquid-glass` optics: `bevel > 0`, `bend >= 0`, `dispersion` and `rim` shine inside `[0, 1]`.
- The `chrome` fill differs from `background`.
- Body text and icons meet WCAG 2.2 AA (`4.5:1`). A selected or hovered fill separates from `background` / `card` / `popover` by OKLCH lightness `>= 0.015`. A platform exception is a `meta.contrastWaivers` entry.

```sh
bun run theme:build
bun run check:theme
bun run test:unit
```

`bun run check` adds parity, docs, UI rules and `nsh check`.

## Recipe

```ts
import { defineTheme } from "@shadcn-nsh/theme";
import { nshGallery } from "@shadcn-nsh/theme/themes";

export const editorialPaper = defineTheme({
  id: "editorial-paper",
  label: "Editorial Paper",
  extends: nshGallery.spec,
  paradigm: {
    elevation: "hairline",
    material: "none",
    shape: "sharp",
    stroke: "crisp",
    motion: "fluid",
    feedback: "underline",
    density: "airy",
  },
  // L2 wins. A texture is paint on the opaque surface, not a material.
  surfaces: {
    card: { texture: { kind: "paper-grain" } },
    raised: { texture: { kind: "paper-grain" } },
  },
});
```

Switch it with `selectTheme(editorialPaper)`. `selectTheme` takes an `AppTheme` (or `null` for the build-time preset), not a theme id string.
