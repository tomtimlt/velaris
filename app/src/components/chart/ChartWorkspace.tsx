/**
 * One chart cell: toolbar, drawing rail, Highcharts surface, legend and status.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import Highcharts from "highcharts/highstock";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocalState, pausedOnError } from "@/components/macro/hooks";
import { trpc } from "@/providers/trpc";
import Skeleton from "@/components/macro/Skeleton";
import EmptyState from "@/components/macro/primitives/EmptyState";
import type { Bars, ChartState, LayoutMode, PosDir } from "./types";
import { defaultChartState, sanitizeChartState } from "./types";
import { chartRefreshMs } from "@/lib/chartTimeframes";
import { useChartEngine } from "./useChartEngine";
import { ToolBindingBridge, type ToolBridge } from "./ToolBindingBridge";
import { applyPosition, placePosition, positionStats } from "./position";
import TopToolbar, { type ToolbarAction } from "./toolbar/TopToolbar";
import DrawingRail from "./toolbar/DrawingRail";
import ChartLegend from "./panels/ChartLegend";
import StatusBar from "./panels/StatusBar";
import SymbolSearch, { type SymbolPick } from "./toolbar/SymbolSearch";
import IndicatorDialog from "./toolbar/IndicatorDialog";
import {
  buildIndicatorInstance,
  addIndicator,
  removeIndicator,
} from "./indicatorActions";
import {
  serializeAnnotations,
  restoreAnnotations,
  restoreIndicators,
} from "./persistence";
import { indicatorByType } from "./indicatorCatalogue";
import { useUndoStack } from "./undo";
import { compactNumber } from "@/components/macro/chart/format";

type Props = {
  cellId: string;
  initial?: ChartState;
  onStateChange?: (state: ChartState) => void;
  showLayout?: boolean;
  onLayoutChange?: (mode: LayoutMode) => void;
};

/** Formatted outputs of an indicator series at the hovered point. */
function readIndicator(
  chart: Highcharts.Chart | null,
  seriesId: string,
  index: number | null
): string[] {
  if (!chart || !seriesId) return [];
  const series = chart.get(seriesId);
  if (!series || !("points" in series)) return [];
  const points = (series as Highcharts.Series).points;
  if (!points?.length) return [];
  const p =
    points[
      index != null && index >= 0 && index < points.length
        ? index
        : points.length - 1
    ];
  if (!p) return [];
  const raw = p as unknown as Record<string, number | undefined>;
  // Multi-output studies (MACD, Bollinger…) expose y plus extra numeric keys.
  const seen = new Set<number>();
  const out: string[] = [];
  for (const k of ["y", "top", "middle", "bottom", "signal", "MACD"]) {
    const v = raw[k];
    if (typeof v === "number" && Number.isFinite(v) && !seen.has(v)) {
      seen.add(v);
      out.push(Math.abs(v) >= 1000 ? compactNumber(v) : v.toFixed(2));
    }
  }
  return out.slice(0, 3);
}

