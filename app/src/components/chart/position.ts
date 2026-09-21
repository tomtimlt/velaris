/**
 * TradingView-style long/short position tool.
 *
 * Renders entry, stop-loss and take-profit plot lines and bands on the price
 * axis. The multipliers are read from chart settings instead of hard-coded.
 */
import type Highcharts from "highcharts/highstock";
import { BRAND_GREEN, BRAND_GREEN_NEON } from "@/lib/brandColors";
import type { Bars, Pos, PosDir } from "./types";

// Literal colours: Highcharts writes plot-line colours as SVG stroke
// attributes, where var(...) is invalid and renders nothing.
const POS_LINE = {
  entry: BRAND_GREEN,
  stop: "#FF4D5E",
  target: BRAND_GREEN_NEON,
} as const;
const POS_IDS = ["pos-entry", "pos-stop", "pos-target"] as const;

export function lastAtr(v: Bars): number {
  const n = v.closes.length;
  if (n < 3) return 0;
  const p = Math.min(14, n - 1);
  const trs: number[] = [];
  for (let i = 1; i < n; i++) {
    trs.push(
      Math.max(
        v.highs[i] - v.lows[i],
        Math.abs(v.highs[i] - v.closes[i - 1]),
        Math.abs(v.lows[i] - v.closes[i - 1])
      )
    );
  }
  let atr = trs.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < trs.length; i++) atr = (atr * (p - 1) + trs[i]) / p;
  return atr;
}

export function applyPosition(
  chart: Highcharts.Chart,
  pos: Pos | null,
  digits: number
) {
  const ax = chart.yAxis[0];
  for (const id of POS_IDS) ax.removePlotLine(id);
  for (const id of ["pos-risk", "pos-reward"]) ax.removePlotBand(id);
  if (!pos) return;
  const fmt = (v: number) => v.toFixed(digits);
  const pct = (v: number) => (((v - pos.entry) / pos.entry) * 100).toFixed(2);
  ax.addPlotBand({
    id: "pos-risk",
    from: Math.min(pos.entry, pos.stop),
    to: Math.max(pos.entry, pos.stop),
    color: "rgba(244, 63, 94, 0.16)",
  });
  ax.addPlotBand({
    id: "pos-reward",
    from: Math.min(pos.entry, pos.target),
    to: Math.max(pos.entry, pos.target),
    color: "rgba(16, 151, 87, 0.18)",
  });
  const line = (id: string, value: number, color: string, text: string) =>
    ax.addPlotLine({
      id,
      value,
      color,
      width: 1,
      dashStyle: "Dash",
      label: {
        text,
        y: -5,
        style: {
          color,
          fontSize: "10px",
          fontWeight: "600",
          fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        },
      },
    });
  line(
    "pos-entry",
    pos.entry,
    POS_LINE.entry,
    `${pos.dir === "long" ? "LONG" : "SHORT"} · ${fmt(pos.entry)}`
  );
  line(
    "pos-stop",
    pos.stop,
    POS_LINE.stop,
    `SL · ${fmt(pos.stop)} (${pct(pos.stop)}%)`
  );
  line(
    "pos-target",
    pos.target,
    POS_LINE.target,
    `TP · ${fmt(pos.target)} (${pct(pos.target)}%)`
  );
}

export function positionStats(pos: Pos) {
  const risk = Math.abs(pos.entry - pos.stop);
  const reward = Math.abs(pos.target - pos.entry);
  const riskPct = (risk / pos.entry) * 100;
  const rewardPct = (reward / pos.entry) * 100;
  const rr = risk > 0 ? reward / risk : 0;
  return { riskPct, rewardPct, rr };
}

export function placePosition(
  dir: PosDir,
  value: number,
  bars: Bars | null,
  stopMult = 1.5,
  targetMult = 2.5
): Pos {
  const atr = (bars ? lastAtr(bars) : 0) || value * 0.01;
  const stop = dir === "long" ? value - stopMult * atr : value + stopMult * atr;
  const target =
    dir === "long" ? value + targetMult * atr : value - targetMult * atr;
  return { dir, entry: value, stop, target };
}
