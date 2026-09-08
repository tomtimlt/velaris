/**
 * Chart state serialisation / restoration.
 *
 * Highcharts annotations are opaque JSON userOptions; indicator state is
 * rebuilt through manageIndicators so axes are recreated correctly.
 */
import Highcharts from "highcharts/highstock";
import type { ChartState } from "./types";
import { addIndicator } from "./indicatorActions";
import { indicatorByType } from "./indicatorCatalogue";

export type SavedChart = {
  v: 2;
  state: Omit<ChartState, "annotations">;
  annotations: unknown[];
  yAxes: unknown[];
};

type AnnotatedChart = Highcharts.Chart & {
  annotations?: unknown[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addAnnotation: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  removeAnnotation: any;
  yAxis: Array<{ options: unknown }>;
};

function asAnnotated(chart: Highcharts.Chart): AnnotatedChart {
  return chart as AnnotatedChart;
}

export function serializeChart(chart: Highcharts.Chart, state: ChartState): SavedChart {
  const ac = asAnnotated(chart);
  const annotations = ac.annotations?.map((a) => (a as { userOptions: unknown }).userOptions) ?? [];
  const yAxes = ac.yAxis.filter((a) => !((a.options as { id?: string }).id ?? "").includes("navigator")).map((a) => a.options);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { annotations: _ignored, ...stateWithoutAnnotations } = state;
  return {
    v: 2,
    state: stateWithoutAnnotations,
    annotations,
    yAxes,
  };
}

export function restoreChart(chart: Highcharts.Chart, saved: SavedChart): void {
  const ac = asAnnotated(chart);
  while ((ac.annotations?.length ?? 0) > 0) {
    ac.removeAnnotation((ac.annotations as unknown[])[0]);
  }
  for (const a of saved.annotations) {
    ac.addAnnotation(a, false);
  }

  for (const inst of saved.state.indicators) {
    const def = indicatorByType(inst.type);
    if (!def) continue;
    const seriesId = addIndicator(chart, def, inst.params);
    inst.seriesId = seriesId;
  }

  chart.redraw();
}

/** Opaque userOptions for every drawing currently on the chart. */
export function serializeAnnotations(chart: Highcharts.Chart): unknown[] {
  const ac = asAnnotated(chart);
  return ac.annotations?.map((a) => (a as { userOptions: unknown }).userOptions) ?? [];
}

/** Replace the chart's drawings with a saved set. */
export function restoreAnnotations(chart: Highcharts.Chart, saved: unknown[]): void {
  const ac = asAnnotated(chart);
  while ((ac.annotations?.length ?? 0) > 0) {
    ac.removeAnnotation((ac.annotations as unknown[])[0]);
  }
  for (const a of saved) ac.addAnnotation(a, false);
}

/**
 * Re-apply saved indicators to a freshly built chart.
 *
 * manageIndicators mints a new series id every time, so the caller must store
 * the ids this returns — a stale id makes the legend read another series.
 */
export function restoreIndicators(chart: Highcharts.Chart, indicators: ChartState["indicators"]): ChartState["indicators"] {
  return indicators.map((inst) => {
    const def = indicatorByType(inst.type);
    if (!def) return inst;
    const seriesId = addIndicator(chart, def, inst.params);
    if (!inst.visible) {
      const series = chart.get(seriesId);
      if (series && "setVisible" in series) (series as Highcharts.Series).setVisible(false, false);
    }
    return { ...inst, seriesId };
  });
}

export function watchAnnotations(chart: Highcharts.Chart, onChange: () => void): () => void {
  const ac = asAnnotated(chart);
  const add = ac.addAnnotation.bind(ac);
  const remove = ac.removeAnnotation.bind(ac);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ac.addAnnotation = (o: any, r?: boolean) => {
    const a = add(o, r);
    onChange();
    return a;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ac.removeAnnotation = (x: any) => {
    remove(x);
    onChange();
  };

  // Highcharts.Annotation is not exported as a value in the typed package.
  // We attach the afterUpdate listener via the global Highcharts namespace at runtime.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const H = Highcharts as any;
  const AnnotationClass = H.Annotation;
  const off = AnnotationClass
    ? H.addEvent(AnnotationClass, "afterUpdate", function (this: { chart: Highcharts.Chart }) {
        if (this.chart === chart) onChange();
      })
    : () => {};

  return () => {
    ac.addAnnotation = add;
    ac.removeAnnotation = remove;
    off();
  };
}
