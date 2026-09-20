/**
 * Highcharts options builder for one chart cell.
 *
 * Built from REAL bars: the volume series and its axis only exist when the
 * feed publishes volume, and price precision comes from the payload. Building
 * from a placeholder left a zero-height ghost axis behind and froze the price
 * format at two decimals, which is what made the axis read 0.93 / 0.95 / 0.98
 * on a four-decimal instrument.
 */
import type Highcharts from "highcharts/highstock";
import type { Bars, ChartState } from "./types";
import { compactNumber } from "@/components/macro/chart/format";
import { formatSigned } from "@/components/macro/utils";
import { barTimestamp } from "./barTime";

export type OhlcPoint = Highcharts.Point & {
  open?: number;
  high?: number;
  low?: number;
  close?: number;
};

/** Mutable box so the tooltip closure always formats with the live precision. */
export type FormatCtx = { digits: number };

export const PRICE_AXIS_ID = "yprice";
export const VOLUME_AXIS_ID = "yvolume";

/** Types plotted from a single close value rather than an OHLC tuple. */
export function isLineType(t: ChartState["chartType"]): boolean {
  return t === "line" || t === "area" || t === "baseline" || t === "column";
}

/**
 * Synthetic OHLC (O=H=L=C, `bars.candles === false`) renders as flat, zero-height
 * candles and fakes a range that never traded. Fall back to a line so the chart
 * shows the close honestly. Line-family types already draw from the close.
 */
export function effectiveType(
  t: ChartState["chartType"],
  bars: Bars | null
): ChartState["chartType"] {
  return bars && !bars.candles && !isLineType(t) ? "line" : t;
}

export function toSeriesArrays(view: Bars) {
  const ts = view.dates.map(barTimestamp);
  const ohlc = ts.map(
    (t, i) =>
      [t, view.opens[i], view.highs[i], view.lows[i], view.closes[i]] as [
        number,
        number,
        number,
        number,
        number,
      ]
  );
  const line = ts.map((t, i) => [t, view.closes[i]] as [number, number]);
  // Plain [x, y]: direction is painted after each redraw, because a per-point
  // className does not survive data grouping.
  const volume = ts.map((t, i) => [t, view.volumes[i]] as [number, number]);
  return { ts, ohlc, line, volume };
}

/** Whether this payload and state warrant a volume pane at all. */
export function wantsVolume(view: Bars | null, state: ChartState): boolean {
  return Boolean(view?.volume && state.showVolume);
}

export function priceLabelFormat(digits: number): string {
  return `{value:.${digits}f}`;
}

const VOLUME_LABEL_FORMAT =
  "{#if value ge 1000000}{(divide value 1000000):.1f}M{else}{value}{/if}";
const VOLUME_CROSSHAIR_FORMAT =
  "{#if value ge 1000000}{(divide value 1000000):.2f} M{else}{value}{/if}";

function crosshair(labelFormat: string) {
  return {
    enabled: true,
    snap: false,
    className: "hcx-cross",
    label: { enabled: true, format: labelFormat },
  };
}

export function priceAxisOptions(
  digits: number,
  hasVolume: boolean
): Record<string, unknown> {
  return {
    id: PRICE_AXIS_ID,
    opposite: true,
    top: "0%",
    height: hasVolume ? "78%" : "100%",
    title: { text: "" },
    labels: { format: priceLabelFormat(digits) },
    crosshair: crosshair(priceLabelFormat(digits)),
    resize: { enabled: true },
  };
}

export function volumeAxisOptions(): Record<string, unknown> {
  return {
    id: VOLUME_AXIS_ID,
    opposite: true,
    top: "80%",
    height: "20%",
    offset: 0,
    title: { text: "" },
    maxPadding: 0.05,
    tickAmount: 2,
    labels: { format: VOLUME_LABEL_FORMAT },
    crosshair: crosshair(VOLUME_CROSSHAIR_FORMAT),
  };
}

export function volumeSeriesOptions(data: unknown[]): Record<string, unknown> {
  return {
    id: "volume",
    type: "column",
    name: "Volume",
    yAxis: VOLUME_AXIS_ID,
    data,
    showInLegend: false,
    enableMouseTracking: false,
    colorIndex: 7,
    dataGrouping: { enabled: false, approximation: "sum" },
  };
}

export function priceSeriesOptions(
  view: Bars,
  state: ChartState,
  digits: number,
  hover: (index: number | null) => void
): Record<string, unknown> {
  const { ohlc, line } = toSeriesArrays(view);
  const et = effectiveType(state.chartType, view);
  const options: Record<string, unknown> = {
    id: "price",
    type: et === "hlc" ? "ohlc" : et,
    name: state.label,
    yAxis: PRICE_AXIS_ID,
    data: isLineType(et) ? line : ohlc,
    colorIndex: 0,
    lastPrice: {
      enabled: true,
      label: {
        enabled: true,
        align: "right",
        x: -4,
        format: `{y:.${digits}f}`,
      },
    },
    dataGrouping: { enabled: false },
    point: {
      events: {
        mouseOver: function (this: Highcharts.Point) {
          if (this.series.options.id === "price") hover(this.index);
        },
      },
    },
  };
  if (et === "area") options.fillOpacity = 0.16;
  return options;
}

