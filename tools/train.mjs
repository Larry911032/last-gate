// 訓練比對模型。只用 sim/company.mjs 產生的模擬資料；考試用的是另一支產生器（sim/exam.mjs）。
import { writeFileSync } from 'node:fs';
import { rng } from '../sim/rng.mjs';
import { makeCompany } from '../sim/company.mjs';
import { makeCtx, candidatePairs, pairFeatures, DEFAULT_PACK } from '../site/engine/scan.js';
import { sigmoid } from '../site/engine/model.js';

const X = [], Y = [], W = [];
for (let seed = 1; seed <= 200; seed++) {
  const { history, run } = makeCompany(seed, { vendors: 40 + (seed % 5) * 20, errors: 28, contracts: seed % 4, dirty: seed % 4 !== 0 });
  const rows = [...history.map((r) => ({ ...r, kind: 'history' })), ...run.map((r) => ({ ...r, kind: 'run' }))];
  const ctx = makeCtx(rows, DEFAULT_PACK);
  const R = rng(seed * 7), all = candidatePairs(rows, ctx, () => true), keep = 2500 / all.length;
  for (const [a, b] of all) {
    if (a.truth === 'settled' || b.truth === 'settled') continue;
    const y = a.bill === b.bill ? 1 : 0;
    if (!y && !R.p(keep)) continue; // 隨機抽，才不會只學到某一類
    X.push(pairFeatures(a, b, ctx).f); Y.push(y);
  }
}
const pos = Y.reduce((s, y) => s + y, 0);
for (const y of Y) W.push(y ? 4 : 1);
const names = Object.keys(X[0]);
// 牛頓法：18 個特徵，十幾步就收斂
const D = names.length + 1, L2 = 1;
let th = new Float64Array(D);
for (let it = 0; it < 25; it++) {
  const H = Array.from({ length: D }, () => new Float64Array(D)), g = new Float64Array(D), m = new Float64Array(D);
  for (let i = 0; i < X.length; i++) {
    m[0] = 1; for (let j = 1; j < D; j++) m[j] = X[i][names[j - 1]];
    let z = 0; for (let j = 0; j < D; j++) z += th[j] * m[j];
    const p = sigmoid(z), e = (p - Y[i]) * W[i], h = Math.max(1e-6, p * (1 - p)) * W[i];
    for (let j = 0; j < D; j++) if (m[j]) { g[j] += e * m[j]; for (let k = 0; k <= j; k++) if (m[k]) H[j][k] += h * m[j] * m[k]; }
  }
  for (let j = 0; j < D; j++) { for (let k = j + 1; k < D; k++) H[j][k] = H[k][j]; if (j) { g[j] += L2 * th[j]; H[j][j] += L2; } }
  const step = solve(H, g); let mx = 0;
  for (let j = 0; j < D; j++) { const d = Math.max(-2, Math.min(2, step[j])); th[j] -= d; mx = Math.max(mx, Math.abs(d)); }
  if (mx < 1e-5) break;
}
function solve(A, y) {
  const n = y.length, a = A.map((r, i) => [...r, y[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    [a[i], a[p]] = [a[p], a[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const f = a[r][i] / a[i][i]; if (f) for (let c = i; c <= n; c++) a[r][c] -= f * a[i][c]; }
  }
  return a.map((r, i) => r[n] / r[i]);
}
const b = th[0], w = [...th].slice(1);
const out = Object.fromEntries([['bias', b], ...names.map((n, j) => [n, w[j]])].map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
writeFileSync(new URL('../site/engine/weights.js', import.meta.url), `// 由 tools/train.mjs 產生，請勿手改。訓練對數 ${X.length}，其中真的重複 ${pos}。\nexport const WEIGHTS = ${JSON.stringify(out, null, 2)};\n`);
console.log({ pairs: X.length, pos }); console.log(out);
