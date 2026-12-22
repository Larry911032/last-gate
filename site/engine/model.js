// 小型機器學習模型（邏輯迴歸）。每一項特徵加多少分都看得到，不是黑盒子。
// 權重由 tools/train.mjs 用模擬資料訓練，不要手改。
import { WEIGHTS } from './weights.js';
export const sigmoid = (z) => 1 / (1 + Math.exp(-z));
export function predict(f, w = WEIGHTS) {
  let z = w.bias;
  for (const k in f) z += (w[k] || 0) * f[k];
  return sigmoid(z);
}
export function contributions(f, w = WEIGHTS) {
  return Object.entries(f).filter(([, v]) => v).map(([k, v]) => ({ k, v, add: (w[k] || 0) * v })).sort((a, b) => Math.abs(b.add) - Math.abs(a.add));
}
