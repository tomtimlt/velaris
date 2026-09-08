import { mean } from "../stats/basic";

export function sampleCovariance(returns: number[][]): number[][] {
  const n = returns.length;
  const t = returns[0]?.length ?? 0;
  const mu = returns.map(mean);
  const cov = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  if (t < 2) return cov;
  const denom = t - 1;
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let s = 0;
      for (let k = 0; k < t; k++) s += (returns[i][k] - mu[i]) * (returns[j][k] - mu[j]);
      cov[i][j] = s / denom;
      cov[j][i] = cov[i][j];
    }
  }
  return cov;
}

export function correlationFromCov(cov: number[][]): number[][] {
  const n = cov.length;
  const out = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    const si = Math.sqrt(Math.max(cov[i][i], 0));
    for (let j = 0; j < n; j++) {
      const sj = Math.sqrt(Math.max(cov[j][j], 0));
      out[i][j] = si === 0 || sj === 0 ? (i === j ? 1 : 0) : cov[i][j] / (si * sj);
      if (i === j) out[i][j] = 1;
    }
  }
  return out;
}

/**
 * Shrink sample covariance toward a constant-correlation target.
 * `delta` = 1 is pure target; 0 is the sample matrix.
 */
export function shrinkTowardConstCorr(cov: number[][], delta = 0.3): number[][] {
  const n = cov.length;
  const corr = correlationFromCov(cov);
  let rho = 0;
  let m = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      rho += corr[i][j];
      m += 1;
    }
  }
  const rhoBar = m === 0 ? 0 : rho / m;
  const sig = cov.map((row, i) => Math.sqrt(Math.max(row[i], 0)));
  const target = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? cov[i][i] : rhoBar * sig[i] * sig[j])),
  );
  return cov.map((row, i) => row.map((v, j) => (1 - delta) * v + delta * target[i][j]));
}
