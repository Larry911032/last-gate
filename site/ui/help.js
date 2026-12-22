// 客服＋「回報到修好通知」的完整流程。流程示範用的規則、考題、結果都是當場算的，不是影片。
import { h, fill, save, store } from './dom.js';
import { answer, makeReport, runCases, verdict } from '../engine/support.js';
import { CASES } from '../engine/cases.js';
import { OLD_PACK, DEFAULT_PACK } from '../engine/scan.js';
import { slip } from './proof.js';
import { state } from './check.js';
export const REPO = 'https://github.com/Larry911032/last-gate';

export function helpPage(ctx) {
  const box = h('div');
  const p = ctx.pending; if (p) { ctx.pending = null; fill(box, reportBox(p)); }
  return h('div', {}, h('h1', {}, p ? '回報給我們' : '有問題就問'), box, h('div', { class: 'desk2' }, chat(ctx), loop()));
}

function reportBox({ kind, early, late }) {
  const rep = makeReport(kind, early, late, DEFAULT_PACK), text = JSON.stringify(rep, null, 1);
  const mine = () => { const l = store.get('reports', []); if (!l.includes(rep.id)) store.set('reports', [...l, rep.id].slice(-50)); };
  const url = `${REPO}/issues/new?title=${encodeURIComponent(`${kind} ${rep.id}`)}&body=${encodeURIComponent('```json\n' + text + '\n```')}`;
  const did = h('p', { role: 'status' });
  return h('section', { class: 'sec proof' }, h('h2', {}, `${kind}，編號 ${rep.id}`), h('p', {}, '廠商名、帳號、單號和金額都換成假的了，只留下「哪裡一樣、哪裡不同」。先看過再送出。'),
    h('div', { class: 'stage' }, rep.a[0] && slip(rep.a[0], { title: '以前付過的（假資料）' }), slip(rep.b, { title: '這次要付的（假資料）', tone: 'yellow' })),
    !rep.reproduced && h('p', { class: 'warn' }, '換成假資料之後，問題沒有重現。還是可以送，但請在回報裡多寫兩句發生什麼事。'),
    h('div', { class: 'row actions' }, h('a', { class: 'btn main', href: url, target: '_blank', rel: 'noopener', onclick: () => { mine(); did.textContent = '已記下編號。修好以後，你再打開這個網頁就會看到通知。'; } }, '到 GitHub 送出（公開）'), h('button', { class: 'btn', onclick: () => { mine(); save(`回報 ${rep.id}.json`, text, 'application/json'); did.textContent = '已下載，可以用你習慣的方式傳給我們。編號記下來了，修好會通知。'; } }, '下載回報檔')), did);
}

function chat() {
  const log = h('div', { class: 'log', role: 'log', 'aria-live': 'polite' }), input = h('input', { class: 'field', 'aria-label': '輸入問題', placeholder: '例如：帳號變更怎麼確認？', maxlength: '200' });
  const say = (t, me) => { log.append(h('p', { class: me ? 'me' : '' }, t)); log.scrollTop = log.scrollHeight; };
  const ask = (q) => { say(q, true); const a = answer(q, state.result); say(a.text); if (a.how === 'human') { log.append(h('div', { class: 'chips' }, h('a', { class: 'btn', href: `${REPO}/issues/new?title=${encodeURIComponent('問題：' + q.slice(0, 60))}`, target: '_blank', rel: 'noopener' }, '轉給真人（公開留言，別貼公司資料）'))); log.scrollTop = log.scrollHeight; } };
  const row = state.result?.alerts.map((a) => state.result.rows[a.row]).find((r) => /\d{4}/.test(r.inv));
  say(row ? '可以問我怎麼用，也可以問剛才那批的某一筆，例如打單號。' : '可以問我怎麼用。先去檢查一批付款，就能直接問某一筆為什麼被擋。');
  const chips = h('div', { class: 'chips' }, ['我的資料會被上傳嗎？', '帳號變更怎麼確認？', row ? `${row.inv} 為什麼被擋？` : '我們公司適合用嗎？'].map((q) => h('button', { class: 'btn', onclick: () => ask(q) }, q))); log.append(chips);
  return h('section', { class: 'chat' }, h('h3', {}, '自動客服'), log, h('form', { onsubmit: (e) => { e.preventDefault(); const q = input.value.trim(); if (q) { input.value = ''; ask(q); } } }, input, h('button', { class: 'btn main' }, '送出')));
}

