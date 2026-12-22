import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { parseCsv, decodeText, readFile, findHeader, guessColumns, toRows, toCsv, csvCell } from '../site/engine/table.js';
import { append, verify } from '../site/engine/trail.js';
import { newKey, issue, check } from '../site/engine/license.js';
import { answer, disguise, makeReport, runCases, verdict, fixedFor, FAQ } from '../site/engine/support.js';
import { CASES } from '../site/engine/cases.js';
import { scan, OLD_PACK, DEFAULT_PACK } from '../site/engine/scan.js';
import { fmtDate, invRelation } from '../site/engine/normalize.js';
const buf = (f) => { const b = readFileSync(new URL(f, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

test('CSV：引號、換行、分號、Tab', () => {
  assert.deepEqual(parseCsv('a,b\r\n"x,1","說ㄧ""句"""\n'), [['a', 'b'], ['x,1', '說ㄧ"句"']]); assert.deepEqual(parseCsv('a;b\n1;2'), [['a', 'b'], ['1', '2']]); assert.deepEqual(parseCsv('a\tb\n"1\n2"\t3'), [['a', 'b'], ['1\n2', '3']]);
});
test('Big5 檔讀得懂', () => assert.equal(decodeText(new Uint8Array([0xa4, 0xa4, 0xa4, 0xe5]).buffer), '中文'));
test('xlsx：找到標題列、日期、特殊符號，合計列不算付款', async () => {
  const t = await readFile('a.xlsx', buf('sample.xlsx')), h = findHeader(t), { rows, bad } = toRows(t, guessColumns(t[h].map(String)), h);
  assert.equal(rows.length, 2); assert.equal(bad.length, 0); assert.equal(rows[0].vendor, '河晟精密 & Co <測試>'); assert.equal(rows[0].amount, 1234567); assert.equal(fmtDate(rows[0].invDate), '2026-12-01'); assert.equal(fmtDate(rows[0].payDate), '2026-12-20'); assert.equal(rows[1].inv, '000123');
});
test('舊 .xls 和壞檔有看得懂的說明', async () => {
  await assert.rejects(readFile('a.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]).buffer), /另存新檔/); await assert.rejects(readFile('a.xlsx', new Uint8Array(64).fill(0x50, 0, 1).fill(0x4b, 1, 2).buffer), /Excel/);
});
test('欄位自動辨認：中文和英文', () => {
  assert.deepEqual(guessColumns(['廠商編號', '廠商名稱', '發票號碼', '發票日期', '付款日期', '發票金額', '付款金額', '收款帳號', '備註']), { ref: 5, invDate: 3, vendorId: 0, acct: 7, inv: 2, payDate: 4, vendor: 1, amount: 6, memo: 8 });
  const m = guessColumns(['VendorNum', 'Date', 'InvNum', 'Amount']); assert.deepEqual([m.vendorId, m.payDate, m.inv, m.amount], [0, 1, 2, 3]);
});
test('看不懂的列要說出來，不能默默跳過', () => { const { rows, bad } = toRows([['廠商', '金額'], ['甲', '一百'], ['', '5'], ['乙', '7']], { vendor: 0, amount: 1 }); assert.equal(rows.length, 1); assert.deepEqual(bad.map((b) => b.line), [2, 3]); });
test('匯出的檔案不會被 Excel 當成公式，再讀回來一樣', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"'); assert.equal(csvCell(-5), '-5');
  const r = { vendor: '甲,乙', vendorId: '', taxId: '', inv: '001', invDate: 20000, payDate: 20030, amount: 12345, ref: null, cur: '', acct: '9', memo: '' }, t = parseCsv(toCsv([r], fmtDate)), b = toRows(t, guessColumns(t[0])).rows[0];
  for (const k of ['vendor', 'inv', 'invDate', 'payDate', 'amount']) assert.equal(b[k], r[k], k);
});
test('示範檔真的有 10 筆要擋', () => { const load = (f) => { const t = parseCsv(decodeText(buf('../site/demo/' + f))); return toRows(t, guessColumns(t[0])).rows; }; const s = scan(load('history.csv'), load('run.csv')).stats; assert.equal(s.run, 73); assert.equal(s.hold, 10); });

test('紀錄被改過、刪掉、換順序都查得出來', async () => {
  const mk = async () => { const t = []; for (const a of ['檢查', '不要付', '放行']) await append(t, { act: a, at: '2026-01-01' }); return t; };
  assert.equal(await verify(await mk()), 0); let t = await mk(); t[1].note = '改過'; assert.equal(await verify(t), 2); t = await mk(); t.splice(1, 1); assert.equal(await verify(t), 2); t = await mk(); [t[1], t[2]] = [t[2], t[1]]; assert.equal(await verify(t), 2);
  // 把第一筆整個換成另一份紀錄的：每一筆自己都對，但接不起來
  t = await mk(); const o = []; await append(o, { act: '別份紀錄', at: '2025-01-01' }); t[0] = o[0]; assert.equal(await verify(t), 2);
});
test('授權碼：真的過，偽造、過期、改方案都不過', async () => {
  const k = await newKey(), c = await issue(k.priv, { to: '測試公司', plan: 'company', until: '2027-01-01' });
  assert.equal((await check(c, k.pub, '2026-12-31')).ok, true); assert.equal((await check(c, k.pub, '2027-01-02')).ok, false); assert.equal((await check(c, (await newKey()).pub, '2026-12-31')).ok, false);
  const [v, , s] = c.split('.'), fake = btoa(JSON.stringify({ to: 'x', plan: 'firm', until: '2099-01-01' })).replace(/=+$/, ''); assert.equal((await check([v, fake, s].join('.'), k.pub)).ok, false);
  for (const x of ['', 'abc', 'LG1.a.b', '...']) assert.equal((await check(x, k.pub)).ok, false); assert.equal((await check(c, null)).ok, false);
  assert.equal((await check(await issue(k.priv, { to: 'x', plan: 'constructor', until: '2099-01-01' }), k.pub)).ok, false);
});

test('回歸考題全過', () => assert.deepEqual(runCases(CASES, DEFAULT_PACK).filter((x) => !x.ok), []));
const P = (k) => ({ vendor: '泓岳自動化有限公司', vendorId: 'V1', taxId: '04476402', inv: 'C482913', invDate: 20700, payDate: 20700 + k * 30, amount: 32000000, ref: null, acct: '993-587648134676', memo: `設備款 第${k}期 聯絡人王小明`, cur: 'TWD' });
test('回報：不含真資料，而且還能重現；修好後收得到通知，只通知一次', () => {
  const r = makeReport('誤擋', P(1), P(2), OLD_PACK), s = JSON.stringify(r);
  for (const x of ['泓岳', '04476402', 'C482913', '32000000', '993-5876', '王小明', 'V1']) assert.ok(!s.includes(x), x);
  assert.equal(r.reproduced, true); assert.equal(verdict(r, OLD_PACK), '擋'); assert.equal(verdict(r, DEFAULT_PACK), '放');
  const rel = [{ version: '1.1', note: '修好', fixes: [r.id] }]; assert.equal(fixedFor([r.id], rel).length, 1); assert.equal(fixedFor([r.id], rel, [r.id]).length, 0); assert.equal(fixedFor(['R-別人的'], rel).length, 0);
});
test('換成假單號後，兩個單號的關係不變', () => { for (const [a, b] of [['INV-10425', 'INV-1O425'], ['TZ-04657292', 'TZ04657292'], ['AB-12345678', 'AB-12345687'], ['K-77120', 'K-77120A']]) for (let i = 0; i < 20; i++) { const d = disguise({ ...P(1), inv: a }, { ...P(1), inv: b }); assert.equal(invRelation(d.a[0].inv, d.b.inv), invRelation(a, b), `${a} ${b} -> ${d.a[0].inv} ${d.b.inv}`); } });

test('客服：說明裡的問題答對，資料裡的問題查得到，不會的轉真人', () => {
  for (const f of FAQ) assert.equal(answer(f.q).id, f.id, f.q);
  const r = scan([P(1)], [P(2)], { pack: OLD_PACK }); assert.match(answer('C482913 為什麼被擋', r).text, /先不要付/); assert.equal(answer('ZZ-99999 呢', r).how, 'human');
  for (const q of ['今天天氣如何', '幫我寫一首詩', '你喜歡吃什麼', '台積電股票可以買嗎']) assert.equal(answer(q).how, 'human', q);
});

const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (['node_modules', '.git'].includes(e.name) ? [] : e.isDirectory() ? files(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1').replace(/\/$/, '');
test('repo 裡沒有個資和金鑰', () => {
  for (const f of files(decodeURIComponent(root))) { if (/\.(woff2|png|gif|xlsx|webp)$/.test(f) || statSync(f).size > 3e6) continue; const t = readFileSync(f, 'utf8');
    assert.ok(!/BEGIN [A-Z ]*PRIVATE KEY|"d"\s*:\s*"[\w-]{40,}"|gh[pousr]_\w{30,}|sk-[\w-]{20,}/.test(t), f); if (!/OFL|package-lock/.test(f)) for (const m of t.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) ?? []) assert.fail(`${f}：${m}`); assert.ok(!/(?<!\d)09\d{2}-?\d{3}-?\d{3}(?!\d)/.test(t) || /\.csv$/.test(f), f); }
});
test('網頁設定成不能連到外面', () => { const h = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8'); assert.match(h, /connect-src 'self'/); assert.match(h, /default-src 'none'/); assert.ok(!/unsafe/.test(h)); });