export default function ChartWorkspace({
  cellId,
  initial,
  onStateChange,
  showLayout,
  onLayoutChange,
}: Props) {
  const [state, setState] = useState<ChartState>(() =>
    sanitizeChartState(initial ?? defaultChartState())
  );
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [magnetOn, setMagnetOn] = useLocalState(
    `macro:chart:magnet:${cellId}`,
    false
  );
  const [symbolOpen, setSymbolOpen] = useState(false);
  const [indicatorOpen, setIndicatorOpen] = useState(false);
  const [armed, setArmed] = useState<PosDir | null>(null);
  const bridgeRef = useRef<ToolBridge | null>(null);
  const restoredFor = useRef<Highcharts.Chart | null>(null);
  const engineRef = useRef<{
    chartRef: React.RefObject<Highcharts.Chart | null>;
  } | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const live = useRef({ state, bars: null as Bars | null });

  useEffect(() => {
    live.current = { state, bars: live.current.bars };
  }, [state]);

  const query = trpc.chart.bars.useQuery(
    { asset: state.symbol, timeframe: state.timeframe },
    {
      refetchInterval: pausedOnError(chartRefreshMs(state.timeframe)),
    }
  );

  const bars = useMemo<Bars | null>(() => {
    const d = query.data;
    if (!d) return null;
    return { ...d, stale: d.stale, updatedAt: d.updatedAt } as Bars;
  }, [query.data]);

  useEffect(() => {
    live.current.bars = bars;
  }, [bars]);

  const digits = useMemo(() => {
    if (bars?.priceHint != null) return bars.priceHint;
    const last = bars?.closes[bars.closes.length - 1] ?? 0;
    if (last === 0) return 2;
    if (last < 1) return 5;
    if (last < 100) return 3;
    return 2;
  }, [bars]);

  const updateState = useCallback((patch: Partial<ChartState>) => {
    setState(prev => ({ ...prev, ...patch }));
  }, []);

  // Publishing from inside the state updater called setState on the parent
  // mid-render, which React warns about and may drop. Notify after commit.
  const publishRef = useRef(onStateChange);
  const publishedOnce = useRef(false);
  useEffect(() => {
    publishRef.current = onStateChange;
  }, [onStateChange]);
  useEffect(() => {
    if (!publishedOnce.current) {
      publishedOnce.current = true;
      return;
    }
    publishRef.current?.(state);
  }, [state]);

  // Stable identity: the engine captures this once, at chart creation.
  const annotationsChanged = useCallback(() => {
    const chart = engineRef.current?.chartRef.current;
    if (!chart || !restoredFor.current) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      updateState({ annotations: serializeAnnotations(chart) });
    }, 400);
  }, [updateState]);

  const engine = useChartEngine({
    state,
    bars,
    digits,
    cellId,
    magnetOn,
    onAnnotationsChanged: annotationsChanged,
    onHoverIndex: setHoverIndex,
  });

  useEffect(() => {
    engineRef.current = engine;
  }, [engine]);

  // The chart is an external store with no subscribe API: mirror the indicator
  // readouts into React after each commit so the legend can render them.
  const [indicatorValues, setIndicatorValues] = useState<
    Record<string, string[]>
  >({});
  useEffect(() => {
    const chart = engine.chartRef.current;
    const next: Record<string, string[]> = {};
    for (const inst of state.indicators)
      next[inst.uid] = readIndicator(chart, inst.seriesId, hoverIndex);
    setIndicatorValues(next);
    // eslint-disable-next-line react-hooks/refs
  }, [hoverIndex, state.indicators, engine.chartRef, engine.ready]);

  // Drawings and indicators live on the chart, not in React, so a newly built
  // chart starts empty. Replay the saved ones onto it exactly once.
  useEffect(() => {
    const chart = engine.chartRef.current;
    if (!chart || !engine.ready || restoredFor.current === chart) return;
    restoredFor.current = chart;
    const saved = live.current.state;
    if (saved.annotations.length > 0)
      restoreAnnotations(chart, saved.annotations);
    if (saved.indicators.length > 0) {
      const withIds = restoreIndicators(chart, saved.indicators);
      updateState({ indicators: withIds });
    }
    chart.redraw();
    // eslint-disable-next-line react-hooks/refs, react-hooks/exhaustive-deps
  }, [engine.ready, engine.chartRef]);

  const { push, undo, redo, canUndo, canRedo } = useUndoStack(
    () => ({
      annotations:
        (engine.chartRef.current as unknown as { annotations?: unknown[] })
          ?.annotations ?? [],
      indicators: state.indicators,
    }),
    snap => {
      const chart = engine.chartRef.current as unknown as {
        annotations?: unknown[];
        addAnnotation: (o: unknown, r?: boolean) => void;
        redraw: () => void;
      };
      if (!chart) return;
      while ((chart.annotations?.length ?? 0) > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (engine.chartRef.current as any).removeAnnotation(
          (chart.annotations as unknown[])[0]
        );
      }
      for (const a of snap.annotations) chart.addAnnotation(a, false);
      updateState({ indicators: snap.indicators });
      chart.redraw();
    }
  );

  // Position pointer handling.
  useEffect(() => {
    const chart = engine.chartRef.current;
    if (!chart || !engine.ready) return;
    const container = chart.container;

    const valueAt = (e: PointerEvent): number | null => {
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const inPlot =
        x >= chart.plotLeft &&
        x <= chart.plotLeft + chart.plotWidth &&
        y >= chart.plotTop &&
        y <= chart.plotTop + chart.plotHeight;
      return inPlot ? chart.yAxis[0].toValue(y) : null;
    };

    let dragKey: "entry" | "stop" | "target" | null = null;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (
        (
          chart as unknown as {
            navigationBindings?: { selectedButton?: unknown };
          }
        ).navigationBindings?.selectedButton
      )
        return;
      const value = valueAt(e);
      if (value == null) return;

      const pos = live.current.state.position;
      if (pos) {
        const span =
          Math.abs((chart.yAxis[0].max ?? 0) - (chart.yAxis[0].min ?? 0)) *
          0.02;
        const cands: Array<["entry" | "stop" | "target", number]> = [
          ["entry", pos.entry],
          ["stop", pos.stop],
          ["target", pos.target],
        ];
        let nearest: "entry" | "stop" | "target" | null = null;
        let best = span;
        for (const [k, v] of cands) {
          const d = Math.abs(v - value);
          if (d < best) {
            best = d;
            nearest = k;
          }
        }
        if (nearest) {
          e.preventDefault();
          dragKey = nearest;
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }
        return;
      }

      if (armed) {
        e.preventDefault();
        const next = placePosition(armed, value, live.current.bars);
        updateState({ position: next });
        setArmed(null);
      }
    };

    const onMove = (e: PointerEvent) => {
      const key = dragKey;
      const pos = live.current.state.position;
      if (!key || !pos) return;
      const value = valueAt(e);
      if (value == null) return;
      const next = { ...pos, [key]: value };
      if (next.stop === next.entry || next.target === next.entry) return;
      updateState({ position: next });
      applyPosition(chart, next, digits);
    };

    const onUp = () => {
      dragKey = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    container.addEventListener("pointerdown", onDown);
    return () => {
      container.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    // eslint-disable-next-line react-hooks/refs
  }, [engine.ready, engine.chartRef, digits, armed, updateState]);

  const handleClearAll = useCallback(() => {
    const chart = engine.chartRef.current as unknown as {
      annotations?: unknown[];
      removeAnnotation: (a: unknown) => void;
      redraw: () => void;
    } | null;
    if (chart) {
      while ((chart.annotations?.length ?? 0) > 0) {
        chart.removeAnnotation((chart.annotations as unknown[])[0]);
      }
      chart.redraw();
    }
    engine.clearTool();
    setArmed(null);
    updateState({ annotations: [], position: null });
  }, [engine, updateState]);

  const handleAction = useCallback(
    (a: ToolbarAction) => {
      switch (a.type) {
        case "symbol":
          setSymbolOpen(true);
          break;
        case "indicator":
          setIndicatorOpen(true);
          break;
        case "long":
          setArmed("long");
          break;
        case "short":
          setArmed("short");
          break;
        case "undo":
          undo();
          break;
        case "redo":
          redo();
          break;
        case "layout":
          onLayoutChange?.(a.mode);
          break;
        case "settings":
          toast.info("Settings dialog — not yet implemented");
          break;
        case "screenshot": {
          const chart = engine.chartRef.current as unknown as {
            exportChartLocal?: (opts: unknown) => void;
          };
          if (chart?.exportChartLocal) {
            chart.exportChartLocal({
              type: "image/png",
              filename: `${state.symbol}_${state.timeframe}_${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}`,
              scale: 2,
            });
          }
          break;
        }
        case "save":
          toast.success("Workspace saved");
          break;
        case "fullscreen":
          engine.hostRef.current?.requestFullscreen();
          break;
        case "alert":
        case "replay":
          toast.info(`${a.type} — coming soon`);
          break;
      }
    },
    [
      engine.chartRef,
      engine.hostRef,
      onLayoutChange,
      redo,
      state.symbol,
      state.timeframe,
      undo,
    ]
  );

  const handlePickSymbol = (pick: SymbolPick) => {
    updateState({ symbol: pick.symbol, label: pick.label });
  };

  const handleAddIndicator = (type: string) => {
    const def = indicatorByType(type);
    if (!def) return;
    const inst = buildIndicatorInstance(def);
    const chart = engine.chartRef.current;
    if (chart) {
      inst.seriesId = addIndicator(chart, def, inst.params);
    }
    updateState({ indicators: [...state.indicators, inst] });
    push();
  };

  const handleRemoveIndicator = (uid: string) => {
    const inst = state.indicators.find(i => i.uid === uid);
    const chart = engine.chartRef.current;
    if (inst && chart) removeIndicator(chart, inst.seriesId);
    updateState({ indicators: state.indicators.filter(i => i.uid !== uid) });
    push();
  };

  const handleToggleIndicator = (uid: string) => {
    const chart = engine.chartRef.current;
    updateState({
      indicators: state.indicators.map(i => {
        if (i.uid !== uid) return i;
        const s = chart?.get(i.seriesId);
        if (s instanceof Highcharts.Series) s.setVisible(!i.visible, false);
        return { ...i, visible: !i.visible };
      }),
    });
    chart?.redraw();
  };

  const isLoading = query.isLoading && !bars;
  const isError = query.isError && !bars;

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg-app">
      <TopToolbar
        state={state}
        onChange={updateState}
        onAction={handleAction}
        canUndo={canUndo}
        canRedo={canRedo}
        showLayout={showLayout ?? false}
      />

      <div className="flex min-h-0 flex-1">
        <DrawingRail
          bridgeRef={bridgeRef}
          // eslint-disable-next-line react-hooks/refs
          activeTool={engine.activeTool}
          magnetOn={magnetOn}
          onToggleMagnet={() => setMagnetOn(v => !v)}
          onClearTool={handleClearAll}
        />

        <div className="relative min-h-0 flex-1">
          <ToolBindingBridge ref={bridgeRef} cellId={cellId} />

          {isLoading && <Skeleton className="absolute inset-0" />}
          {isError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 ui-glass">
              <p className="text-body text-text-secondary">Data unavailable</p>
              <button
                type="button"
                onClick={() => query.refetch()}
                className="flex h-8 items-center rounded-lg bg-bg-input px-4 text-label-sm text-text-primary transition-colors duration-150 hover:bg-border-strong"
              >
                Retry
              </button>
            </div>
          )}

          {/* eslint-disable-next-line react-hooks/refs */}
          <div
            ref={engine.hostRef}
            className={cn("hcx absolute inset-0", armed && "hcx-armed")}
          />

          {bars && bars.closes.length < 2 && (
            <EmptyState
              message="No bars for this window"
              className="absolute inset-0"
            />
          )}

          <ChartLegend
            state={state}
            bars={bars}
            hoverIndex={hoverIndex}
            digits={digits}
            indicatorValues={indicatorValues}
            onToggleIndicator={handleToggleIndicator}
            onEditIndicator={() =>
              toast.info("Indicator settings — coming soon")
            }
            onRemoveIndicator={handleRemoveIndicator}
          />

          {armed && (
            <div className="pointer-events-none absolute left-3 top-12 z-10 ui-glass px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-accent">
              Click the chart to place the {armed} entry
            </div>
          )}

          {state.position && (
            <div className="absolute bottom-3 right-3 z-10 flex items-center gap-3 ui-glass rounded-xl px-3 py-2 font-mono text-[11px]">
              <span
                className={cn(
                  "font-bold",
                  state.position.dir === "long" ? "text-up" : "text-down"
                )}
              >
                {state.position.dir.toUpperCase()}
              </span>
              <span className="text-text-secondary">
                E {state.position.entry.toFixed(digits)} · SL{" "}
                {state.position.stop.toFixed(digits)} · TP{" "}
                {state.position.target.toFixed(digits)}
              </span>
              <span className="text-accent">
                R/R {positionStats(state.position).rr.toFixed(2)}
              </span>
              <button
                type="button"
                onClick={() => updateState({ position: null })}
                className="text-text-muted transition-colors duration-100 hover:text-down"
                title="Close position"
              >
                <X size={13} />
              </button>
            </div>
          )}
        </div>
      </div>

      <StatusBar state={state} bars={bars} onChange={updateState} />

      <SymbolSearch
        open={symbolOpen}
        onOpenChange={setSymbolOpen}
        onPick={handlePickSymbol}
      />
      <IndicatorDialog
        open={indicatorOpen}
        onOpenChange={setIndicatorOpen}
        bars={bars}
        indicators={state.indicators}
        onAdd={handleAddIndicator}
        onRemove={handleRemoveIndicator}
        onToggle={handleToggleIndicator}
        onEdit={() => toast.info("Indicator settings — coming soon")}
      />
    </div>
  );
}
