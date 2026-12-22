// 考試：60 家模擬公司。輸出 docs/成績單.json，網頁和 README 的數字都從這裡來。
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { makeExam, EXAM_KINDS } from '../sim/exam.mjs';
import { scan } from '../site/engine/scan.js';
import { toHalf } from '../site/engine/normalize.js';

const first = process.argv.includes('--first'), base = process.argv.includes('--fresh') ? 5000 : 0;
const K = Object.fromEntries(Object.keys(EXAM_KINDS).map((k) => [k, { name: EXAM_KINDS[k], n: 0, hold: 0, check: 0, excel: 0, books: 0, sheet: 0 }]));
const T = { companies: 60, runRows: 0, clean: 0, falseHold: 0, falseCheck: 0, excelFalse: 0, sheetFalse: 0, booksFalse: 0 };
for (let s = 1; s <= T.companies; s++) {
  const { history, run } = makeExam(base + s);
  const r = scan(history, run);
  const hit = new Map(); for (const a of r.alerts) if (!hit.has(a.row) || a.level === 'hold') hit.set(a.row, a.level);
  // 對照組 1：Excel「廠商＋單號＋金額完全一樣」。對照組 2：會計軟體常見的「同廠商編號＋同單號」
  const ex = new Set(), bk = new Set(), va = new Map(); const t = (x) => toHalf(x).trim();
  // 對照組 3：網路上免費 Excel 檢查表的規則：同廠商同單號，或同廠商同金額 21 天內
  for (const x of [...r.rows].sort((a, b) => (a.kind === b.kind ? a.payDate - b.payDate : a.kind === 'history' ? -1 : 1))) {
    const e = [x.vendor, t(x.inv), x.amount].join('|'), b = t(x.inv) ? x.vendorId + '|' + t(x.inv) : null;
    if (x.kind === 'run') {
      T.runRows++; const lv = hit.get(x.i), he = ex.has(e), hb = b && bk.has(b), last = va.get(x.vendor + '|' + x.amount), hs = hb || (last !== undefined && x.payDate - last <= 21);
      if (x.truth) { const k = K[x.truth]; k.n++; if (lv) k[lv]++; if (he) k.excel++; if (hb) k.books++; if (hs) k.sheet++; }
      else { T.clean++; if (lv === 'hold') T.falseHold++; if (lv === 'check') T.falseCheck++; if (he) T.excelFalse++; if (hb) T.booksFalse++; if (hs) T.sheetFalse++; }
    }
    ex.add(e); if (b) bk.add(b); va.set(x.vendor + '|' + x.amount, x.payDate);
  }
}
const sum = (f) => Object.values(K).reduce((s, k) => s + f(k), 0);
T.errors = sum((k) => k.n); T.hold = sum((k) => k.hold); T.check = sum((k) => k.check); T.excel = sum((k) => k.excel); T.books = sum((k) => k.books); T.sheet = sum((k) => k.sheet);
const pc = (a, b) => Math.round((a / b) * 1000) / 10;
T.recall = pc(T.hold + T.check, T.errors); T.recallHold = pc(T.hold, T.errors); T.excelRecall = pc(T.excel, T.errors); T.booksRecall = pc(T.books, T.errors);
T.sheetRecall = pc(T.sheet, T.errors); T.sheetFalsePer1000 = Math.round((T.sheetFalse / T.clean) * 10000) / 10; T.precisionHold = pc(T.hold, T.hold + T.falseHold); T.falsePer1000 = Math.round(((T.falseHold + T.falseCheck) / T.clean) * 10000) / 10;
console.log(T); console.table(Object.fromEntries(Object.entries(K).map(([k, v]) => [k, { n: v.n, hold: v.hold, check: v.check, excel: v.excel, books: v.books, sheet: v.sheet }])));
const res = { note: '模擬資料。出題的人和寫程式的人是同一個 AI，真實公司的成績可能比較差。', total: T, kinds: K };
mkdirSync('docs', { recursive: true });
const save = (f) => writeFileSync(f, JSON.stringify(res, null, 1) + '\n');
if (first && !existsSync('docs/成績_第一次考.json')) save('docs/成績_第一次考.json');
else if (process.argv.includes('--fresh')) save('docs/成績_重新出題.json');
if (process.argv.includes('--save')) save('docs/成績_現在.json');
