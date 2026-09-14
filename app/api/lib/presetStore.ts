/**
 * Persistence for saved view presets: a name plus the set of sidebar items
 * that preset keeps hidden. Same JSON-file contract as alertStore — a
 * single-machine terminal shouldn't need a database provisioned to remember
 * a layout.
 */
import { jsonStore } from "./jsonStore";

export type StoredPreset = {
  id: string;
  name: string;
  /** Nav item paths (src/lib/nav.ts) hidden while this preset is applied. */
  hiddenPaths: string[];
  createdAt: string;
};

type State = { presets: StoredPreset[] };

export function makePresetId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function blankPreset(): StoredPreset {
  return { id: "default", name: "Default", hiddenPaths: [], createdAt: new Date().toISOString() };
}

const store = jsonStore<State>("presets.json", () => ({ presets: [blankPreset()] }));

/** Guards against a hand-edited file leaving no preset for the terminal to apply. */
async function ensureSeeded(): Promise<State> {
  const state = await store.load();
  if (state.presets.length > 0) return state;
  return store.mutate((s) => {
    if (s.presets.length === 0) s.presets.push(blankPreset());
    return s;
  });
}

export async function listPresets(): Promise<StoredPreset[]> {
  return (await ensureSeeded()).presets;
}

export async function createPreset(name: string, hiddenPaths: string[]): Promise<StoredPreset> {
  return store.mutate((s) => {
    const preset: StoredPreset = {
      id: makePresetId(),
      name,
      hiddenPaths,
      createdAt: new Date().toISOString(),
    };
    s.presets.push(preset);
    return preset;
  });
}

export async function updatePreset(
  id: string,
  patch: Partial<Pick<StoredPreset, "name" | "hiddenPaths">>,
): Promise<StoredPreset | null> {
  return store.mutate((s) => {
    const preset = s.presets.find((p) => p.id === id);
    if (!preset) return null;
    if (patch.name !== undefined) preset.name = patch.name;
    if (patch.hiddenPaths !== undefined) preset.hiddenPaths = patch.hiddenPaths;
    return preset;
  });
}

export async function deletePreset(id: string): Promise<boolean> {
  return store.mutate((s) => {
    if (s.presets.length <= 1) throw new Error("last_preset");
    const before = s.presets.length;
    s.presets = s.presets.filter((p) => p.id !== id);
    return s.presets.length < before;
  });
}
