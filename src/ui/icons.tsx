import { Icon as Glyph, type IconNode } from "shadcn-nsh";
import { colors } from "shadcn-nsh/theme";

// Lucide nodes on the 24-unit grid (2-wide round strokes), the same shape the
// theme package draws its own icons from. Kept here rather than imported: the
// package exports `Icon` but not its node constants.
const Power: IconNode = [
  ["path", { d: "M12 2v10" }],
  ["path", { d: "M18.36 6.64a9 9 0 1 1-12.73 0" }],
];

const Stop: IconNode = [["rect", { x: "6", y: "6", width: "12", height: "12", rx: "2" }]];

const Sync: IconNode = [
  ["path", { d: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" }],
  ["path", { d: "M21 3v5h-5" }],
];

const Terminal: IconNode = [
  ["path", { d: "m4 17 6-6-6-6" }],
  ["path", { d: "M12 19h8" }],
];

const Save: IconNode = [
  [
    "path",
    {
      d: "M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
    },
  ],
  ["path", { d: "M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" }],
  ["path", { d: "M7 3v4a1 1 0 0 0 1 1h7" }],
];

const Workflow: IconNode = [
  ["rect", { x: "3", y: "3", width: "8", height: "8", rx: "2" }],
  ["path", { d: "M7 11v4a2 2 0 0 0 2 2h4" }],
  ["rect", { x: "13", y: "13", width: "8", height: "8", rx: "2" }],
];

const Import: IconNode = [
  ["path", { d: "M12 17V3" }],
  ["path", { d: "m6 11 6 6 6-6" }],
  ["path", { d: "M19 21H5" }],
];

const Eye: IconNode = [
  [
    "path",
    {
      d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
    },
  ],
  ["circle", { cx: "12", cy: "12", r: "3" }],
];

const Trash: IconNode = [
  ["path", { d: "M3 6h18" }],
  ["path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" }],
  ["path", { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" }],
  ["path", { d: "M10 11v6" }],
  ["path", { d: "M14 11v6" }],
];

const Plug: IconNode = [
  ["path", { d: "M12 22v-5" }],
  ["path", { d: "M9 8V2" }],
  ["path", { d: "M15 8V2" }],
  ["path", { d: "M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" }],
];

const Download: IconNode = [
  ["path", { d: "M12 15V3" }],
  ["path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }],
  ["path", { d: "m7 10 5 5 5-5" }],
];

const Settings: IconNode = [
  ["path", { d: "M20 7h-9" }],
  ["path", { d: "M14 17H5" }],
  ["circle", { cx: "17", cy: "17", r: "3" }],
  ["circle", { cx: "7", cy: "7", r: "3" }],
];

const Folder: IconNode = [
  [
    "path",
    {
      d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
    },
  ],
];

const FolderOpen: IconNode = [
  [
    "path",
    {
      d: "m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2",
    },
  ],
];

const Search: IconNode = [
  ["path", { d: "m21 21-4.34-4.34" }],
  ["circle", { cx: "11", cy: "11", r: "8" }],
];

const CircleCheck: IconNode = [
  ["circle", { cx: "12", cy: "12", r: "10" }],
  ["path", { d: "m16 9-5.5 5.5L8 12" }],
];

const ExternalLink: IconNode = [
  ["path", { d: "M15 3h6v6" }],
  ["path", { d: "M10 14 21 3" }],
  ["path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }],
];

const X: IconNode = [
  ["path", { d: "M18 6 6 18" }],
  ["path", { d: "m6 6 12 12" }],
];

const ChevronDown: IconNode = [["path", { d: "m6 9 6 6 6-6" }]];

const Copy: IconNode = [
  ["rect", { x: "8", y: "8", width: "12", height: "12", rx: "2" }],
  ["path", { d: "M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2" }],
];

const Github: IconNode = [
  [
    "path",
    {
      d: "M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4",
    },
  ],
  ["path", { d: "M9 18c-4.51 2-5-2-7-2" }],
];

const Reset: IconNode = [
  ["path", { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" }],
  ["path", { d: "M3 3v5h5" }],
];

/** Every glyph the launcher draws, by the name the app knows it by. */
export const icons = {
  power: Power,
  stop: Stop,
  sync: Sync,
  terminal: Terminal,
  save: Save,
  workflow: Workflow,
  import: Import,
  eye: Eye,
  "trash-inverse": Trash,
  plug: Plug,
  download: Download,
  settings: Settings,
  "folder-open": FolderOpen,
  folder: Folder,
  search: Search,
  "circle-check": CircleCheck,
  "chevron-down": ChevronDown,
  copy: Copy,
  github: Github,
  "external-link": ExternalLink,
  x: X,
  reset: Reset,
} as const;

/** The name of an icon the launcher draws. */
export type IconName = keyof typeof icons;

/**
 * A glyph, stroked in `tint` (the foreground by default) so it follows the
 * active theme; `size` is the side of its square, in points.
 */
export function Icon(props: { name: IconName; size?: number; tint?: string }) {
  return (
    <Glyph
      icon={icons[props.name]}
      size={props.size ?? 20}
      tint={props.tint ?? colors.foreground}
    />
  );
}
