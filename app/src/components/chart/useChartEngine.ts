/**
 * Highcharts lifecycle for one chart cell.
 *
 * The chart is created once the first real bars arrive — never from a
 * placeholder — then every change (symbol, timeframe, chart type, scale, new
 * bars) is applied incrementally so annotations, indicators and zoom survive.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Highcharts from "highcharts/highstock";
import "highcharts/modules/accessibility";
import "highcharts/modules/stock-tools";
import "highcharts/modules/drag-panes";
import "highcharts/modules/annotations-advanced";
import "highcharts/modules/price-indicator";
import "highcharts/modules/full-screen";
import "highcharts/modules/hollowcandlestick";
import "highcharts/modules/heikinashi";
import "highcharts/modules/exporting";
import "highcharts/modules/offline-exporting";
import "highcharts/indicators/indicators-all";
import "highcharts/css/highcharts.css";

import type { Bars, ChartState } from "./types";
import {
  buildOptions,
  effectiveType,
  isLineType,
  priceLabelFormat,
  toSeriesArrays,
  volumeAxisOptions,
  volumeSeriesOptions,
  paintVolumeDirection,
  wantsVolume,
  PRICE_AXIS_ID,
  VOLUME_AXIS_ID,
  type FormatCtx,
} from "./chartOptions";
import { barTimestamp, followLatest, visibleWindow } from "./barTime";
import { installMagnet } from "./magnet";
import { applyPosition } from "./position";
import { watchAnnotations } from "./persistence";
import { toolByClassName } from "./toolCatalogue";

export type ChartEngine = {
  chartRef: React.RefObject<Highcharts.Chart | null>;
  hostRef: React.RefObject<HTMLDivElement | null>;
  activeTool: string | null;
  clearTool: () => void;
  ready: boolean;
};

type Args = {
  state: ChartState;
  bars: Bars | null;
  digits: number;
  cellId: string;
  magnetOn: boolean;
  onAnnotationsChanged: () => void;
  onHoverIndex: (i: number | null) => void;
};

function hasBars(b: Bars | null): b is Bars {
  return Boolean(b && b.closes.length >= 2);
}

export function useChartEngine(args: Args): ChartEngine {
  const {
    state,
    bars,
    digits,
    cellId,
    magnetOn,
    onAnnotationsChanged,
    onHoverIndex,
  } = args;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<Highcharts.Chart | null>(null);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const live = useRef({ bars, state, magnetOn });
  const viewKeyRef = useRef<string | null>(null);
  // Read by the tooltip formatter on every hover, so precision is never stale.
  const fmtCtx = useRef<FormatCtx>({ digits });

  useEffect(() => {
    live.current = { bars, state, magnetOn };
  }, [bars, state, magnetOn]);

  useEffect(() => {
    fmtCtx.current.digits = digits;
  }, [digits]);

  const dataReady = hasBars(bars);

  // Create the chart once real bars exist.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || chartRef.current) return;
    const seed = live.current.bars;
    if (!hasBars(seed)) return;

    fmtCtx.current.digits = digits;
    const chart = Highcharts.stockChart(
      host,
      buildOptions(
        seed,
        live.current.state,
        cellId,
        fmtCtx.current,
        onHoverIndex
      )
    );
    chartRef.current = chart;

    // The built-in popup is composed unconditionally by annotations-advanced;
    // stubbing it keeps the un-themed light dialog from ever rendering.
    (
      chart as unknown as { navigationBindings?: { popup?: unknown } }
    ).navigationBindings!.popup = {
      showForm() {},
      closePopup() {},
      indicators: {},
      annotations: {},
    };

    // Open on the last ~220 bars with room after the newest candle.
    const ts = seed.dates.map(barTimestamp);
    const view = visibleWindow(ts);
    if (view) chart.xAxis[0].setExtremes(view.min, view.max, true, false);
    viewKeyRef.current = seriesKey(live.current.state);

    setReady(true);

    const ro = new ResizeObserver(() => chart.reflow());
    ro.observe(host);

    // Volume bars take their colour from the price bar they sit under.
    const offPaint = Highcharts.addEvent(chart, "redraw", () =>
      paintVolumeDirection(chart)
    );
    paintVolumeDirection(chart);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const target = (chart as any).navigationBindings;
    const offSelect = Highcharts.addEvent(
      target,
      "selectButton",
      (e: { button: HTMLElement }) => {
        setActiveTool(matchToolClass(e.button));
      }
    );
    const offDeselect = Highcharts.addEvent(target, "deselectButton", () =>
      setActiveTool(null)
    );

    const cleanupMagnet = installMagnet(
      chart,
      () => live.current.bars,
      () => live.current.magnetOn
    );
    const cleanupAnnotations = watchAnnotations(chart, onAnnotationsChanged);

    return () => {
      ro.disconnect();
      offPaint();
      offSelect();
      offDeselect();
      cleanupMagnet();
      cleanupAnnotations();
      chart.destroy();
      chartRef.current = null;
      viewKeyRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cellId, dataReady]);

  // Precision follows the instrument: rewrite every digit-bearing format.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready) return;
    const axis = chart.get(PRICE_AXIS_ID);
    if (axis && "update" in axis) {
      (axis as Highcharts.Axis).update(
        {
          labels: { format: priceLabelFormat(digits) },
          crosshair: { label: { format: priceLabelFormat(digits) } },
        } as Highcharts.YAxisOptions,
        false
      );
    }
    const price = chart.get("price");
    if (price instanceof Highcharts.Series) {
      price.update(
        {
          lastPrice: {
            enabled: true,
            label: {
              enabled: true,
              align: "right",
              x: -4,
              format: `{y:.${digits}f}`,
            },
          },
        } as unknown as Highcharts.SeriesOptionsType,
        false
      );
    }
    chart.redraw();
  }, [digits, ready]);

  // Add or drop the volume pane as the instrument or the toggle changes.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready || !bars) return;
    const want = wantsVolume(bars, state);
    const existing = chart.get("volume");
    const hasSeries = existing instanceof Highcharts.Series;
    if (want === hasSeries) return;

    if (want) {
      chart.addAxis(
        volumeAxisOptions() as Highcharts.YAxisOptions,
        false,
        false
      );
      chart.addSeries(
        volumeSeriesOptions(
          toSeriesArrays(bars).volume
        ) as unknown as Highcharts.SeriesOptionsType,
        false
      );
    } else {
      if (hasSeries) (existing as Highcharts.Series).remove(false);
      const axis = chart.get(VOLUME_AXIS_ID);
      if (axis && "remove" in axis) (axis as Highcharts.Axis).remove(false);
    }
    const priceAxis = chart.get(PRICE_AXIS_ID);
    if (priceAxis && "update" in priceAxis) {
      (priceAxis as Highcharts.Axis).update(
        { height: want ? "78%" : "100%" } as Highcharts.YAxisOptions,
        false
      );
    }
    chart.redraw();
  }, [bars, state, ready]);

  // Patch data in place when bars, chart type or the volume toggle change.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready || !hasBars(bars)) return;
    const { ohlc, line, volume } = toSeriesArrays(bars);
    const price = chart.get("price");
    if (price instanceof Highcharts.Series) {
      price.setData(
        (isLineType(effectiveType(state.chartType, bars))
          ? line
          : ohlc) as Highcharts.PointOptionsType[],
        false
      );
      price.update(
        { name: state.label } as Highcharts.SeriesOptionsType,
        false
      );
    }
    const vol = chart.get("volume");
    if (vol instanceof Highcharts.Series) {
      vol.setData(volume as unknown as Highcharts.PointOptionsType[], false);
    }
    const ts = bars.dates.map(barTimestamp);
    const key = seriesKey(state);
    const reset = viewKeyRef.current !== key;
    if (reset) viewKeyRef.current = key;
    applyXWindow(chart, ts, reset);
    chart.redraw();
  }, [
    bars,
    state.chartType,
    state.label,
    state.symbol,
    state.timeframe,
    ready,
  ]);

  // Chart type: a single price series, updated in place.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready) return;
    const price = chart.get("price");
    if (!(price instanceof Highcharts.Series)) return;
    const et = effectiveType(state.chartType, bars);
    price.update(
      {
        type: et === "hlc" ? "ohlc" : et,
      } as Highcharts.SeriesOptionsType,
      false
    );
    chart.redraw();
  }, [state.chartType, bars, ready]);

  // Scale mode: axis type on the axis, comparison on the series — never a
  // whole-chart update, which re-inits axes and orphans their tick labels.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready) return;
    const axis = chart.get(PRICE_AXIS_ID);
    if (axis && "update" in axis) {
      (axis as Highcharts.Axis).update(
        {
          type: state.scale.mode === "log" ? "logarithmic" : "linear",
          reversed: state.scale.invert,
        } as Highcharts.YAxisOptions,
        false
      );
    }
    const price = chart.get("price");
    if (price instanceof Highcharts.Series) {
      const compare =
        state.scale.mode === "percent" || state.scale.mode === "indexed100"
          ? "percent"
          : undefined;
      price.update(
        {
          compare,
          compareStart: state.scale.mode === "indexed100",
        } as unknown as Highcharts.SeriesOptionsType,
        false
      );
    }
    chart.redraw();
  }, [state.scale.mode, state.scale.invert, ready]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready) return;
    (
      chart.time as unknown as { update: (o: { timezone: string }) => void }
    ).update({ timezone: state.timezone });
    chart.redraw();
  }, [state.timezone, ready]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready) return;
    applyPosition(chart, state.position, digits);
  }, [state.position, ready, digits]);

  const clearTool = useCallback(() => {
    const chart = chartRef.current;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nav = (chart as any)?.navigationBindings;
    if (!nav) return;
    if (nav.currentUserDetails?.coll === "annotations") {
      chart?.removeAnnotation(nav.currentUserDetails);
    }
    nav.selectedButton = null;
    nav.selectedButtonElement = null;
    nav.nextEvent = false;
    nav.mouseMoveEvent = false;
    chart?.renderer.boxWrapper.removeClass("highcharts-draw-mode");
    setActiveTool(null);
  }, []);

  return { chartRef, hostRef, activeTool, clearTool, ready };
}

function matchToolClass(el: HTMLElement): string | null {
  let node: HTMLElement | null = el;
  while (node) {
    for (const cls of node.classList) {
      if (toolByClassName(cls)) return cls;
    }
    node = node.parentElement;
  }
  return null;
}

function seriesKey(state: ChartState): string {
  return `${state.symbol}|${state.timeframe}`;
}

function applyXWindow(
  chart: Highcharts.Chart,
  ts: number[],
  reset: boolean
): void {
  const axis = chart.xAxis[0];
  if (reset) {
    const view = visibleWindow(ts);
    if (view) axis.setExtremes(view.min, view.max, false, false);
    return;
  }
  const extremes = axis.getExtremes();
  const next = followLatest(ts, { min: extremes.min, max: extremes.max });
  if (next) axis.setExtremes(next.min, next.max, false, false);
}
