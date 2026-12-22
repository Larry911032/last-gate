// 用真實企業付款資料考系統。
// 資料：美國西岸一家電力公司某部門 2010 年的付款紀錄（Nigrini 2012，收錄在 R 套件 benford.analysis）。
// 原始資料是 GPL-3 套件的一部分，所以不放進這個 repo。用法見 docs/真實資料測試.md。
import { readFileSync, writeFileSync } from 'node:fs';
import { parseAmount, parseDate, normInv } from '../site/engine/normalize.js';
import { scan } from '../site/engine/scan.js';
import { rng } from '../sim/rng.mjs';

const L = readFileSync(process.argv[2], 'utf8').trim().split('\n').slice(1).map((l) => {
  const p = l.split(','); return { vendorId: p[0], vendor: p[0], inv: p[2], payDate: parseDate(p[1]), invDate: null, amount: parseAmount(p[3]), memo: '', acct: '', taxId: '', ref: null };
});
const out = { rows: L.length, vendors: new Set(L.map((r) => r.vendor)).size, totalUSD: Math.round(L.reduce((s, r) => s + r.amount, 0) / 100) };

// A. 整年健檢
const a = scan(L, []);
const dup = a.alerts.filter((x) => x.type === 'dup' && x.level === 'hold');
const same = dup.filter((x) => x.rel === 'exact' && a.rows[x.row].amount === a.rows[x.other].amount && a.rows[x.row].vendor === a.rows[x.other].vendor);
const near = dup.filter((x) => x.rel !== 'exact');
const usd = (l) => Math.round(l.reduce((s, x) => s + x.atRisk, 0) / 100);
out.audit = { seconds: Math.round(a.stats.ms / 100) / 10, hold: dup.length, holdUSD: usd(dup), exact: same.length, exactUSD: usd(same), nearMiss: near.length, nearMissUSD: usd(near), check: a.stats.check, cards: a.stats.cards };

// B. 公司自己後來沖銷掉的：同廠商同單號，兩正一負。拿掉負數，看系統抓不抓得到。
const g = new Map(); for (const r of L) { const k = r.vendor + '|' + normInv(r.inv) + '|' + Math.abs(r.amount); (g.get(k) ?? g.set(k, []).get(k)).push(r); }
const fixed = [...g.values()].filter((l) => l.filter((r) => r.amount > 0).length === 2 && l.filter((r) => r.amount < 0).length === 1 && normInv(l[0].inv).length >= 3);
const pos = L.filter((r) => r.amount > 0), c = scan(pos, []), late = new Set(c.alerts.filter((x) => x.type === 'dup').flatMap((x) => [x.row, x.other]));
const idx = new Map(pos.map((r, i) => [r, i]));
out.selfCorrected = { n: fixed.length, caught: fixed.filter((l) => l.some((r) => r.amount > 0 && late.has(idx.get(r)))).length };

// C. 每週付款：最後五週各當一次「這次要付的」，看平常會跳幾個提醒
const last = L.reduce((m, r) => Math.max(m, r.payDate), 0); const weeks = [];
for (let w = 5; w >= 1; w--) { const hi = last - (w - 1) * 7, lo = hi - 7; const h = L.filter((r) => r.payDate <= lo), n = L.filter((r) => r.payDate > lo && r.payDate <= hi); if (n.length < 100) continue; const r = scan(h, n); weeks.push({ payments: n.length, hold: r.stats.hold, check: r.stats.check, cards: r.stats.cards, seconds: Math.round(r.stats.ms / 100) / 10 }); }
out.weekly = weeks;

// D. 在真資料裡偷塞 600 筆改過單號的重複付款
const R = rng(20261223), lo = last - 7, hist = L.filter((r) => r.payDate <= lo), week = L.filter((r) => r.payDate > lo);
const src = hist.filter((r) => r.amount >= 10000 && normInv(r.inv).length >= 5 && /\d{4}/.test(r.inv) && r.payDate > lo - 90 && !/E\+/.test(r.inv));
const how = {
  '一模一樣': (s) => s, '後面多字母': (s) => s + R.pick(['A', 'R', '-1']), 'O 和 0 看錯': (s) => (/[01]/.test(s) ? s.replace(/0/, 'O').replace(/1/, 'I') : null),
  '兩碼對調': (s) => { for (let i = s.length - 2; i > 1; i--) if (/\d\d/.test(s.slice(i, i + 2)) && s[i] !== s[i + 1]) return s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2); return null; },
  '少一碼': (s) => (s.length > 6 ? s.slice(0, 3) + s.slice(4) : null), '加了符號': (s) => s.slice(0, 3) + '-' + s.slice(3),
};
const inj = [], used = new Set();
for (const [k, f] of Object.entries(how)) for (let n = 0; n < 100;) { const s = R.pick(src); if (used.has(s)) continue; const v = f(s.inv); if (!v) continue; used.add(s); inj.push({ ...s, inv: v, payDate: last, planted: k }); n++; }
const d = scan(hist, [...week, ...inj]), lv = new Map(); for (const x of d.alerts) if (!lv.has(x.row) || x.level === 'hold') lv.set(x.row, x.level);
out.planted = {}; for (const r of d.rows) if (r.planted) { const o = (out.planted[r.planted] ??= { n: 0, hold: 0, check: 0 }); o.n++; const z = lv.get(r.i); if (z) o[z]++; }
const P = Object.values(out.planted); out.plantedTotal = { n: 600, caught: P.reduce((s, x) => s + x.hold + x.check, 0), hold: P.reduce((s, x) => s + x.hold, 0) };
console.log(JSON.stringify(out, null, 1));
writeFileSync('docs/成績_真實資料.json', JSON.stringify(out, null, 1) + '\n');
