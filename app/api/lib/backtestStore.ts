/**
 * Persistence for saved backtest runs. Same JSON-file contract as
 * alertStore: missing/corrupt file = empty state, serialised writes,
 * write-to-tmp then rename, ceiling pruned on each mutation.
 */
import { jsonStore } from "./jsonStore";
import type { SavedRun } from "./backtest/types";

const MAX_RUNS = 100;

type State = { runs: SavedRun[] };

const store = jsonStore<State>("backtests.json", () => ({ runs: [] }));

function mutate<T>(fn: (state: State) => T | Promise<T>): Promise<T> {
  return store.mutate(async s => {
    const result = await fn(s);
    s.runs = s.runs.slice(-MAX_RUNS);
    return result;
  });
}

export async function listRuns(): Promise<SavedRun[]> {
  return [...(await store.load()).runs].reverse();
}

export async function addRun(run: SavedRun): Promise<SavedRun> {
  return mutate(s => {
    s.runs.push(run);
    return run;
  });
}

export async function removeRun(id: string): Promise<boolean> {
  return mutate(s => {
    const before = s.runs.length;
    s.runs = s.runs.filter(r => r.id !== id);
    return s.runs.length < before;
  });
}
