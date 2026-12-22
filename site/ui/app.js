import { h, fill, store } from './dom.js';
import { checkPage } from './check.js';
import { attackPage } from './attack.js';
import { helpPage } from './help.js';
import { scorePage } from './score.js';
import { planPage } from './plan.js';
import { fixedFor } from '../engine/support.js';
import { check, PUBLIC_KEY } from '../engine/license.js';

const worker = new Worker('worker.js', { type: 'module' }), wait = new Map();
let seq = 0, plan = PUBLIC_KEY ? 'free' : 'company'; // 還沒開賣，先全部開放，讓人用自己的資料試

worker.onmessage = ({ data }) => { const p = wait.get(data.id); wait.delete(data.id); data.err ? p.no(new Error(data.err)) : p.ok(data.ok); };
worker.onerror = () => { for (const p of wait.values()) p.no(new Error('計算程式沒有載入，重新整理再試一次')); wait.clear(); };
const ctx = {
  work: (job, arg) => new Promise((ok, no) => { const id = ++seq; wait.set(id, { ok, no }); worker.postMessage({ id, job, arg }, arg.buf ? [arg.buf] : []); }),
  plan: () => plan, setPlan: (p) => { plan = p; }, pending: null,
  report(kind, early, late) { ctx.pending = { kind, early, late }; location.hash === '#help' ? route() : (location.hash = '#help'); },
};
const pages = { check: checkPage, attack: attackPage, help: helpPage, score: scorePage, plan: planPage }, main = document.getElementById('main');
let first = true;
async function route() {
  const k = location.hash.slice(1) in pages ? location.hash.slice(1) : 'check';
  for (const a of document.querySelectorAll('.top nav a')) a.getAttribute('href') === '#' + k ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  try { fill(main, await pages[k](ctx)); } catch (e) { fill(main, h('p', { class: 'warn bad' }, `這一頁打不開：${e.message}`)); }
  if (!first) { scrollTo(0, 0); main.focus({ preventScroll: true }); } first = false;
  dispatchEvent(new Event('resize'));
}
addEventListener('hashchange', route);

// 修好通知：對照更新紀錄，看有沒有修到我回報過的
async function news() {
  try {
    const rel = await (await fetch('releases.json', { cache: 'no-cache' })).json(), fixed = fixedFor(store.get('reports', []), rel, store.get('seen', []));
    if (!fixed.length) return; const box = document.getElementById('notice');
    fill(box, h('div', {}, h('span', {}, fixed.map((f) => `你回報的 ${f.id} 修好了：${f.note}`).join(' ')), h('button', { class: 'btn', onclick: () => { store.set('seen', [...store.get('seen', []), ...fixed.map((f) => f.id)]); fill(box); } }, '知道了')));
  } catch { /* 沒網路就下次再看 */ }
}
const saved = store.get('license', ''); if (saved) check(saved).then((r) => { if (r.ok) plan = r.plan; });
route(); news();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => { const files = ['./', 'worker.js', 'app.css', 'demo/history.csv', 'demo/run.csv', 'data/scores.json', 'releases.json', 'fonts/head.woff2', 'fonts/hand.woff2', 'icon.svg', ...['app', 'attack', 'check', 'dom', 'flow', 'help', 'plan', 'proof', 'score'].map((x) => `ui/${x}.js`), ...['cases', 'license', 'model', 'normalize', 'resolve', 'scan', 'support', 'table', 'trail', 'weights'].map((x) => `engine/${x}.js`)]; r.active?.postMessage({ keep: files }); }).catch(() => {});
