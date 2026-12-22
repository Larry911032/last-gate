import { h, fill, save, calm } from './dom.js';
import { fmtDate, fmtMoney } from '../engine/normalize.js';
import { FIELDS, toCsv, csvCell } from '../engine/table.js';
import { append } from '../engine/trail.js';
import { makeFlow } from './flow.js';
import { proof, TYPE, LEVEL } from './proof.js';
import { PLANS } from '../engine/license.js';

export const state = { result: null, demo: false, decisions: new Map(), trail: [], pick: null, files: {}, view: null };
const num = (n) => n.toLocaleString('en-US');

export function checkPage(ctx) {
  if (state.view) return state.view;
  const canvas = h('canvas', { role: 'img', 'aria-label': '付款單一張一張通過閘門，有問題的被蓋章留下來' });
  const tally = h('div', { class: 'tally' }), out = h('div', { class: 'result' }), msg = h('div', { role: 'alert' });
  const skip = h('button', { class: 'btn lite skipflow', hidden: true }, '跳過動畫');
  const demoBtn = h('button', { class: 'btn main', onclick: demo }, '用示範公司試一次');
  const slots = {};
  const setTally = (a, b, c) => fill(tally, h('div', {}, a[0], h('b', {}, a[1])), h('div', { class: 'stop' }, b[0], h('b', {}, b[1])), h('div', {}, c[0], h('b', {}, c[1])));
  setTally(['這次要付', '73 筆'], ['先別付', '？ 筆'], ['可以付', '？ 筆']);

  const view = h('div', {},
    h('section', { class: 'hero' }, h('h1', {}, '匯款前，先過', h('br'), '最後一關'), h('div', { class: 'say' }, h('p', { class: 'lead' }, '把這次要付的清單丟進來，幾秒內找出三種會賠錢的錯：重複付、付錯人、付錯數字。'), h('div', { class: 'row' }, demoBtn, h('a', { class: 'btn', href: '#own', onclick: (e) => { e.preventDefault(); view.querySelector('.own').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }); } }, '放進我的檔案')), h('p', { class: 'small' }, '檔案只在你的瀏覽器裡計算，不會上傳。拔掉網路也能用。'))),
    h('section', { class: 'gate' }, canvas, skip, tally), msg, out, own());
  state.view = view;
  const idle = makeFlow(canvas, ['河晟精密', '群曜包材', '禾鉅五金', '沐川物流', '晉澄化工', '宥盛模具', '嵐谷企業', '瑞杉塑膠', '昕越電機', '朔風鋼鐵', '霽光印刷', '翊田環保', '柏逸資訊', '泓岳實業'].map((name, i) => ({ name, amt: fmtMoney([1286400, 279500, 86315, 4212000, 33000, 742050, 1920000, 518840, 97500, 260000, 1450000, 68020, 384000, 905560][i] * 10), level: i === 2 || i === 5 ? 'hold' : '' })));
  const draw = () => (state.flow ? state.flow.frame(state.flow.total) : idle.frame(2.1));
  requestAnimationFrame(draw); addEventListener('resize', () => { if (canvas.isConnected && !state.playing) draw(); }); Promise.all(['800 20px Head', '16px Hand'].map((f) => document.fonts?.load(f, '停0'))).then(() => !state.playing && draw()).catch(() => {});

  async function demo() {
    demoBtn.disabled = true;
    try {
      const [a, b] = await Promise.all(['history', 'run'].map((f) => fetch(`demo/${f}.csv`).then((r) => { if (!r.ok) throw new Error('示範檔讀不到，重新整理再試一次'); return r.arrayBuffer(); })));
      const ha = await ctx.work('read', { slot: 'history', name: 'history.csv', buf: a }), hb = await ctx.work('read', { slot: 'run', name: 'run.csv', buf: b });
      await go({ history: ha, run: hb }, true);
    } catch (e) { fail(e); } demoBtn.disabled = false;
  }
  function fail(e) { fill(msg, h('p', { class: 'warn bad' }, e.message)); }

  async function go(maps, demoData) {
    fill(msg); fill(out); fill(msg, h('p', {}, '計算中…'));
    const plan = ctx.plan(), limit = demoData ? 0 : PLANS[plan].rows;
    const r = await ctx.work('scan', { maps, sample: Number.isFinite(limit) && limit ? limit : 0 });
    Object.assign(state, { result: r, demo: demoData, decisions: new Map(), trail: [], pick: r.alerts[0] ?? null, limit: 100 });
    await append(state.trail, { who: '系統', act: '檢查', note: `歷史 ${r.stats.history} 筆，這次 ${r.stats.run} 筆，${r.audit ? '很可疑' : '先別付'} ${r.stats.hold} 筆，問一下 ${r.stats.check} 筆，規則 ${r.pack}` });
    const lv = new Map(); for (const a of r.alerts) if (!lv.has(a.row) || a.level === 'hold') lv.set(a.row, a.level);
    const target = r.rows.filter((x) => r.audit || x.kind === 'run');
    state.flow = makeFlow(canvas, target.map((x) => ({ name: x.vendor, amt: fmtMoney(x.amount), level: lv.get(x.i) })));
    const s = r.stats, bad = r.bad.history.length + r.bad.run.length, tgt = maps.run ? 'run' : 'history', rest = demoData || !limit ? 0 : maps[tgt].n - r.bad[tgt].length - s.checked, cut = rest > 0 && s.checked >= limit;
    fill(msg, bad ? h('p', { class: 'warn' }, `有 ${bad} 列看不懂，沒有檢查：第 ${[...r.bad.run, ...r.bad.history].slice(0, 6).map((x) => `${x.line} 列（${x.why}）`).join('、')}${bad > 6 ? ' 等' : ''}`) : '', cut ? h('p', { class: 'warn' }, `試用版每次檢查前 ${num(limit)} 筆，後面 ${num(rest)} 筆還沒檢查，不要當作沒問題。`) : '');
    setTally([r.audit ? '檢查了' : '這次要付', `${num(s.checked)} 筆`], [r.audit ? '很可疑' : '先別付', `${num(s.hold)} 筆`], [r.audit ? '沒看到問題' : '可以付', `${num(s.checked - s.hold - s.check)} 筆`]);
    gateScroll(); const end = () => { state.playing = false; skip.hidden = true; results(); };
    if (calm()) { state.flow.frame(state.flow.total); end(); } else { state.playing = true; skip.hidden = false; const stop = state.flow.play(end); skip.onclick = () => { stop(); end(); }; }
  }
  const gateScroll = () => view.querySelector('.gate').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });

  function results() {
    const r = state.result, s = r.stats, cur = s.cur && s.cur !== 'TWD' ? s.cur + ' ' : '', unit = s.cur === 'TWD' ? ' 元' : '';
    if (!r.alerts.length) { fill(out, firstTime(r), h('div', { class: 'proof' }, h('h2', {}, '這批沒看到問題'), h('p', {}, `檢查了 ${num(s.checked)} 筆。這不代表一定沒錯：完全沒付過的假廠商、沒寫單號又改過金額的重複帳單，它看不出來。`))); return; }
    const list = h('div', { class: 'list', role: 'group', 'aria-label': '被擋下來的付款' }), pane = h('div', { id: 'pane' }), finish = h('div', { class: 'finish' });
    const paint = () => {
      const open = state.open ?? new Set(), cards = r.alerts.filter((a) => !a.stack || a.stackTop || open.has(a.stack));
      fill(list, cards.slice(0, state.limit).map((a) => { const x = r.rows[a.row], d = state.decisions.get(a.row); return h('button', { class: `card ${a.level}${d ? ' done' : ''}`, 'aria-pressed': String(state.pick === a), onclick: () => { state.pick = a; if (a.stackTop) { state.open = open.add(a.stack); } paint(); if (innerWidth <= 900) pane.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }); } },
        h('span', { class: 'who' }, x.vendor), h('span', { class: 'amt' }, fmtMoney(x.amount)), h('span', { class: 'why' }, `${TYPE[a.type]}：${a.title}${a.stackTop && !open.has(a.stack) ? `（同一家共 ${a.stackSize} 則，可能是記帳習慣）` : ''}`), h('span', { class: 'did ' + (d ?? '') }, d === 'stop' ? (r.audit ? '要追回' : '不要付') : d === 'pass' ? (r.audit ? '沒付錯' : '放行') : r.audit && a.level === 'hold' ? '很可疑' : LEVEL[a.level])); }),
      cards.length > state.limit && h('button', { class: 'btn', onclick: () => { state.limit += 200; paint(); } }, `再看 ${Math.min(200, cards.length - state.limit)} 筆`));
      fill(pane, proof(r, state.pick, { decision: state.decisions.get(state.pick.row), decide, report: (a) => ctx.report('誤擋', a.other === null || a.other === undefined ? null : r.rows[a.other], r.rows[a.row]) }));
      const rows = new Set(r.alerts.map((a) => a.row)), left = [...rows].filter((i) => !state.decisions.has(i)).length;
      const stopSum = [...state.decisions].filter(([i, v]) => v === 'stop').reduce((t, [i]) => t + (r.rows[i].cur === s.cur ? r.alerts.find((a) => a.row === i).atRisk : 0), 0);
      fill(finish, h('span', {}, left ? `還有 ${num(left)} 筆沒決定` : '都決定好了', stopSum ? `，${r.audit ? '要追回' : '已經擋下'} ${cur}${fmtMoney(stopSum)}${unit}` : ''), h('span', { class: 'row' }, r.audit && h('button', { class: 'btn', disabled: !stopSum, onclick: () => { const l = [...state.decisions].filter(([, v]) => v === 'stop').map(([i]) => r.rows[i]); save('要追回的清單.csv', toCsv(l, fmtDate)); log('下載追回清單', '', `${l.length} 筆`); } }, '下載要追回的清單'), !r.audit && h('button', { class: 'btn', disabled: left > 0, title: left ? '先把每一筆決定好' : '', onclick: () => { const ok = r.rows.filter((x) => x.kind === 'run' && state.decisions.get(x.i) !== 'stop'); save('可以付的清單.csv', toCsv(ok, fmtDate)); log('下載付款清單', '', `${ok.length} 筆`); } }, '下載可以付的清單'), h('button', { class: 'btn', onclick: () => save('檢查紀錄.json', JSON.stringify(state.trail, null, 1), 'application/json') }, '下載紀錄')));
    };
    const log = (act, pay, note) => append(state.trail, { act, pay, note });
    async function decide(a, v) { const x = r.rows[a.row], was = state.decisions.get(a.row); if (was === v) state.decisions.delete(a.row); else state.decisions.set(a.row, v); await log(was === v ? '改回未決定' : v === 'stop' ? (r.audit ? '要追回' : '不要付') : r.audit ? '沒有付錯' : '放行', `${x.vendor} ${x.inv} ${fmtMoney(x.amount)}`, a.title); paint(); }
    fill(out, h('h2', {}, r.audit ? `可能已經付錯 ${cur}${fmtMoney(s.atRisk)}${unit}` : `先別付這 ${num(s.hold)} 筆，可能賠掉 ${cur}${fmtMoney(s.atRisk)}${unit}`), h('p', { class: 'soft' }, `這批共 ${cur}${fmtMoney(s.total)}${unit}，跟 ${num(s.history)} 筆以前的付款比過，花 ${(s.ms / 1000).toFixed(2)} 秒。${s.otherCur.length ? `另外有 ${s.otherCur.map((c) => c || '沒寫幣別').join('、')}，金額沒有加進來。` : ''}${state.demo ? '這是電腦編的示範資料。' : ''}`), firstTime(r), h('div', { class: 'split' }, list, h('div', { class: 'result' }, pane, finish)));
    out.querySelector('.result').style.marginTop = '0'; paint();
  }

  function firstTime(r) {
    const l = r.firstTime.map((i) => r.rows[i]); if (!l.length) return '';
    return h('details', { class: 'warn' }, h('summary', {}, `有 ${num(l.length)} 家是第一次付，付之前先查統一編號和帳號`), h('ul', {}, l.slice(0, 60).map((x) => h('li', {}, `${x.vendor}，${fmtMoney(x.amount)}`)), l.length > 60 ? h('li', {}, `還有 ${num(l.length - 60)} 家`) : ''));
  }

  function own() {
    const maps = {}, mapBox = h('div', { class: 'full maps' }), runBtn = h('button', { class: 'btn main', disabled: true, onclick: async () => { const t = runBtn.textContent; runBtn.disabled = true; runBtn.textContent = '計算中…'; try { await go({ ...maps }, false); } catch (e) { fail(e); view.querySelector('[role=alert]').scrollIntoView({ block: 'center' }); } runBtn.disabled = false; runBtn.textContent = t; } }, '開始檢查');
    const drop = (slot, title, tip) => {
      const info = h('span', { class: 'small soft' }, tip), input = h('input', { type: 'file', accept: '.csv,.tsv,.txt,.xlsx,.xls', onchange: () => input.files[0] && take(input.files[0]) });
      const el = h('label', { class: 'drop', ondragover: (e) => { e.preventDefault(); el.classList.add('over'); }, ondragleave: () => el.classList.remove('over'), ondrop: (e) => { e.preventDefault(); el.classList.remove('over'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); } }, h('h3', {}, title), info, input);
      async function take(f) { try { if (f.size > 80e6) throw new Error('檔案超過 80 MB，請先分成幾個檔'); info.textContent = '讀取中…'; const m = await ctx.work('read', { slot, name: f.name, buf: await f.arrayBuffer() }); maps[slot] = m; el.classList.add('done'); info.textContent = `${f.name}，${num(m.n)} 筆`; showMap(); } catch (e) { delete maps[slot]; el.classList.remove('done'); info.textContent = e.message; showMap(); } }
      return el;
    };
    function showMap() {
      const need = Object.values(maps).flatMap((m) => ['vendor', 'amount'].filter((f) => m.map[f] === undefined && !(f === 'vendor' && m.map.vendorId !== undefined)));
      runBtn.disabled = !maps.history && !maps.run || need.length > 0; runBtn.textContent = maps.history && !maps.run ? '檢查以前有沒有付錯' : '開始檢查';
      fill(mapBox, Object.entries(maps).map(([slot, m]) => h('details', { class: 'map', open: m.map.amount === undefined || (m.map.vendor === undefined && m.map.vendorId === undefined) }, h('summary', {}, `${slot === 'run' ? '這次要付的' : '以前付過的'}：認出 ${Object.keys(m.map).length} 個欄位，點這裡核對`), h('div', { class: 'cols' }, Object.entries(FIELDS).map(([f, d]) => h('label', {}, d.label + (d.need ? '（必要）' : ''), h('select', { class: 'field', onchange: (e) => { if (e.target.value === '') delete m.map[f]; else m.map[f] = +e.target.value; showMap(); } }, h('option', { value: '' }, '沒有這欄'), m.header.map((x, i) => h('option', { value: String(i), selected: m.map[f] === i }, `${x || `第 ${i + 1} 欄`}（${String(m.sample[0]?.[i] ?? '').slice(0, 14)}）`)))))))),
        maps.run && !maps.history ? h('p', { class: 'warn' }, '只放這次的清單，只能找出這批裡面自己重複的。放進以前付過的，才看得出帳號有沒有被換。') : '', h('div', { class: 'row' }, runBtn));
    }
    showMap();
    return h('section', { class: 'own' }, h('h2', {}, '用自己的資料'), h('p', {}, 'Excel（.xlsx）或 CSV 都可以。至少要有廠商和金額，有單號和收款帳號會準很多。'), drop('history', '以前付過的', '最好有一年，越多越準'), drop('run', '這次準備付的', '付款清單或應付帳款'), mapBox);
  }
  return view;
}
