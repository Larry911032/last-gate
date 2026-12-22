// 固定種子的亂數：同一個種子永遠產生同一份資料，別人可以重跑驗證。
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const r = {
    f: next, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), p: (x) => next() < x,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    norm: () => Math.sqrt(-2 * Math.log(next() || 1e-9)) * Math.cos(2 * Math.PI * next()),
    digits: (n) => Array.from({ length: n }, () => Math.floor(next() * 10)).join(''),
    letters: (n) => Array.from({ length: n }, () => 'ABCDEFGHJKMNPRSTUVWXYZ'[Math.floor(next() * 22)]).join(''),
    shuffle: (arr) => { const x = [...arr]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; },
  };
  return r;
}
