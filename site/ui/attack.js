// 考考它：拿一筆已經付過的帳單，想辦法騙系統再付一次。判定由同一個引擎即時計算。
import { h, fill } from './dom.js';
import { fmtDate, fmtMoney, parseAmount, invRelation } from '../engine/normalize.js';
import { scan } from '../engine/scan.js';
import { slip } from './proof.js';

const D = 20770, V = (id, vendor, taxId, acct, inv, amount, memo) => ({ vendorId: id, vendor, taxId, acct, inv, amount, ref: null, memo, cur: 'TWD', invDate: D, payDate: D + 32, kind: 'history' });
const BILLS = [V('V1009', '河晟精密股份有限公司', '01820785', '990-704099937224', 'INV-10425', 12864000, '零件加工'), V('V1023', '群曜包材有限公司', '08649978', '991-598403316111', 'TZ-04657292', 27950000, '包材'), V('V1041', 'Kestrel Bearings GmbH', '', 'XX41-59840331611172', '78804', 8631500, '刀具')];
// 每一家另外放 5 筆平常的付款，帳號和平常的金額才有得比
const past = (b) => [b, ...[1, 2, 3, 4, 5].map((k) => ({ ...b, inv: b.inv.replace(/\d{3}$/, String(100 + k * 137)), amount: Math.round(b.amount * (0.62 + k * 0.09) / 100) * 100, invDate: D - k * 31, payDate: D + 32 - k * 31 }))];
const TRICKS = [
  ['單號拿掉橫線', (r) => { r.inv = r.inv.includes('-') ? r.inv.replace('-', '') : r.inv.slice(0, 2) + '-' + r.inv.slice(2); }], ['0 換成 O', (r) => { r.inv = r.inv.replace('0', 'O'); }], ['單號最後兩碼對調', (r) => { r.inv = r.inv.replace(/(\d)(\d)$/, '$2$1'); }], ['單號後面加 A', (r) => { r.inv += 'A'; }], ['不寫單號', (r) => { r.inv = ''; }],
  ['換一個廠商名稱', (r) => { r.vendorId = 'V9931'; r.taxId = ''; r.vendor = r.vendor.replace('股份有限公司', '').replace('有限公司', '').replace(' GmbH', ''); }], ['加 5% 稅', (r) => { r.amount = Math.round(r.amount * 1.05); }], ['加 150 元運費', (r) => { r.amount += 15000; }], ['換掉收款帳號', (r) => { r.acct = '812-000099887766'; }], ['多打一個 0', (r) => { r.amount *= 10; }],
];
export function attackPage(ctx) {
  let n = 0, tries = 0, fooled = 0, last = '';
  const left = h('div'), right = h('div'), v = h('div', { class: 'verdict', role: 'status', 'aria-live': 'polite' });
  let base, now;
  const pick = h('select', { class: 'field', 'aria-label': '選一張已經付過的帳單', onchange: () => { n = +pick.value; reset(); } }, BILLS.map((b, i) => h('option', { value: String(i) }, `${b.vendor}，${b.inv}，${fmtMoney(b.amount)}`)));
  function reset() { base = BILLS[n]; now = { ...base, kind: 'run', payDate: base.payDate + 21 }; form(); judge(false); }
  const F = {};
  function form() {
    const f = (k, label, get, set, cls) => { F[k] = h('input', { class: 'field', value: get(now), oninput: (e) => { set(e.target.value); judge(true); } }); return h('div', { class: cls ?? '' }, h('dt', {}, h('label', {}, label, h('span', { hidden: true }, '：'))), h('dd', {}, F[k])); };
    fill(left, slip(base, { title: `已經付過了（${fmtDate(base.payDate)}）`, stamp: '付' }));
    fill(right, h('figure', { class: 'slip edit' }, h('figcaption', {}, '你要偷偷再送的這張，每一格都能改'), h('dl', {}, f('vendor', '廠商', (r) => r.vendor, (x) => { now.vendor = x; now.vendorId = x === base.vendor ? base.vendorId : ''; now.taxId = x === base.vendor ? base.taxId : ''; }, 'wide'), f('inv', '單號', (r) => r.inv, (x) => { now.inv = x; }), f('amount', '金額', (r) => fmtMoney(r.amount), (x) => { now.amount = parseAmount(x) ?? 0; }), f('acct', '收款帳號', (r) => r.acct, (x) => { now.acct = x; }, 'wide'), f('memo', '備註', (r) => r.memo, (x) => { now.memo = x; }, 'wide'))));
    for (const [k, el] of Object.entries(F)) el.setAttribute('aria-label', { vendor: '廠商', inv: '單號', amount: '金額', acct: '收款帳號', memo: '備註' }[k]);
  }
  function judge(count) {
    if (now.amount <= 0) { v.className = 'verdict'; fill(v, h('p', { class: 'big' }, '金額看不懂'), h('p', {}, '填一個大於 0 的數字。')); return; }
    const r = scan(past(base), [now]), a = r.alerts[0], key = JSON.stringify(now);
    const other = !a && now.amount !== base.amount && ['diff', 'missing', 'seq', 'sub'].includes(invRelation(base.inv, now.inv));
    if (count && key !== last) { tries++; if (!a && !other) fooled++; } last = key;
    v.className = 'verdict ' + (a?.level ?? ''); const sure = Math.min(99, Math.round((a?.score ?? 0) * 100)), bar = h('i'); bar.style.width = sure + '%';
    const m = (x) => { const u = h('u'); u.style.left = x + '%'; return u; };
    fill(v, h('p', { class: 'big' }, a ? (a.level === 'hold' ? '擋下來了' : '覺得怪，會問一下') : other ? '這已經是另一張帳單了' : '你騙過它了'), a ? h('p', {}, a.title + '。' + a.why.join('；') + '。') : h('p', {}, other ? '單號和金額都不一樣，換成真人會計也看不出跟原本那張有關。這不算漏抓。' : '這是真的漏抓。可以回報，我們會把它變成一題考題。'), h('div', { class: 'meter', role: 'img', 'aria-label': `把握 ${sure}%` }, bar, m(40), m(85)), h('p', { class: 'small' }, `把握 ${sure}%。過第一條紅線會問，過第二條直接擋。`), h('div', { class: 'scoreline' }, h('span', {}, '你試了', h('b', {}, `${tries} 次`)), h('span', {}, '騙過它', h('b', {}, `${fooled} 次`))), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: reset }, '還原'), !a && !other && h('button', { class: 'btn main', onclick: () => ctx.report('漏抓', base, now) }, '回報這個漏洞')));
  }
  reset();
  return h('div', {}, h('h1', {}, '你來當小偷'), h('p', { class: 'lead' }, '第一張已經付過了。改一改第二張，想辦法讓公司再付一次，或把錢匯到你的帳號。'), h('div', { class: 'duel' }, h('div', { class: 'result' }, pick, left, v), h('div', { class: 'result' }, right, h('div', {}, h('h3', {}, '小偷常用的招數，可以疊著用'), h('div', { class: 'tricks' }, TRICKS.map(([t, f]) => h('button', { class: 'btn', onclick: () => { f(now); form(); judge(true); } }, t)))))));
}
