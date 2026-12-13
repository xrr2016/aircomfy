// Rich editor: the `RichEditor` that wears the document chrome, and the session API an app runs it
// with (`createRichEditor`, the kits, the commands and their types), so the editor is one import.
// The editor is `editor.tsx` (`Editor`).
// Derived from NSH examples/nsh-gallery-ui (Apache-2.0, © Longbridge); modified. See NOTICE.

import { split } from "nsh";
import {
  RichEditor as BaseRichEditor,
  type RichEditorClasses,
  type RichEditorProps as BaseRichEditorProps,
} from "nsh/base";

import { stroke } from "../theme";
import { hairlineSize, mergeClasses, strokeWidthClass } from "./lib/look";
import { compactSinkClass, motionClass } from "./lib/motion";

/** Every prop of `nsh/base` RichEditor; the document's chrome is the component's own. */
export type RichEditorProps = Omit<BaseRichEditorProps, "editable"> & {
  /** Shows the document without letting it be edited (`nsh/base`'s `editable: false`): the standard's
   * name for a document that is read, not written. Left out, the editor is editable. */
  readOnly?: boolean;
};

/** A rich document editor wearing the library's document chrome. */
export function RichEditor(props: RichEditorProps) {
  const [, rest] = split(props, ["classes", "class", "classList", "style", "readOnly"]);
  // The look's parts, then the app's: a part the app leaves out keeps the look's, `null` drops it,
  // and a part that is a map of node or mark classes (`nodes`, `marks`) merges name by name.
  return (
    <BaseRichEditor
      {...rest}
      editable={props.readOnly === undefined ? undefined : !props.readOnly}
      class={props.class}
      classList={props.classList}
      style={props.style}
      classes={mergeClasses(richEditorClasses, props.classes)}
    />
  );
}

// The session's API, re-exported from `nsh/base`: an app makes the session with `createRichEditor`
// and runs Tiptap's commands on it here, without importing the element a second time. `command`
// takes any Tiptap command by name, so the named builders below are the common ones, not the whole
// set; a node view or an extension brings its own types with it.
export {
  chain,
  command,
  createRichEditor,
  defineExtension,
  defineSchema,
  extendMarkRange,
  first,
  insertContent,
  redo,
  richExtension,
  RichEditorPlugin,
  StarterKit,
  TableKit,
  undo,
} from "nsh/base";
export type {
  RichCommand,
  RichCommandName,
  RichDecoration,
  RichDecorationKind,
  RichEditorChange,
  RichEditorClasses,
  RichEditorFile,
  RichEditorOptions,
  RichEditorPastedFiles,
  RichEditorRef,
  RichEditorSelection,
  RichEditorSession,
  RichEditorStateJSON,
  RichExtension,
  RichExtensionConfig,
  RichFormat,
  RichMarkJSON,
  RichNodeJSON,
  RichNodeViewProps,
  RichPluginSpec,
  RichSchema,
  RichSchemaSpec,
  RichSelectionJSON,
} from "nsh/base";

// The look `RichEditor` wears; a session's API is above.

/**
 * A `RichEditor`'s document (its `classes`): roomy padding inside the
 * scroll view, so its scroll bar runs along the editor's edge; relaxed
 * paragraphs, tight large headings, a quiet quote, code on the muted fill,
 * indented lists, task checkboxes filled with the primary once checked,
 * table cell selections, grips, resize handles and drop indicators, and
 * primary-colored links. NSH's editor draws nothing of its own.
 */
const richEditorClasses: RichEditorClasses = {
  content: "gap-3 px-6 py-5",
  placeholder: "text-muted-foreground",
  bulletMarker: "text-muted-foreground",
  orderedMarker: "text-muted-foreground",
  get taskCheckbox(): string {
    return `size-4 mr-2 mt-1 rounded-(--radius-md) ${strokeWidthClass("all", stroke.control)} border-border cursor-pointer ${motionClass("all")} ${compactSinkClass()} hover:border-foreground/40 hover:bg-foreground/5 checked:bg-primary checked:border-primary checked:hover:bg-primary/80`;
  },
  selectedCell: "bg-primary/10",
  tableGrip: "rounded-full bg-muted-foreground/60",
  tableResizeHandle: "bg-primary",
  tableDropIndicator: "bg-primary",
  nodes: {
    paragraph: "leading-relaxed",
    // font: a document's heading is content, not the UI's type.
    "heading[level=1]": "text-3xl font-bold tracking-tight",
    // font: a document's heading is content, not the UI's type.
    "heading[level=2]": "text-2xl font-semibold tracking-tight",
    // font: a document's heading is content, not the UI's type.
    "heading[level=3]": "text-xl font-semibold",
    blockquote: "border-l-4 border-line pl-4 text-muted-foreground italic",
    // font: a document's code is content, not the UI's type.
    codeBlock: "font-mono text-sm bg-muted rounded-(--radius-md) px-4 py-3",
    bulletList: "gap-1.5 pl-6",
    orderedList: "gap-1.5 pl-6",
    taskList: "gap-1.5",
    horizontalRule: `${hairlineSize(stroke.hairline)} bg-line my-3`,
    // font: a document's table head is content, not the UI's type.
    tableHeader: "font-semibold",
  },
  marks: {
    // font: a document's bold is content, not the UI's type.
    bold: "font-bold",
    italic: "italic",
    // font: a document's code is content, not the UI's type.
    code: "font-mono text-sm bg-muted rounded-(--radius-md) px-1",
    link: "text-primary underline",
    strike: "line-through",
  },
};
