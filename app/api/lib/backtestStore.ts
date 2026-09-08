/**
 * Persistence for saved backtest runs. Same contract as alertStore:
 * module cache, missing/corrupt file = empty state, serialised writes,
 * write-to-tmp then rename, ceiling pruned on each mutation.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import type { Metrics, StrategyId } from "./backtest/types"

const FILE = join(process.cwd(), ".data", "backtests.json")
const MAX_RUNS = 100

export type SavedRun = {
  id: string
  savedAt: number
  asset: string
  range: string
  strategy: StrategyId
  params: Record<string, number>
  costBps: number
  stopAtr: number
  targetAtr: number
  metrics: Metrics
}

type State = { runs: SavedRun[] }

let cache: State | null = null
let queue: Promise<unknown> = Promise.resolve()

async function load(): Promise<State> {
  if (cache) return cache
  try {
    const raw = await readFile(FILE, "utf8")
    const parsed = JSON.parse(raw) as Partial<State>
    cache = { runs: parsed.runs ?? [] }
  } catch {
    cache = { runs: [] }
  }
  return cache
}

async function persist(state: State): Promise<void> {
  await mkdir(dirname(FILE), { recursive: true })
  const tmp = `${FILE}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(state, null, 2), "utf8")
  await rename(tmp, FILE)
}

async function mutate<T>(fn: (state: State) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const state = await load()
    const result = await fn(state)
    state.runs = state.runs.slice(-MAX_RUNS)
    await persist(state)
    return result
  })
  queue = run.catch(() => undefined)
  return run
}

export async function listRuns(): Promise<SavedRun[]> {
  return [...(await load()).runs].reverse()
}

export async function addRun(run: SavedRun): Promise<SavedRun> {
  return mutate((s) => {
    s.runs.push(run)
    return run
  })
}

export async function removeRun(id: string): Promise<boolean> {
  return mutate((s) => {
    const before = s.runs.length
    s.runs = s.runs.filter((r) => r.id !== id)
    return s.runs.length < before
  })
}