export function buildOptions(
  view: Bars,
  state: ChartState,
  cellId: string,
  ctx: FormatCtx,
  hover: (index: number | null) => void
): Highcharts.Options {
  const { volume } = toSeriesArrays(view);
  const hasVolume = wantsVolume(view, state);

  const series: Record<string, unknown>[] = [
    priceSeriesOptions(view, state, ctx.digits, hover),
  ];
  if (hasVolume) series.push(volumeSeriesOptions(volume));

  const yAxis: Record<string, unknown>[] = [
    priceAxisOptions(ctx.digits, hasVolume),
  ];
  if (hasVolume) yAxis.push(volumeAxisOptions());

  return {
    chart: {
      styledMode: true,
      className: "highcharts-dark hcx",
      backgroundColor: "transparent",
      height: undefined,
      panning: { enabled: true, type: "x" },
      zooming: { mouseWheel: { enabled: true, type: "x" } },
      events: { mouseOut: () => hover(null) },
    },
    credits: { enabled: false },
    title: { text: "" },
    accessibility: { screenReaderSection: { enabled: false } },
    legend: { enabled: false },
    exporting: { enabled: false, fallbackToExportServer: false },
    xAxis: {
      type: "datetime",
      ordinal: true,
      crosshair: { enabled: true, className: "hcx-cross" },
    },
    yAxis,
    rangeSelector: { enabled: false },
    navigator: {
      enabled: true,
      height: 38,
      margin: 4,
      xAxis: { labels: { enabled: false } },
    },
    scrollbar: { enabled: false },
    stockTools: { gui: { enabled: false } },
    navigation: {
      bindingsClassName: `hcx-bindings-${cellId}`,
      annotationsOptions: { className: "hcx-ann" },
    },
    tooltip: {
      shape: "square",
      split: false,
      shared: true,
      headerShape: "callout",
      fixed: { x: true, y: true },
      useHTML: true,
      backgroundColor: "transparent",
      borderWidth: 0,
      padding: 0,
      formatter: function (this: unknown) {
        const d = ctx.digits;
        const fmt = (v: number) => v.toFixed(d);
        const context = this as {
          points?: Array<{
            point: OhlcPoint;
            series: Highcharts.Series;
            y?: number | null;
          }>;
        };
        const pts = context.points ?? [];
        const price = pts.find(p => p.series.options.id === "price");
        if (!price) return "";
        const o = price.point.open ?? price.point.close ?? 0;
        const h = price.point.high ?? price.point.close ?? 0;
        const l = price.point.low ?? price.point.close ?? 0;
        const cl = price.point.close ?? 0;
        const up = cl >= o;
        const cls = up ? "hcx-up" : "hcx-down";
        const chg = cl - o;
        const pct = o !== 0 ? (chg / o) * 100 : 0;
        const vol = pts.find(p => p.series.options.id === "volume");
        // chart.time honours the selected timezone; Highcharts.dateFormat does not.
        // Daily bars are calendar dates — hide the dummy noon timestamp.
        const daily = !view.dates.some(d => d.includes("T"));
        const stamp = price.series.chart.time.dateFormat(
          daily ? "%e %b %Y" : "%e %b %Y %H:%M",
          price.point.x
        );
        return [
          '<div class="hcx-tt">',
          `<span class="hcx-tt-head">${stamp}</span>`,
          `<div class="hcx-tt-grid">`,
          `<span>O</span><span class="${cls}">${fmt(o)}</span>`,
          `<span>H</span><span class="hcx-up">${fmt(h)}</span>`,
          `<span>L</span><span class="hcx-down">${fmt(l)}</span>`,
          `<span>C</span><span class="${cls}">${fmt(cl)}</span>`,
          `<span>&#916;</span><span class="${cls}">${formatSigned(chg, d)} (${formatSigned(pct, 2)}%)</span>`,
          vol
            ? `<span>V</span><span class="hcx-vol">${compactNumber(vol.y ?? 0)}</span>`
            : "",
          `</div>`,
          "</div>",
        ].join("");
      },
    },
    plotOptions: {
      series: {
        animation: false,
        crisp: false,
        dataGrouping: { enabled: false },
      },
      candlestick: { lineWidth: 1 },
      ohlc: { lineWidth: 1 },
    },
    series: series as unknown as Highcharts.SeriesOptionsType[],
    time: { timezone: state.timezone },
  } as unknown as Highcharts.Options;
}

/**
 * Colour each volume bar by the direction of its price bar.
 *
 * Per-point `className` cannot survive data grouping: the grouped point is
 * rebuilt from the numeric approximation and every extra key is dropped, which
 * left every bar on `highcharts-color-7` (one flat red). Painting after each
 * redraw reads the price series' own grouped points, so it stays correct at
 * every zoom level.
 */
export function paintVolumeDirection(chart: Highcharts.Chart): void {
  const price = chart.get("price");
  const volume = chart.get("volume");
  if (!price || !volume || !("points" in price) || !("points" in volume))
    return;
  const direction = new Map<number, boolean>();
  for (const p of (price as Highcharts.Series).points) {
    const point = p as OhlcPoint;
    const open = point.open ?? point.close ?? 0;
    const close = point.close ?? point.y ?? 0;
    direction.set(point.x, close >= open);
  }
  for (const p of (volume as Highcharts.Series).points) {
    const el = p.graphic?.element;
    if (!el) continue;
    const up = direction.get(p.x);
    el.classList.toggle("highcharts-point-up", up === true);
    el.classList.toggle("highcharts-point-down", up === false);
  }
}
