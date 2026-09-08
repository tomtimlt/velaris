/**
 * Hurst exponent via rescaled range (R/S). White noise / RW increments ≈ 0.5.
 */
import { olsSimple } from "./regression";

function rs(window: number[]): number {
  const n = window.length;
  if (n < 2) return 0;
  let s = 0;
  for (const x of window) s += x;
  const m = s / n;
  let cum = 0;
  let max = 0;
  let min = 0;
  let ss = 0;
  for (const x of window) {
    const a = x - m;
    cum += a;
    if (cum > max) max = cum;
    if (cum < min) min = cum;
    ss += a * a;
  }
  const sigma = Math.sqrt(ss / n);
  if (sigma === 0) return 0;
  return (max - min) / sigma;
}

export function hurstRs(xs: number[]): number {
  const n = xs.length;
  if (n < 32) return 0.5;
  const sizes: number[] = [];
  for (let w = 8; w <= Math.floor(n / 4); w *= 2) sizes.push(w);
  if (sizes.length < 2) return 0.5;
  const logN: number[] = [];
  const logRs: number[] = [];
  for (const w of sizes) {
    const chunks = Math.floor(n / w);
    if (chunks < 1) continue;
    let acc = 0;
    for (let c = 0; c < chunks; c++) acc += rs(xs.slice(c * w, (c + 1) * w));
    const avg = acc / chunks;
    if (avg <= 0) continue;
    logN.push(Math.log(w));
    logRs.push(Math.log(avg));
  }
  if (logN.length < 2) return 0.5;
  return olsSimple(logRs, logN).coefficients[1];
}
