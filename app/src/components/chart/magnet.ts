/**
 * OHLC magnet for drawing tools.
 *
 * Highcharts Stock has no built-in magnet mode. NavigationBindings#getCoords
 * returns [xCoord, yCoord]; wrapping it lets us snap the y value to the
 * nearest open/high/low/close of the bar closest to the pointer.
 */
import type Highcharts from "highcharts/highstock";
import type { Bars } from "./types";
import { barTimestamp } from "./barTime";

type NavBindings = {
  getCoords: (
    e: PointerEvent
  ) => [{ axis: unknown; value: number }, { axis: unknown; value: number }];
};

export function nearestOhlc(
  bars: Bars,
  xValue: number,
  yValue: number
): number {
  const ts = bars.dates.map(barTimestamp);
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < ts.length; i++) {
    const d = Math.abs(ts[i] - xValue);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  const values = [
    bars.opens[bestIdx],
    bars.highs[bestIdx],
    bars.lows[bestIdx],
    bars.closes[bestIdx],
  ];
  let nearest = values[0];
  let min = Infinity;
  for (const v of values) {
    const d = Math.abs(v - yValue);
    if (d < min) {
      min = d;
      nearest = v;
    }
  }
  return nearest;
}

export function installMagnet(
  chart: Highcharts.Chart,
  getBars: () => Bars | null,
  isOn: () => boolean
): () => void {
  const nb = (chart as unknown as { navigationBindings: NavBindings })
    .navigationBindings;
  if (!nb) return () => {};
  const original = nb.getCoords.bind(nb);
  nb.getCoords = (e: PointerEvent) => {
    const [x, y] = original(e);
    if (!isOn() || !x || !y) return [x, y];
    const bars = getBars();
    if (!bars) return [x, y];
    const snapped = nearestOhlc(bars, x.value, y.value);
    return [x, { ...y, value: snapped }];
  };
  return () => {
    nb.getCoords = original;
  };
}
