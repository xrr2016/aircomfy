import { signal } from "nsh";
import { Storage } from "nsh";

export type Prompt = {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
};

const KEY = "prompts.v1";

export const prompts = signal<Prompt[]>([]);
export const promptError = signal("");

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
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

/** Loads the saved prompts once at startup; newest first. */
export async function loadPrompts() {
  try {
    const raw = await Storage.getItem(KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      prompts.set(parsed.filter(isPrompt).sort((a, b) => b.updatedAt - a.updatedAt));
    }
  } catch {
    promptError.set("Couldn't read saved prompts");
  }
}

async function persist() {
  await Storage.setItem(KEY, JSON.stringify(prompts()));
}

export async function addPrompt(title: string, content: string): Promise<Prompt> {
  const prompt: Prompt = {
    id: newId(),
    title: title.trim() || "Untitled",
    content,
    updatedAt: Date.now(),
  };
  prompts.update((list) => [prompt, ...list]);
  await persist();
  return prompt;
}

export async function updatePrompt(id: string, title: string, content: string) {
  prompts.update((list) =>
    list.map((p) =>
      p.id === id
        ? { ...p, title: title.trim() || "Untitled", content, updatedAt: Date.now() }
        : p,
    ),
  );
  await persist();
}

export async function deletePrompt(id: string) {
  prompts.update((list) => list.filter((p) => p.id !== id));
  await persist();
}
