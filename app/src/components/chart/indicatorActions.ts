/**
 * Highcharts indicator lifecycle via navigationBindings.utils.manageIndicators.
 *
 * This is the supported API: it creates the indicator series, any required
 * y-axis, and resizes panes correctly. Calling chart.addSeries directly would
 * miss all of that.
 */
import type Highcharts from "highcharts/highstock";
import type { IndicatorInstance } from "./types";
import type { IndicatorDef } from "./indicatorCatalogue";

type NavBindings = {
  utils: {
    manageIndicators: (opts: {
      actionType: "add" | "edit" | "remove";
      linkedTo?: string;
      type?: string;
      fields?: Record<string, string>;
      seriesId?: string;
    }) => void;
  };
};

function toFields(params: Record<string, number | string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    out[k] = String(v);
  }
  return out;
}

function getNav(chart: Highcharts.Chart): NavBindings {
  return (chart as unknown as { navigationBindings: NavBindings }).navigationBindings;
}

export function addIndicator(
  chart: Highcharts.Chart,
  def: IndicatorDef,
  params: Record<string, number | string>,
): string {
  const nb = getNav(chart);
  // The navigator is appended last in chart.series, so "the last series" is
  // never the indicator. Diff the ids instead.
  const before = new Set(chart.series.map((s) => s.options.id));
  nb.utils.manageIndicators.call(nb, {
    actionType: "add",
    linkedTo: "price",
    type: def.type,
    fields: toFields(params),
  });
  chart.redraw();
  const added = chart.series.find((s) => !before.has(s.options.id) && s.type === def.type);
  return added?.options.id ?? `ind-${Date.now()}`;
}

export function editIndicator(
  chart: Highcharts.Chart,
  seriesId: string,
  def: IndicatorDef,
  params: Record<string, number | string>,
) {
  const nb = getNav(chart);
  nb.utils.manageIndicators.call(nb, {
    actionType: "edit",
    linkedTo: "price",
    type: def.type,
    fields: toFields(params),
    seriesId,
  });
  chart.redraw();
}

export function removeIndicator(chart: Highcharts.Chart, seriesId: string) {
  const nb = getNav(chart);
  nb.utils.manageIndicators.call(nb, {
    actionType: "remove",
    seriesId,
  });
  chart.redraw();
}

export function buildIndicatorInstance(def: IndicatorDef): IndicatorInstance {
  const params: Record<string, number | string> = {};
  for (const p of def.params) {
    params[p.key] = p.default;
  }
  return {
    uid: `${def.type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type: def.type,
    params,
    visible: true,
    seriesId: "",
  };
}
