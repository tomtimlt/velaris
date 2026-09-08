import { describe, expect, it } from "vitest"
import { runBacktest } from "./engine"
import { computeMetrics, inferBarsPerYear } from "./metrics"
import type { OhlcBars, Side } from "./types"

function bars(n: number, closeAt: (i: number) => number): OhlcBars {
  const dates: string[] = []
  const closes: number[] = []
  const opens: number[] = []
  const highs: number[] = []
  const lows: number[] = []
  const volumes: number[] = []
  for (let i = 0; i < n; i++) {
    const c = closeAt(i)
    dates.push(`2026-01-${String((i % 28) + 1).padStart(2, "0")}`)
    closes.push(c)
    opens.push(c)
    highs.push(c)
    lows.push(c)
    volumes.push(0)
  }
  return { dates, opens, highs, lows, closes, volumes, candles: true }
}

describe("runBacktest look-ahead", () => {
  it("a signal on the last bar produces no trade", () => {
    const b = bars(8, () => 10)
    const signals: Side[] = [0, 0, 0, 0, 0, 0, 0, 1]
    const r = runBacktest(b, signals)
    expect(r.trades).toHaveLength(0)
  })
})

describe("runBacktest costs", () => {
  it("charges twice on a reversal", () => {
    const b = bars(6, () => 100)
    const signals: Side[] = [1, -1, -1, -1, -1, -1]
    const free = runBacktest(b, signals, { costBps: 0 })
    const taxed = runBacktest(b, signals, { costBps: 100 }) // 1% per unit
    // Entry 1 unit + reverse 2 units. Flatten at the end is not charged.
    expect(free.equity[free.equity.length - 1]).toBeCloseTo(1, 8)
    expect(taxed.equity[taxed.equity.length - 1]).toBeCloseTo(0.99 * 0.98, 6)
  })
})

describe("runBacktest stops", () => {
  it("exits at the stop price when the bar trades through it", () => {
    const b = bars(30, () => 10)
    for (let i = 0; i < 30; i++) {
      b.highs[i] = 10.4
      b.lows[i] = 9.6
    }
    // Entry at bar 1 open 10; a later bar dumps through an ATR stop.
    b.lows[10] = 1
    b.highs[10] = 10
    b.closes[10] = 9
    const signals: Side[] = b.closes.map(() => 1 as Side)
    const r = runBacktest(b, signals, { stopAtr: 1, atrPeriod: 1 })
    const stopped = r.trades.find((t) => t.reason === "stop")
    expect(stopped).toBeTruthy()
    expect(stopped!.exit).toBeLessThan(stopped!.entry)
    expect(stopped!.exit).not.toBe(b.closes[10])
    expect(stopped!.exit).toBeGreaterThan(1)
  })
})

describe("metrics guards", () => {
  it("profitFactor with no loser is 0, not Infinity", () => {
    const m = computeMetrics([1, 1.1, 1.2], ["2026-01-01", "2026-01-02", "2026-01-03"], [
      { entryBar: 0, exitBar: 2, entryDate: "a", exitDate: "b", side: 1, entry: 1, exit: 1.2, ret: 0.2, reason: "signal" },
    ], 2)
    expect(m.profitFactor).toBe(0)
    expect(Number.isFinite(m.profitFactor)).toBe(true)
  })

  it("zero trades return 0 not NaN", () => {
    const m = computeMetrics([1, 1, 1], ["2026-01-01", "2026-01-02", "2026-01-03"], [], 0)
    for (const v of Object.values(m)) {
      if (typeof v === "number") {
        expect(Number.isFinite(v)).toBe(true)
        expect(Number.isNaN(v)).toBe(false)
      }
    }
    expect(m.trades).toBe(0)
    expect(m.winRate).toBe(0)
    expect(m.expectancy).toBe(0)
    expect(m.sharpe).toBe(0)
  })

  it("inferBarsPerYear scales with median spacing", () => {
    const daily = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"]
    const intra = [
      "2026-01-01T00:00:00.000Z",
      "2026-01-01T00:15:00.000Z",
      "2026-01-01T00:30:00.000Z",
      "2026-01-01T00:45:00.000Z",
    ]
    expect(inferBarsPerYear(daily)).toBeCloseTo(365.25, 0)
    expect(inferBarsPerYear(intra)).toBeGreaterThan(inferBarsPerYear(daily) * 20)
  })
})