const P = (k) => ({ vendor: '泓岳自動化有限公司', vendorId: 'V1052', taxId: '04476402', inv: 'C482913', invDate: 20700, payDate: 20700 + k * 30, amount: 32000000, ref: null, acct: '993-587648134676', memo: `設備款 第${k}期`, cur: 'TWD' });
function loop() {
  let at = 0, rep, before, after; const ol = h('ol', { class: 'steps' });
  const quiz = (l) => h('ul', { class: 'quiz' }, l.map((x) => h('li', { class: x.ok ? '' : 'fail' }, `${x.ok ? '✓' : '✗'} ${x.what}`))); const count = (l) => `${l.filter((x) => x.ok).length} / ${l.length} 題通過`;
  const S = [
    ['客人', '第 2 期設備款被擋下來', () => h('div', { class: 'out' }, h('div', { class: 'stage' }, slip(P(1), { title: '上個月付的' }), slip(P(2), { title: '這次要付的', tone: 'pink', stamp: '停' })), h('p', {}, '同一份合約、金額一樣，舊版規則以為是重複付。其實是分期，擋錯了。')), '客人按「擋錯了，回報」'],
    ['系統', '把真資料換成假的，再送出', () => { rep = makeReport('誤擋', P(1), P(2), OLD_PACK); return h('div', { class: 'out' }, h('p', {}, `編號 ${rep.id}。廠商變成「${rep.b.vendor}」，單號變成 ${rep.b.inv}，金額變成 ${(rep.b.amount / 100).toLocaleString()}，備註只留「${rep.b.memo}」。`), h('p', {}, rep.reproduced ? '換成假資料後重跑一次，還是會擋錯，所以我們不用看到真資料也能修。' : '換成假資料後沒有重現。')); }, '我這邊收到，重跑一次'],
    ['我', '把這個回報加成一題考題', () => { before = runCases([...CASES, { ...rep, what: `分期付款（${rep.id}）` }], OLD_PACK); return h('div', { class: 'out' }, h('p', { class: 'who' }, `舊規則：${count(before)}`), quiz(before)); }, '叫 AI 改規則，全部重考'],
    ['AI 改、我驗收', '新規則要全部通過才准發布', () => { after = runCases([...CASES, { ...rep, what: `分期付款（${rep.id}）` }], DEFAULT_PACK); return h('div', { class: 'out' }, h('p', { class: 'who' }, `新規則：${count(after)}`), quiz(after)); }, '通過了，發布'],
    ['客人', '收到通知，那一筆自動放行', () => h('div', { class: 'out' }, h('p', { class: 'warn' }, `你回報的 ${rep.id} 修好了：備註寫第幾期的分期付款，不再被當成重複付。`), h('p', {}, `用新規則重新檢查那一筆：${verdict({ a: [P(1)], b: P(2) }, DEFAULT_PACK) === '放' ? '可以付' : '還是被擋'}。`)), '再看一次'],
  ];
  const outs = [];
  function paint() { fill(ol, S.map(([who, title, , next], i) => h('li', { class: i < at ? 'did' : i === at ? 'on' : '' }, h('div', {}, h('div', {}, h('span', { class: 'small soft' }, who), h('h3', {}, title)), outs[i], i === at && h('div', {}, h('button', { class: 'btn main', onclick: () => { if (at === S.length - 1) { at = 0; outs.length = 0; } else at++; outs[at] = S[at][2](); paint(); ol.children[at].scrollIntoView({ block: 'nearest' }); } }, next)))))); }
  outs[0] = S[0][2](); paint();
  return h('section', {}, h('h2', {}, '從擋錯到修好，走一次給你看'), h('p', { class: 'soft' }, '情境是編的，但每一步的判斷都是按下去才算的。'), h('br'), ol);
}
