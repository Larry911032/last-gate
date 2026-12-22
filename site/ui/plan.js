import { h, fill, store } from './dom.js';
import { check, PLANS } from '../engine/license.js';
const w = (x) => Math.round(x).toLocaleString('en-US');
export function planPage(ctx) {
  const ans = h('div', { 'aria-live': 'polite' }), pay = h('input', { type: 'range', min: '0', max: '100', value: '52', id: 'pay', oninput: () => calc() }), rate = h('select', { class: 'field', id: 'rate', onchange: () => calc() }, h('option', { value: '0.0005' }, '0.05%（最保守，預設）'), h('option', { value: '0.001' }, '0.1%'), h('option', { value: '0.005' }, '0.5%（稽核公司說法的上限）')), out = h('output', { for: 'pay' });
  const amt = () => Math.round(10 ** (6.7 + (+pay.value / 100) * 3) / 1e6) * 1e6; // 500 萬到 50 億
  function calc() { const a = amt(), back = a * +rate.value, fee = PLANS.company.price * 12, x = back / fee; out.textContent = a >= 1e8 ? `${(a / 1e8).toFixed(a >= 1e9 ? 0 : 1)} 億元` : `${w(a / 1e4)} 萬元`; fill(ans, h('p', { class: 'ans' }, x >= 1 ? `一年大約救回 ${w(back)} 元，是年費的 ${x.toFixed(1)} 倍` : `一年大約救回 ${w(back)} 元，比年費還少，不建議買`), h('p', { class: 'small soft' }, `公司方案一年 ${w(fee)} 元。這裡只算重複和多付，沒算被騙走一筆的損失，因為那種事不一定會發生。`)); }
  calc();
  const code = h('input', { class: 'field', 'aria-label': '授權碼', placeholder: 'LG1.…', autocomplete: 'off' }), said = h('p', { role: 'status' });
  const cell = (x) => h('td', {}, x), R = (t, ...c) => h('tr', {}, h('th', { scope: 'row' }, t), c.map(cell));
  return h('div', {}, h('h1', {}, '先算划不划算'), h('p', { class: 'lead' }, '付款少的公司用免費版就夠了。拉一下你們一年付給廠商多少錢。'),
    h('section', { class: 'sec calc' }, h('label', { for: 'pay' }, '一年付給廠商：', h('b', {}, out)), pay, h('label', { for: 'rate' }, '假設有多少比例付錯、而且救得回來'), rate, h('p', { class: 'small soft' }, '第一次稽核通常追回付款額的 0.05% 到 0.5%，這是稽核公司自己的說法，所以預設用最低的。', h('a', { href: 'https://transparentglobal.com/blog/what-recovery-rates-should-you-expect-from-a-first-time-duplicate-payment-audit/', target: '_blank', rel: 'noopener' }, '看來源')), ans),
    h('section', { class: 'sec' }, h('h2', {}, '方案'), h('p', { class: 'warn' }, '還沒正式開賣，也沒有收過任何人的錢。現在全部功能免費、不限筆數。下面是以後打算收的價格。'),
      h('div', { class: 'scroll' }, h('table', { class: 'plans' }, h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, '試用'), h('th', { scope: 'col' }, '公司'), h('th', { scope: 'col' }, '事務所'))), h('tbody', {}, R('價格', '免費', '每月 2,400 元', '每月 7,900 元'), R('適合', '先試試看', '一年付款 6,000 萬以上', '幫好幾家公司付款或查帳'), R('每次可檢查', '500 筆', '不限', '不限'), R('查以前有沒有付錯', '500 筆歷史以內', '不限', '不限'), R('可以用在幾家公司', '1 家', '1 家', '不限'), R('客服', '自動客服', '真人，隔天回', '真人，當天回')))), h('p', {}, '另外有一次性的「三年健檢」，15,000 元：把三年的付款跑一遍，整理成可以拿去找廠商退款的清單。')),
    h('section', { class: 'sec' }, h('h2', {}, '輸入授權碼'), h('form', { class: 'row', onsubmit: async (e) => { e.preventDefault(); const r = await check(code.value); if (r.ok) { store.set('license', code.value.trim()); ctx.setPlan(r.plan); said.textContent = `${r.to} 的${PLANS[r.plan].name}方案，用到 ${r.until}。`; } else said.textContent = r.why; } }, h('div', {}, code), h('button', { class: 'btn' }, '啟用')), said));
}
