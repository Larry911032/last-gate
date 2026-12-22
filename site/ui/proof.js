// 證據：兩張單子放在一起比，不一樣的字圈起來。
import { h, fill, marked } from './dom.js';
import { fmtDate, fmtMoney } from '../engine/normalize.js';
import { contributions } from '../engine/model.js';
export const TYPE = { dup: '重複付', payee: '付錯人', amount: '付錯數字' };
export const LEVEL = { hold: '先別付', check: '問一下' };
const NAMES = { inv_exact: '單號一樣', inv_confus: '單號長得像', inv_suffix: '單號多了尾巴', inv_typo: '單號打錯', inv_sub: '單號差一字', inv_missing: '沒寫單號', inv_seq: '單號前後連號', inv_diff: '單號不同', vendor_diff: '廠商名稱不同', amt_tax: '差剛好 5%', amt_near: '金額差一點', amt_other: '金額不同', invdate_same: '發票同一天', invdate_far: '發票日期差很遠', pay_near: '付款時間接近', recurring: '固定時間付', installment: '期數不同', vendor_repeat: '這家常有同金額', inv_reused: '這家單號會重用', common_amt: '金額很常見', round_amt: '整數金額' };

export function slip(r, { title, tone = '', other, focus = [], stamp } = {}) {
  const o = (k, f = (x) => x) => (other && focus.includes(k) ? f(other[k]) ?? '' : undefined);
  const cell = (label, k, v, cls = '', f) => h('div', { class: cls }, h('dt', {}, label), h('dd', {}, marked(v, o(k, f))));
  const money = (x) => fmtMoney(x);
  return h('figure', { class: 'slip ' + tone }, h('figcaption', {}, title),
    h('dl', {}, cell('廠商', 'vendor', r.vendor, 'wide'), cell('單號', 'inv', r.inv || ''), cell('發票日期', 'invDate', fmtDate(r.invDate)), cell('收款帳號', 'acct', r.acct || '', 'wide'), cell('付款日期', 'payDate', fmtDate(r.payDate)), cell('備註', 'memo', r.memo || ''),
      r.ref !== null && r.ref !== undefined && r.ref !== r.amount ? [h('div', {}, h('dt', {}, '帳單金額'), h('dd', {}, marked(money(r.ref), money(r.amount)))), h('div', { class: 'money' }, h('dt', {}, '要付的金額'), h('dd', {}, marked(money(r.amount), money(r.ref))))] : cell('金額', 'amount', money(r.amount), 'wide money', money)),
    stamp && h('span', { class: 'stamp' + (stamp === '付' ? ' ok' : '') }, stamp));
}
export function compare(a, b, alert) {
  const focus = alert.type === 'dup' ? ['vendor', 'inv', 'amount', 'acct'] : alert.type === 'payee' ? ['vendor', 'acct'] : ['amount'];
  const right = slip(b, { title: b.kind === 'run' ? '這次準備付的' : '後來付的', tone: alert.level === 'hold' ? 'pink' : 'yellow', other: a, focus, stamp: alert.level === 'hold' ? '停' : '問' });
  if (!a) return h('div', { class: 'stage' }, right);
  const left = slip(a, { title: '以前付過的', other: b, focus }), stage = h('div', { class: 'stage' }, left, right);
  const range = h('input', { type: 'range', min: '0', max: '100', value: '0', 'aria-label': '把兩張疊起來', oninput: () => { const k = range.value / 100, dx = left.offsetLeft - right.offsetLeft, dy = left.offsetTop - right.offsetTop; right.style.transform = `translate(${dx * k}px,${dy * k}px)`; right.style.mixBlendMode = k > 0 ? 'multiply' : ''; } });
  return h('div', {}, stage, h('label', { class: 'lay small' }, '分開看', range, '疊起來看'));
}
export function whyBars(features) {
  const c = contributions(features).slice(0, 9), m = Math.max(...c.map((x) => Math.abs(x.add)), 1);
  return h('details', {}, h('summary', {}, '每一項加了多少分'), h('div', { class: 'bars' }, c.map((x) => { const i = h('i', { class: x.add < 0 ? 'neg' : '' }); const w = (Math.abs(x.add) / m) * 50; i.style.width = w + '%'; i.style.left = (x.add < 0 ? 50 - w : 50) + '%'; return h('div', { title: `${NAMES[x.k]} ${x.add.toFixed(1)}` }, h('span', {}, NAMES[x.k] ?? x.k), h('span', { class: 'track' }, i), h('span', { class: 'n' }, (x.add > 0 ? '+' : '') + x.add.toFixed(1))); })), h('p', { class: 'small soft' }, '往右是更像重複，往左是更不像。加起來再換算成把握。'));
}
export function proof(result, alert, { decision, decide, report }) {
  const b = result.rows[alert.row], a = alert.other === null || alert.other === undefined ? null : result.rows[alert.other];
  const act = (v, label, cls) => h('button', { class: 'btn ' + cls, 'aria-pressed': String(decision === v), onclick: () => decide(alert, v) }, decision === v ? '✓ ' + label : label);
  return h('article', { class: 'proof' },
    h('div', { class: 'head' }, h('h2', {}, alert.title), h('span', { class: 'sure' }, `${result.audit && alert.level === 'hold' ? '很可疑' : LEVEL[alert.level]}，把握 ${Math.min(99, Math.round(alert.score * 100))}%`)),
    compare(a, b, alert),
    alert.group?.length > 2 && h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['單號', '付款日期', '金額'].map((x) => h('th', {}, x)))), h('tbody', {}, alert.group.map((i) => { const r = result.rows[i]; return h('tr', {}, h('td', {}, r.inv || '沒寫'), h('td', {}, fmtDate(r.payDate)), h('td', { class: 'n' }, fmtMoney(r.amount))); })))),
    h('div', { class: 'reasons' }, h('div', {}, h('h3', {}, '為什麼擋下來'), h('ul', {}, alert.why.map((x) => h('li', {}, x)))), h('div', { class: 'but' }, h('h3', {}, '反過來想'), alert.but.length ? h('ul', {}, alert.but.map((x) => h('li', {}, x))) : h('p', {}, '找不到替它說話的理由。'))),
    h('p', { class: 'next' }, alert.action),
    h('div', { class: 'row actions' }, act('stop', result.audit ? '要追回' : '不要付', 'stop'), act('pass', result.audit ? '沒有付錯' : '沒問題，放行', ''), h('button', { class: 'btn lite', onclick: () => report(alert) }, '擋錯了，回報')),
    alert.features && whyBars(alert.features));
}
