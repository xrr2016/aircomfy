import { signal } from "nsh";
import { Storage } from "nsh";
import { t } from "nsh/i18n";

export type PromptKind = "positive" | "negative";

export type Prompt = {
  id: string;
  title: string;
  content: string;
  kind: PromptKind;
  updatedAt: number;
};

const KEY = "prompts.v1";

export const prompts = signal<Prompt[]>([]);
export const promptError = signal("");

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** The row title shown for a prompt: the start of its content. */
export function deriveTitle(content: string): string {
  const firstLine = content.split(/\r?\n/)[0].replace(/\s+/g, " ").trim();
  return firstLine.length > 0 ? (firstLine.length > 32 ? `${firstLine.slice(0, 32)}…` : firstLine) : t("prompts.untitled");
}

function isPrompt(value: unknown): value is Prompt {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === "string" &&
    typeof p.title === "string" &&
    typeof p.content === "string" &&
    typeof p.updatedAt === "number"
  );
}

/** Fills in fields older saved prompts don't have. */
function normalize(p: Prompt): Prompt {
  return { ...p, kind: p.kind === "negative" ? "negative" : "positive" };
}

/** Loads the saved prompts once at startup; newest first. */
export async function loadPrompts() {
  try {
    const raw = await Storage.getItem(KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      prompts.set(parsed.filter(isPrompt).map(normalize).sort((a, b) => b.updatedAt - a.updatedAt));
    }
  } catch {
    promptError.set(t("prompts.loadError"));
  }
}

async function persist() {
  await Storage.setItem(KEY, JSON.stringify(prompts()));
}

export async function addPrompt(content: string, kind: PromptKind): Promise<Prompt> {
  const prompt: Prompt = {
    id: newId(),
    title: deriveTitle(content),
    content,
    kind,
    updatedAt: Date.now(),
  };
  prompts.update((list) => [prompt, ...list]);
  await persist();
  return prompt;
}

/** In-place content edit that keeps the prompt's list position. */
export async function setPromptContent(id: string, content: string) {
  prompts.update((list) => list.map((p) => (p.id === id ? { ...p, title: deriveTitle(content), content } : p)));
  await persist();
}

export async function updatePrompt(id: string, content: string, kind: PromptKind) {
  prompts.update((list) =>
    list.map((p) =>
      p.id === id
        ? { ...p, title: deriveTitle(content), content, kind, updatedAt: Date.now() }
        : p,
    ),
  );
  await persist();
}

export async function deletePrompt(id: string) {
  prompts.update((list) => list.filter((p) => p.id !== id));
  await persist();
}
