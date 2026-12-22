import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as N from '../site/engine/normalize.js';
import { scan, OLD_PACK, DEFAULT_PACK } from '../site/engine/scan.js';
import { makeCompany } from '../sim/company.mjs';
import { makeExam } from '../sim/exam.mjs';

const row = (o) => ({ vendor: '河晟精密有限公司', vendorId: '', taxId: '', inv: 'AB-12345678', invDate: 20000, payDate: 20030, amount: 1234500, ref: null, cur: 'TWD', acct: '990-1112223334', memo: '', ...o });
const types = (h, r, o) => scan(h, r, o).alerts.map((a) => a.type + ':' + a.level);

test('金額：各種寫法都變成整數「分」', () => {
  for (const [s, v] of [['NT$1,234.5', 123450], ['(200)', -20000], ['１，０００', 100000], ['-5', -500], ['500-', -50000], ['1,000元', 100000], [12.345, 1235], [0.1 + 0.2, 30]]) assert.equal(N.parseAmount(s), v, String(s));
  for (const s of ['', null, 'abc', '1.2.3', '12a', NaN, Infinity]) assert.equal(N.parseAmount(s), null, String(s));
});
test('日期：西元、民國、Excel 序號是同一天；不存在的日期不收', () => {
  const d = N.parseDate('2026-12-23');
  for (const s of ['2026/12/23', '115/12/23', '民國115年12月23日', '1151223', '20261223', '12/23/2026', 46379, '46379']) assert.equal(N.parseDate(s), d, String(s));
  assert.equal(N.parseDate('23/12/2026', { dmy: true }), d);
  for (const s of ['2026-02-30', '2026-13-01', 'abc', '']) assert.equal(N.parseDate(s), null, s);
  assert.equal(N.looksDmy(['01/02/2026', '23/12/2026']), true); assert.equal(N.looksDmy(['01/02/2026', '12/23/2026']), false);
});
test('單號關係', () => {
  for (const [a, b, r] of [['INV-0042', 'inv42', 'format'], ['INV-1042', '1042', 'format'], ['INV-10425', 'INV-1O425', 'confus'], ['INV-10425', 'INV-10452', 'swap'], ['INV-10425', 'INV-10426', 'seq'], ['INV-10425', 'INV-10425A', 'suffix'], ['INV-10425', 'INV-1425', 'gap'], ['', 'X1', 'missing'], ['N/A', 'AB123', 'missing'], ['2.1687E+13', '2.1687E+13', 'missing'], ['AB12345678', 'CD87654321', 'diff']]) { assert.equal(N.invRelation(a, b), r, `${a} ${b}`); assert.equal(N.invRelation(b, a), r, `${b} ${a}`); }
});
test('公司名：同一家的寫法併在一起，分店和代號不算「差一個字」', () => {
  assert.equal(N.normName('河晟精密股份有限公司'), N.normName('河晟精密（股）公司')); assert.equal(N.normName('臺北五金'), N.normName('台北五金'));
  assert.equal(N.nameOneOff('河晟精密', '河晟精蜜'), true); assert.equal(N.nameOneOff('好客超市1店', '好客超市2店'), false); assert.equal(N.nameOneOff('2001', '2002'), false);
  assert.equal(N.hasHomoglyph('Аlder Supply'), true); assert.equal(N.hasHomoglyph('Alder Supply'), false);
});
test('帳號：符號和開頭的 0 不影響，被 Excel 弄壞的當作沒有', () => { assert.equal(N.normAcct('012-3456'), N.normAcct('12 3456')); assert.equal(N.normAcct('9.9E+14'), ''); });

