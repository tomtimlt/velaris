/**
 * Floating legend over the top-left of the plot.
 *
 * Row 0 is the instrument and the OHLC readout at the cursor. Below it, one
 * row per indicator with its value at the cursor and, on hover, the same
 * show / settings / remove controls TradingView puts there — so indicators can
 * be managed without reopening the library dialog.
 */
import { Eye, EyeOff, Settings2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatSigned } from "@/components/macro/utils";
import { compactNumber } from "@/components/macro/chart/format";
import type { Bars, ChartState, IndicatorInstance } from "../types";
import { effectiveType } from "../chartOptions";
import { indicatorByType } from "../indicatorCatalogue";

type Props = {
  state: ChartState;
  bars: Bars | null;
  hoverIndex: number | null;
  digits: number;
  /** Formatted readouts per indicator uid, sampled by the workspace. */
  indicatorValues: Record<string, string[]>;
  onToggleIndicator: (uid: string) => void;
  onEditIndicator: (uid: string) => void;
  onRemoveIndicator: (uid: string) => void;
};

function paramSummary(inst: IndicatorInstance): string {
  const values = Object.values(inst.params).filter((v) => v !== "" && v != null);
  return values.length ? String(values.join(" ")) : "";
}

export default function ChartLegend({
  state,
  bars,
  hoverIndex,
  digits,
  indicatorValues,
  onToggleIndicator,
  onEditIndicator,
  onRemoveIndicator,
}: Props) {
  if (!bars || bars.closes.length === 0) return null;
  const i = hoverIndex ?? bars.closes.length - 1;
  const o = bars.opens[i];
  const h = bars.highs[i];
  const l = bars.lows[i];
  const c = bars.closes[i];
  const v = bars.volumes[i];
  const chg = c - o;
  const pct = o !== 0 ? (chg / o) * 100 : 0;
  const cls = c >= o ? "text-up" : "text-down";

  return (
    <div className="pointer-events-none absolute left-2 top-2 z-10 flex flex-col items-start gap-0.5 font-mono text-[11px]">
      <div className="pointer-events-auto rounded-md bg-bg-panel/70 px-2 py-1.5 backdrop-blur-sm">
        <div className="mb-1 font-semibold text-text-primary">
          {state.label} · {state.timeframe} · {effectiveType(state.chartType, bars)}
        </div>
        <div className="flex gap-3">
          <span className="text-text-muted">O</span>
          <span className={cls}>{o.toFixed(digits)}</span>
          <span className="text-text-muted">H</span>
          <span className="text-up">{h.toFixed(digits)}</span>
          <span className="text-text-muted">L</span>
          <span className="text-down">{l.toFixed(digits)}</span>
          <span className="text-text-muted">C</span>
          <span className={cls}>{c.toFixed(digits)}</span>
          <span className={cls}>
            {formatSigned(chg, digits)} ({formatSigned(pct, 2)}%)
          </span>
          {bars.volume && (
            <>
              <span className="text-text-muted">V</span>
              <span className="text-text-primary">{compactNumber(v)}</span>
            </>
          )}
        </div>
      </div>

      {state.indicators.map((inst) => {
        const def = indicatorByType(inst.type);
        const readout = indicatorValues[inst.uid] ?? [];
        return (
          <div
            key={inst.uid}
            className="group pointer-events-auto flex items-center gap-2 rounded-md bg-bg-panel/70 px-2 py-1 backdrop-blur-sm"
          >
            <span className={cn("font-semibold", inst.visible ? "text-text-secondary" : "text-text-disabled")}>
              {def?.short ?? inst.type.toUpperCase()}
            </span>
            <span className="text-text-disabled">{paramSummary(inst)}</span>
            {readout.map((val, n) => (
              <span key={n} className={inst.visible ? "text-text-primary" : "text-text-disabled"}>
                {val}
              </span>
            ))}
            <span className="flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
              <button
                type="button"
                title={inst.visible ? "Hide" : "Show"}
                onClick={() => onToggleIndicator(inst.uid)}
                className="text-text-muted hover:text-text-primary"
              >
                {inst.visible ? <Eye size={12} strokeWidth={1.5} /> : <EyeOff size={12} strokeWidth={1.5} />}
              </button>
              <button
                type="button"
                title="Settings"
                onClick={() => onEditIndicator(inst.uid)}
                className="text-text-muted hover:text-text-primary"
              >
                <Settings2 size={12} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                title="Remove"
                onClick={() => onRemoveIndicator(inst.uid)}
                className="text-text-muted hover:text-down"
              >
                <X size={12} strokeWidth={1.5} />
              </button>
            </span>
          </div>
        );
      })}
    </div>
  );
}
