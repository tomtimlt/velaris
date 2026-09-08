/**
 * Hierarchical risk parity. Local Kruskal single-linkage — do not call
 * backboneEdges (that helper is a maximum spanning forest over |weight|).
 *
 * Distance d_ij = √(½(1−ρ)) → leaf order → recursive bisection by
 * inverse-variance of each cluster.
 */
import { correlationFromCov } from "./covariance";

export type Merge = { a: number; b: number; dist: number };

export function singleLinkage(distance: number[][]): Merge[] {
  const n = distance.length;
  const edges: Merge[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      edges.push({ a: i, b: j, dist: distance[i][j] });
    }
  }
  edges.sort((x, y) => x.dist - y.dist || x.a - y.a || x.b - y.b);
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const merges: Merge[] = [];
  for (const e of edges) {
    const ra = find(e.a);
    const rb = find(e.b);
    if (ra === rb) continue;
    parent[rb] = ra;
    merges.push(e);
    if (merges.length === n - 1) break;
  }
  return merges;
}

function leafOrder(n: number, merges: Merge[]): number[] {
  const members: number[][] = Array.from({ length: n }, (_, i) => [i]);
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (const m of merges) {
    const ra = find(m.a);
    const rb = find(m.b);
    if (ra === rb) continue;
    members[ra] = [...members[ra], ...members[rb]];
    members[rb] = [];
    parent[rb] = ra;
  }
  const root = n === 0 ? 0 : find(0);
  return members[root] ?? Array.from({ length: n }, (_, i) => i);
}

function clusterVar(idxs: number[], cov: number[][]): number {
  const inv = idxs.map((i) => (cov[i][i] > 0 ? 1 / cov[i][i] : 0));
  const s = inv.reduce((a, b) => a + b, 0) || 1;
  const w = inv.map((v) => v / s);
  let v = 0;
  for (let a = 0; a < idxs.length; a++) {
    for (let b = 0; b < idxs.length; b++) {
      v += w[a] * w[b] * cov[idxs[a]][idxs[b]];
    }
  }
  return v;
}

function bisect(order: number[], cov: number[][]): number[] {
  if (order.length <= 1) return [1];
  const mid = Math.floor(order.length / 2);
  const left = order.slice(0, mid);
  const right = order.slice(mid);
  const wL = bisect(left, cov);
  const wR = bisect(right, cov);
  const vL = clusterVar(left, cov);
  const vR = clusterVar(right, cov);
  const ivL = vL > 0 ? 1 / vL : 1;
  const ivR = vR > 0 ? 1 / vR : 1;
  const a = ivL / (ivL + ivR);
  return [...wL.map((w) => w * a), ...wR.map((w) => w * (1 - a))];
}

export function hrpWeights(cov: number[][]): number[] {
  const n = cov.length;
  if (n === 0) return [];
  if (n === 1) return [1];
  const corr = correlationFromCov(cov);
  const dist = corr.map((row, i) =>
    row.map((rho, j) => (i === j ? 0 : Math.sqrt(Math.max(0, 0.5 * (1 - rho))))),
  );
  const order = leafOrder(n, singleLinkage(dist));
  const w = bisect(order, cov);
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < order.length; i++) out[order[i]] = w[i];
  const s = out.reduce((a, b) => a + b, 0) || 1;
  const clipped = out.map((v) => Math.max(v, 1e-9) / s);
  const z = clipped.reduce((a, b) => a + b, 0) || 1;
  return clipped.map((v) => v / z);
}