test('重複付：擋；連號、不同公司、不同幣別：放', () => {
  assert.deepEqual(types([row()], [row({ payDate: 20060 })]), ['dup:hold']);
  assert.deepEqual(types([row({ inv: 'INV-10425' })], [row({ inv: 'INV-10426', payDate: 20060, invDate: 20031 })]), []);
  assert.deepEqual(types([row({ cur: 'USD' })], [row({ payDate: 20060 })]), []);
});
test('沖銷過就不再擋', () => assert.deepEqual(types([row(), row({ amount: -1234500, payDate: 20035 })], [row({ payDate: 20060 })]), []));
test('拆開付、對帳單整包付', () => {
  const h = [row({ inv: 'INV-9001-1', amount: 600000 }), row({ inv: 'INV-9001-2', amount: 400000 })];
  assert.ok(scan(h, [row({ inv: 'INV-9001', amount: 1000000, payDate: 20060 })]).alerts.some((a) => a.sub === 'split'));
  const s = [131725, 220413, 98177].map((amount, i) => row({ inv: 'K-' + (77120 + i * 391), amount, payDate: 20030 + i }));
  assert.ok(scan(s, [row({ inv: 'STMT-12', amount: 450315, payDate: 20060, invDate: 20050 })]).alerts.some((a) => a.sub === 'statement'));
});
test('金額都是同一個單價的倍數時，湊巧加起來一樣不報', () => {
  const h = Array.from({ length: 40 }, (_, i) => row({ inv: 'S' + (30011 + i * 613), amount: 1250 * (2 + ((i * 7) % 23)), payDate: 20000 + i, invDate: 19980 + i })), total = h.slice(20, 23).reduce((s, r) => s + r.amount, 0);
  assert.equal(scan(h, [row({ inv: 'T7000123', amount: total, payDate: 20060, invDate: 20055 })]).alerts.filter((a) => a.sub === 'statement').length, 0);
});
const hist = [1, 2, 3, 4, 5, 6].map((k) => row({ inv: 'K' + k * 1711, amount: 1000000 + k * 7700, payDate: 19800 + k * 31, invDate: 19770 + k * 31 }));
test('帳號變了：擋，而且壞帳號不會被學起來', () => {
  const bad = row({ inv: 'K9921', acct: '812-999988887777' }), r = scan(hist, [bad, { ...bad, inv: 'K9950', amount: 555500 }]);
  assert.equal(r.alerts.filter((a) => a.type === 'payee' && a.level === 'hold').length, 2);
  assert.deepEqual(types(hist, [row({ inv: 'K9921' })]), []);
});
test('名字很像、外國字母混充：擋', () => {
  assert.ok(types(hist, [row({ vendor: '河晟精蜜有限公司', inv: 'Z9', acct: '1' })]).includes('payee:hold'));
  const en = hist.map((r) => ({ ...r, vendor: 'Alder Supply Ltd' }));
  assert.ok(types(en, [row({ vendor: 'Аlder Supply Ltd', vendorId: 'N1', inv: 'Z9', acct: '1' })]).some((t) => t.startsWith('payee')));
});
test('多打 0：擋；匯費內扣、大一點的採購：放', () => {
  assert.ok(types(hist, [row({ inv: 'K9921', amount: 5000000, ref: 500000 })]).includes('amount:hold'));
  assert.ok(types(hist, [row({ inv: 'K9921', amount: 10200000 })]).some((t) => t.startsWith('amount')));
  assert.deepEqual(types(hist, [row({ inv: 'K9921', amount: 497000, ref: 500000 })]), []); assert.deepEqual(types(hist, [row({ inv: 'K9921', amount: 1900000 })]), []);
});
test('分期付款：舊規則會擋錯，新規則不會；同一期付兩次還是要擋', () => {
  const p = (k, o) => row({ inv: 'C482913', memo: `設備款 第${k}期`, payDate: 20030 + k * 30, ...o });
  assert.equal(scan([p(1)], [p(2)], { pack: OLD_PACK }).alerts.length, 1); assert.equal(scan([p(1)], [p(2)], { pack: DEFAULT_PACK }).alerts.length, 0); assert.equal(scan([p(1)], [p(1, { payDate: 20090 })]).alerts.length, 1);
});
test('同一家一次很多則，收成一疊', () => {
  const l = Array.from({ length: 10 }, (_, i) => row({ inv: 'T' + (52000 + i * 137), amount: 50000 + i * 1311 })), r = scan([], [...l, ...l]);
  assert.equal(r.alerts.length, 10); assert.equal(r.stats.cards, 1);
});
test('第一次付的廠商會列出來，老廠商不會', () => {
  const h = Array.from({ length: 8 }, (_, i) => row({ vendor: '老廠商' + '甲乙丙丁戊己庚辛'[i] + '工業', inv: 'H' + i * 7131, acct: '55' + i * 1017 })), r = scan(h, [row({ vendor: '從沒見過的顧問社', inv: 'N1', acct: '77' }), { ...h[0], inv: 'N2-8841', invDate: 20044 }]);
  assert.deepEqual(r.firstTime.map((i) => r.rows[i].vendor), ['從沒見過的顧問社']);
});
test('空的、缺欄位、怪資料不會當掉', () => {
  assert.equal(scan([], []).alerts.length, 0);
  const x = row({ inv: '', invDate: null, payDate: null, acct: '', cur: '' }); scan([x, x], [x]); scan([], [row({ amount: 0 }), row({ amount: -5 })]);
  scan([row({ vendor: '<img src=x onerror=alert(1)>' })], [row({ vendor: '=cmd()' })]);
});
test('打亂順序，結論一樣', () => {
  const { history, run } = makeCompany(9001, { errors: 20 }), key = (r) => r.alerts.map((a) => a.type + r.rows[a.row].inv + r.rows[a.row].amount + a.level).sort().join();
  assert.equal(key(scan(history, run)), key(scan([...history].reverse(), [...run].reverse())));
});
test('品質底線：模擬公司抓到八成以上，每千筆誤報 5 筆以下', () => {
  let n = 0, hit = 0, clean = 0, bad = 0;
  for (let s = 9100; s < 9140; s++) { const { history, run } = makeExam(s), r = scan(history, run), f = new Set(r.alerts.map((a) => a.row)); for (const x of r.rows) if (x.kind === 'run') { if (x.truth) { n++; hit += f.has(x.i); } else { clean++; bad += f.has(x.i); } } }
  assert.ok(hit / n > 0.8, `抓到 ${hit}/${n}`); assert.ok(bad / clean < 0.005, `誤報 ${bad}/${clean}`);
});
test('3 萬筆在 10 秒內算完', () => { const h = []; for (let s = 1; h.length < 30000; s++) h.push(...makeCompany(s + 400, { vendors: 100 }).history.map((r) => ({ ...r, vendorId: s + r.vendorId, vendor: r.vendor + s, taxId: '' }))); assert.ok(scan(h, []).stats.ms < 10000); });
test('網頁上的成績跟考試結果檔一致', () => {
  const j = (f) => JSON.parse(readFileSync(new URL('../' + f, import.meta.url))), s = j('site/data/scores.json');
  assert.deepEqual(s.now, j('docs/成績_重新出題.json')); assert.deepEqual(s.real, j('docs/成績_真實資料.json'));
});
