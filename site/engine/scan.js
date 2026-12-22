// 核心：看每一筆要付的錢，跟以前付過的比，找出三種錯。
//   dup    重複付
//   payee  付錯人（收款帳號變了、名字很像的假廠商）
//   amount 付錯數字
import {
  normInv, skelInv, isBlankInv, invRelation, normAcct, normName, nameSim, nameOneOff, hasHomoglyph,
  partOf, isUrgent, digitsSwapped, fmtMoney, fmtDate,
} from './normalize.js';
import { resolveVendors } from './resolve.js';
import { predict } from './model.js';

export const LEVELS = { hold: 2, check: 1 };
export const HOLD_AT = 0.85, CHECK_AT = 0.4;
export const DEFAULT_PACK = { id: '1.1', installments: true };
/** 舊版規則：還不認得「第幾期」，會把分期付款誤擋。留著是為了示範修正流程。 */
export const OLD_PACK = { id: '1.0', installments: false };

const push = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
const isTax = (a, b) => { const l = Math.max(a, b), s = Math.min(a, b); return s >= 2000 && Math.abs(l - s * 1.05) <= Math.min(100, s * 0.002); };
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
const clamp = (x) => Math.max(0, Math.min(1, x));

/** 一對付款的特徵。全部介於 0～1，方便解釋每一項加了多少分。 */
export function pairFeatures(a, b, ctx) {
  const rel = invRelation(a.inv, b.inv);
  const same = ctx.cl[a.i] === ctx.cl[b.i];
  const amtSame = a.amount === b.amount;
  const dInv = a.invDate !== null && b.invDate !== null ? Math.abs(a.invDate - b.invDate) : null;
  const gap = a.payDate !== null && b.payDate !== null ? Math.abs(a.payDate - b.payDate) : null;
  const pa = partOf(a.memo), pb = partOf(b.memo);
  const freq = ctx.amtFreq.get(a.amount) || 1;
  const round = a.amount % 100000 === 0;
  const near = !amtSame && !isTax(a.amount, b.amount) && Math.abs(a.amount - b.amount) <= Math.min(a.amount, b.amount) * 0.12;
  const f = {
    inv_exact: rel === 'exact' || rel === 'format' ? 1 : 0,
    inv_confus: rel === 'confus' ? 1 : 0,
    inv_suffix: rel === 'suffix' ? 1 : 0,
    inv_typo: rel === 'swap' || rel === 'gap' ? 1 : 0,
    inv_sub: rel === 'sub' ? 1 : 0,
    inv_missing: rel === 'missing' ? 1 : 0,
    inv_seq: rel === 'seq' ? 1 : 0,
    inv_diff: rel === 'diff' ? 1 : 0,
    vendor_diff: same ? 0 : 1 - ctx.sim(a, b),
    amt_tax: !amtSame && isTax(a.amount, b.amount) ? 1 : 0,
    amt_near: near ? 1 : 0, // 差一點點（多加運費、手續費）
    amt_other: !amtSame && !near && !isTax(a.amount, b.amount) ? 1 : 0,
    invdate_same: dInv === 0 ? 1 : 0,
    invdate_far: dInv === null ? 0 : clamp(dInv / 30),
    pay_near: gap === null ? 0 : clamp(1 - gap / 90),
    recurring: ctx.recurring(a, b) ? 1 : 0,
    installment: ctx.pack.installments && pa && pb && pa !== pb ? 1 : 0,
    vendor_repeat: same && amtSame ? ctx.repeat(a, b) : 0,
    inv_reused: same && (rel === 'exact' || rel === 'format') ? ctx.reused(a) : 0,
    common_amt: clamp(Math.log10(freq) / 2),
    round_amt: round ? 1 : 0,
  };
  return { f, rel, same, amtSame, dInv, gap, pa, pb };
}

function makeCtx(rows, pack) {
  const { cluster: cl, keys, ent } = resolveVendors(rows);
  const amtFreq = new Map(), series = new Map(), byCl = new Map();
  rows.forEach((r, i) => {
    r.i = i;
    if (r.amount === null) return;
    amtFreq.set(r.amount, (amtFreq.get(r.amount) || 0) + 1);
    push(series, cl[i] + '|' + r.amount, r);
    push(byCl, cl[i], r);
  });
  const recCache = new Map();
  // 固定時間付固定金額（房租、月費）：至少三次，而且間隔差不多
  const recurring = (a, b) => {
    if (cl[a.i] !== cl[b.i] || a.amount !== b.amount) return false;
    const k = cl[a.i] + '|' + a.amount;
    let per = recCache.get(k);
    if (per === undefined) {
      const ds = [...new Set(series.get(k).map((r) => r.payDate ?? r.invDate).filter((d) => d !== null))].sort((x, y) => x - y);
      per = 0;
      if (ds.length >= 3) {
        const gaps = ds.slice(1).map((d, j) => d - ds[j]).filter((g) => g >= 5).sort((x, y) => x - y);
        const med = gaps[Math.floor(gaps.length / 2)];
        if (gaps.length >= 2 && med >= 5 && gaps.filter((g) => Math.abs(g - med) <= Math.max(3, med * 0.2)).length >= gaps.length * 0.6) per = med;
      }
      recCache.set(k, per);
    }
    if (!per) return false;
    const da = a.payDate ?? a.invDate, db = b.payDate ?? b.invDate;
    if (da === null || db === null) return false;
    const q = Math.abs(da - db) / per;
    return Math.round(q) >= 1 && Math.abs(q - Math.round(q)) <= 0.25;
  };
  const simCache = new Map();
  const sim = (a, b) => {
    const k = keys[a.i] + '\u0001' + keys[b.i];
    let s = simCache.get(k);
    if (s === undefined) simCache.set(k, (s = nameSim(ent.get(keys[a.i]).norm, ent.get(keys[b.i]).norm)));
    return s;
  };
  // 這家本來就常出現同樣金額（固定單價），金額一樣就不稀奇
  const repeat = (a, b) => {
    const l = series.get(cl[a.i] + '|' + a.amount); let n = 0;
    const na = normInv(a.inv), nb = normInv(b.inv);
    for (const r of l) { if (r === a || r === b) continue; const x = normInv(r.inv); if (!x || (x !== na && x !== nb)) n++; if (n >= 8) break; }
    return clamp(Math.log2(n + 1) / 3);
  };
  // 這家習慣把同一個號碼（採購單號）用在好幾筆不同金額上，單號一樣就不稀奇
  const reuse = new Map();
  const reused = (a) => {
    const c = cl[a.i]; let v = reuse.get(c);
    if (v === undefined) {
      const m = new Map(); let n = 0;
      for (const r of byCl.get(c)) { if (r.amount <= 0 || isBlankInv(r.inv)) continue; const k = normInv(r.inv); const s = m.get(k); if (!s) m.set(k, new Set([r.amount])); else s.add(r.amount); n++; }
      let multi = 0; for (const s of m.values()) if (s.size > 1) multi++;
      v = n < 4 ? 0 : clamp((multi / m.size) * 2); reuse.set(c, v);
    }
    return v;
  };
  return { rows, pack, repeat, reused, cl, keys, ent, amtFreq, series, byCl, recurring, sim };
}

/** 找出值得比較的付款對。18 萬筆不可能兩兩全比，所以先分桶。 */
export function candidatePairs(rows, ctx, isTarget) {
  const pairs = new Map();
  const add = (x, y) => {
    if (x === y || x.amount <= 0 || y.amount <= 0) return;
    if (x.cur && y.cur && x.cur !== y.cur) return; // 幣別不同，數字一樣也沒意義
    const [a, b] = x.i < y.i ? [x, y] : [y, x];
    if (!isTarget(a) && !isTarget(b)) return;
    pairs.set(a.i * rows.length + b.i, [a, b]);
  };
  const byInv = new Map(), byClTaxInv = new Map();
  for (const r of rows) {
    if (r.amount === null || r.amount <= 0) continue;
    if (!isBlankInv(r.inv)) {
      const s = skelInv(r.inv);
      if (s.length >= 3) push(byInv, s, r);
    }
  }
  // 1. 同一家、同金額：各跟時間最近的幾筆比
  for (const list of ctx.series.values()) {
    if (list.length < 2 || list[0].amount <= 0) continue;
    const s = list.length > 2 ? [...list].sort((a, b) => (a.payDate ?? 0) - (b.payDate ?? 0) || a.i - b.i) : list;
    const w = list.length > 60 ? 4 : 12;
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < Math.min(s.length, i + 1 + w); j++) add(s[i], s[j]);
  }
  // 2. 單號一樣（或長得像）：同一家，或金額也一樣
  for (const list of byInv.values()) {
    if (list.length < 2) continue;
    if (list.length <= 40) {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (ctx.cl[a.i] === ctx.cl[b.i] || a.amount === b.amount) add(a, b);
      }
    } else {
      const sub = new Map();
      for (const r of list) { push(sub, 'c' + ctx.cl[r.i], r); push(sub, 'a' + r.amount, r); }
      for (const l of sub.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < Math.min(l.length, i + 6); j++) add(l[i], l[j]);
    }
  }
  return [...pairs.values()];
}

/** 有沒有一筆負數把前一筆沖掉了 */
function reversedBetween(a, b, ctx) {
  const neg = ctx.series.get(ctx.cl[a.i] + '|' + -a.amount);
  if (!neg) return false;
  const pos = ctx.series.get(ctx.cl[a.i] + '|' + a.amount) || [];
  const inv = normInv(a.inv);
  const match = neg.filter((n) => isBlankInv(n.inv) || isBlankInv(a.inv) || normInv(n.inv).startsWith(inv) || inv.startsWith(normInv(n.inv)) || pos.length === 2);
  return match.length > 0;
}

const REL_TEXT = {
  exact: '單號一模一樣', format: '單號只差符號或大小寫', confus: '單號只差長得像的字（例如 O 和 0）',
  suffix: '單號只是後面多了一點東西', swap: '單號有兩個字對調', gap: '單號少打或多打一個字', sub: '單號只差一個字',
  missing: '有一筆沒寫單號',
};

export function explainPair(a, b, info, ctx) {
  const why = [], but = [];
  if (REL_TEXT[info.rel]) why.push(REL_TEXT[info.rel]);
  if (info.amtSame) why.push('金額完全相同'); else if (info.f.amt_tax) why.push('金額剛好差 5%，像是一筆含稅、一筆未稅'); else if (info.f.amt_near) why.push(`金額只差 ${fmtMoney(Math.abs(a.amount - b.amount))}，像是多加了運費或手續費`);
  if (info.same && ctx.keys[a.i] !== ctx.keys[b.i]) why.push('兩個廠商名稱其實是同一家');
  if (!info.same) but.push('廠商名稱不同，可能是兩家公司');
  if (info.dInv === 0) why.push('發票日期同一天');
  if (info.gap !== null && info.gap <= 45) why.push(info.gap === 0 ? '同一天付' : `只隔 ${info.gap} 天`);
  if (info.f.recurring) but.push('這家固定時間付同樣金額，可能是月費');
  if (info.f.installment) but.push('備註寫的期數不同，可能是分期');
  if (info.rel === 'seq' || info.rel === 'diff') but.push('單號不同');
  if (info.f.round_amt || info.f.common_amt > 0.5) but.push('這個金額很常見，可能只是巧合');
  if (info.f.vendor_repeat > 0.3) but.push('這家常常出現同樣金額');
  if (info.f.inv_reused > 0.3) but.push('這家習慣同一個單號分好幾次請款');
  if (info.dInv !== null && info.dInv > 20) but.push(`發票日期差 ${info.dInv} 天`);
  return { why, but };
}

function scanDup(rows, ctx, isTarget, out) {
  const best = new Map();
  for (const [a, b] of candidatePairs(rows, ctx, isTarget)) {
    const info = pairFeatures(a, b, ctx);
    const p = predict(info.f);
    if (p < CHECK_AT) continue;
    if (reversedBetween(a, b, ctx)) { out.settled++; continue; }
    // 告警掛在比較晚的那筆；歷史和這批比，一定掛在這批
    const late = a.kind !== b.kind ? (a.kind === 'run' ? a : b) : (b.payDate ?? 0) < (a.payDate ?? 0) ? a : b;
    const early = late === a ? b : a;
    const cur = best.get(late.i);
    if (!cur || p > cur.p) best.set(late.i, { p, early, late, info });
  }
  for (const { p, early, late, info } of best.values()) {
    const { why, but } = explainPair(early, late, info, ctx);
    out.alerts.push({
      type: 'dup', level: p >= HOLD_AT ? 'hold' : 'check', score: p, row: late.i, other: early.i, rel: info.rel, features: info.f,
      atRisk: Math.min(early.amount, late.amount), title: early.kind === 'history' && late.kind === 'run' ? '這筆可能已經付過' : '這兩筆可能是同一張帳單',
      why, but, action: '翻出兩張原始單據對一次。是同一張就取消這筆，不是就按「放行」。',
    });
  }
  return best;
}

/** 拆開付：一張 10 萬的帳單，已付整筆，又分兩筆各付一次（或反過來） */
function scanSplit(rows, ctx, isTarget, out, taken) {
  for (const list of ctx.byCl.values()) {
    if (list.length < 3 || list.length > 3000) continue;
    const base = new Map();
    for (const r of list) {
      if (r.amount <= 0 || isBlankInv(r.inv)) continue;
      const h = r.inv.toUpperCase().trim().replace(/[-_/ ]*([A-F]|\d|\(\d\)|[甲乙丙])$/, '');
      const full = normInv(r.inv), cut = normInv(h);
      push(base, full, { r, whole: true });
      if (cut !== full && cut.length >= 4) push(base, cut, { r, whole: false });
    }
    for (const g of base.values()) {
      const wholes = g.filter((x) => x.whole).map((x) => x.r), parts = g.filter((x) => !x.whole).map((x) => x.r);
      if (!wholes.length || parts.length < 2 || parts.length > 6) continue;
      const sum = parts.reduce((s, r) => s + r.amount, 0);
      const w = wholes.find((x) => Math.abs(x.amount - sum) <= 100);
      if (!w) continue;
      const all = [w, ...parts];
      if (!all.some(isTarget)) continue;
      const targets = all.filter(isTarget).sort((x, y) => (y.payDate ?? 0) - (x.payDate ?? 0) || y.i - x.i);
      const late = targets[0], other = late === w ? parts[0] : w;
      if (taken.has(late.i)) continue;
      taken.set(late.i, 1);
      out.alerts.push({
        type: 'dup', sub: 'split', level: 'hold', score: 0.93, row: late.i, other: other.i, group: all.map((r) => r.i), rel: 'suffix',
        atRisk: w.amount, title: '整筆付過，又拆開付一次',
        why: [`${parts.length} 筆小的加起來剛好等於 ${fmtMoney(w.amount)}`, '單號開頭相同'], but: [],
        action: '確認這張帳單是分次付，還是已經整筆付過。',
      });
    }
  }
}

function scanPayee(rows, ctx, isTarget, out) {
  const hasAcct = rows.some((r) => normAcct(r.acct));
  const order = [...rows].filter((r) => r.amount > 0).sort((a, b) => (a.kind === b.kind ? (a.payDate ?? 0) - (b.payDate ?? 0) || a.i - b.i : a.kind === 'history' ? -1 : 1));
  const seen = new Map(); // 廠商 -> Map(帳號 -> {n, last})
  const owner = new Map(); // 帳號 -> 廠商
  const known = new Map(); // 歷史裡出現過的廠商
  for (const r of rows) if (r.kind === 'history' && !known.has(ctx.cl[r.i])) known.set(ctx.cl[r.i], r);
  const nHist = known.size;
  const flagged = new Set();
  for (const r of order) {
    const c = ctx.cl[r.i], acct = normAcct(r.acct);
    if (hasAcct && acct) {
      const m = seen.get(c);
      if (isTarget(r) && m && m.size && !m.has(acct)) {
        const total = [...m.values()].reduce((s, x) => s + x.n, 0);
        const [oldAcct, old] = [...m.entries()].sort((x, y) => y[1].last - x[1].last)[0];
        const why = [`過去 ${total} 次都付到尾號 ${oldAcct.slice(-4)}，這次變成 ${acct.slice(-4)}`], but = [];
        let s = total >= 2 ? 0.75 : 0.55;
        const own = owner.get(acct);
        if (own && own !== c) { s += 0.2; why.push(`這個新帳號，以前是付給「${ctx.ent.get(own).name}」的`); }
        const hist = (ctx.byCl.get(c) || []).filter((x) => x.kind === 'history' && x.amount > 0).map((x) => x.amount).sort((x, y) => x - y);
        if (hist.length >= 3 && r.amount > hist[hist.length - 1] * 1.5) { s += 0.1; why.push('金額也比以前任何一次都大'); }
        if (isUrgent(r.memo)) { s += 0.12; why.push('備註在催你快點付'); }
        if (acct.slice(0, 3) !== oldAcct.slice(0, 3)) { s += 0.05; why.push('連銀行都換了'); }
        but.push('廠商真的可能換帳號，打一通電話就知道');
        s = Math.min(0.99, s);
        const key = c + '|' + acct;
        if (!flagged.has(key)) {
          flagged.add(key);
          out.alerts.push({
            type: 'payee', level: s >= 0.75 ? 'hold' : 'check', score: s, row: r.i, other: old.row, atRisk: r.amount, title: '收款帳號跟以前不一樣', why, but,
            action: '打電話問廠商。用你以前就有的電話，不要用這次信件裡的電話。',
          });
        } else {
          out.alerts.push({ type: 'payee', level: s >= 0.75 ? 'hold' : 'check', score: s, row: r.i, other: old.row, atRisk: r.amount, title: '收款帳號跟以前不一樣', why, but, action: '同一個新帳號的另一筆，跟前一筆一起確認。' });
        }
      }
      if (r.kind === 'history' || !isTarget(r) || !m || m.has(acct)) {
        const mm = m || new Map(); if (!m) seen.set(c, mm);
        const x = mm.get(acct) || { n: 0, last: 0, row: r.i }; x.n++; x.last = r.payDate ?? 0; x.row = r.i; mm.set(acct, x);
        if (!owner.has(acct)) owner.set(acct, c);
      }
    }
    // 名字很像舊廠商的「新」廠商
    if (isTarget(r) && r.kind === 'run' && nHist && !known.has(c)) {
      const name = normName(r.vendor);
      if (name.length < 2) continue;
      let hit = null;
      for (const [kc, kr] of known) {
        const kn = ctx.ent.get(ctx.keys[kr.i]).norm;
        if (nameOneOff(name, kn) || (name === kn && hasHomoglyph(r.vendor)) || (name === kn && kc !== c)) { hit = kr; break; }
      }
      if (hit) {
        const homo = hasHomoglyph(r.vendor);
        out.alerts.push({
          type: 'payee', sub: 'lookalike', level: 'hold', score: 0.9, row: r.i, other: hit.i, atRisk: r.amount, title: '很像舊廠商，但不是同一家',
          why: [homo ? '名字裡混了外國字母，看起來一樣其實不同' : name === normName(hit.vendor) ? `名字跟「${hit.vendor}」一樣，統編卻不同` : `名字跟「${hit.vendor}」只差一個字`, '以前沒有付過這一家'],
          but: ['也可能只是打錯字'], action: '查統一編號，確認是不是同一家公司。',
        });
      }
    }
  }
}

/** 單張都付過了，月底又照供應商的對帳單整包付一次 */
function scanStatement(rows, ctx, isTarget, out, taken) {
  for (const r of rows) {
    if (r.kind !== 'run' || r.amount <= 0 || taken.has(r.i)) continue;
    const h = (ctx.byCl.get(ctx.cl[r.i]) || []).filter((x) => x.kind === 'history' && x.amount > 0 && (x.cur || '') === (r.cur || '') && (r.payDate === null || x.payDate === null || r.payDate - x.payDate <= 150)).sort((a, b) => (a.payDate ?? 0) - (b.payDate ?? 0)).slice(-120);
    if (h.length < 2) continue;
    let hit = null, near = 0;
    for (let i = 0; i < h.length; i++) {
      let sum = h[i].amount;
      for (let j = i + 1; j < Math.min(h.length, i + 12); j++) {
        sum += h[j].amount;
        if (Math.abs(sum - r.amount) <= r.amount * 0.05) near++;
        if (sum === r.amount && !hit) hit = h.slice(i, j + 1);
        if (sum > r.amount * 1.05) break;
      }
    }
    // 組合很多時，總會有一組湊巧加起來一樣。估計湊巧的機會，超過 2% 就不報。
    // 金額都是某個單價的倍數時（例如 12.5 的倍數）特別容易湊巧，所以用最大公因數當刻度。
    const step = hit ? hit.reduce((g, x) => gcd(g, x.amount), 0) : 1;
    if (hit && (near * step) / (r.amount * 0.1) > 0.02) continue;
    // 整數金額很容易湊巧，只收三筆以上，或金額有零頭
    if (!hit || (hit.length < 3 && r.amount % 10000 === 0) || new Set(hit.map((x) => x.amount)).size === 1) continue;
    taken.set(r.i, 1);
    out.alerts.push({
      type: 'dup', sub: 'statement', level: hit.length >= 3 && r.amount % 10000 ? 'hold' : 'check', score: hit.length >= 3 && r.amount % 10000 ? 0.9 : 0.6, row: r.i, other: hit[hit.length - 1].i, group: [r.i, ...hit.map((x) => x.i)], rel: 'diff', atRisk: r.amount,
      title: '像是照對帳單整包又付一次', why: [`剛好等於之前付過的 ${hit.length} 筆加起來`, `那 ${hit.length} 筆是 ${fmtDate(hit[0].payDate)} 到 ${fmtDate(hit[hit.length - 1].payDate)} 付的`], but: ['也可能只是湊巧'],
      action: '看這張是新的帳單，還是供應商寄來的月底對帳單。',
    });
  }
}

function amountStats(ctx, c, histOnly) {
  const cache = (ctx.amtCache ??= new Map()), k = c + (histOnly ? '|h' : '|a');
  let st = cache.get(k);
  if (!st) {
    const l = (ctx.byCl.get(c.split('\u0002')[0]) || []).filter((x) => x.amount > 0 && (!histOnly || x.kind === 'history') && (x.cur || '') === c.split('\u0002')[1]);
    st = { v: Float64Array.from(l, (x) => x.amount).sort(), by: new Map(l.map((x) => [x.amount, x])) };
    cache.set(k, st);
  }
  return st;
}

function scanAmount(rows, ctx, isTarget, out) {
  for (const r of rows) {
    if (!isTarget(r) || r.amount === null || r.amount <= 0) continue;
    if (r.ref !== null && r.ref !== undefined && r.ref > 0 && r.ref !== r.amount) {
      const d = r.amount - r.ref, q = r.amount / r.ref;
      if (d < 0 && -d <= 10000) continue; // 少付一點點，多半是匯費內扣
      if (d < 0 && !digitsSwapped(r.amount, r.ref)) continue; // 少付：分期或折讓，不會多賠錢
      const zero = [10, 100].some((k) => Math.abs(q - k) < 1e-9);
      const swap = digitsSwapped(r.amount, r.ref);
      const why = [`帳單是 ${fmtMoney(r.ref)}，準備付 ${fmtMoney(r.amount)}`];
      if (zero) why.push('剛好是 ' + Math.round(q) + ' 倍，像是多打了 0'); else if (swap) why.push('有兩個數字對調');
      if (d <= 100 && !swap) continue;
      out.alerts.push({ type: 'amount', level: 'hold', score: zero || swap ? 0.98 : 0.88, row: r.i, other: null, atRisk: Math.max(d, 0) || Math.abs(d), title: '付款金額跟帳單不一樣', why, but: isTax(r.amount, r.ref) ? ['剛好差 5%，可能是含稅和未稅'] : [], action: '以帳單為準，改好金額再付。' });
      continue;
    }
    const st = amountStats(ctx, ctx.cl[r.i] + '\u0002' + (r.cur || ''), r.kind === 'run');
    // 健檢時自己也在名單裡，拿掉自己再算
    const n = st.v.length - (r.kind === 'run' ? 0 : 1);
    if (n < 5) continue;
    const max = r.kind !== 'run' && r.amount === st.v[n] ? st.v[n - 1] : st.v[Math.min(n, st.v.length - 1)];
    const med = st.v[n >> 1], p10 = st.v[Math.floor(n * 0.1)];
    if (r.amount <= max * 3 || r.amount < med * 6) continue;
    for (const k of [10, 100]) {
      const t = r.amount / k;
      const twin = st.by.get(t);
      if (twin || (t >= p10 * 0.8 && t <= max * 1.1)) {
        out.alerts.push({
          type: 'amount', level: twin ? 'hold' : 'check', score: twin ? 0.92 : 0.6, row: r.i, other: twin ? twin.i : null, atRisk: r.amount - Math.round(t), title: '金額可能多打了 0',
          why: [`這家平常付 ${fmtMoney(med)} 左右，最多 ${fmtMoney(max)}，這次是 ${fmtMoney(r.amount)}`, twin ? `少 ${k === 10 ? '一個' : '兩個'} 0，就跟 ${fmtDate(twin.payDate)} 那筆一模一樣` : `少 ${k === 10 ? '一個' : '兩個'} 0，就落在平常的範圍`],
          but: twin ? [] : ['也可能是一次大採購'], action: '翻出帳單，數一下有幾個 0。',
        });
        break;
      }
    }
  }
}

/**
 * history：以前付過的；run：這次準備付的。
 * run 給空陣列就是「健檢」：直接在歷史裡找已經付錯的。
 */
export function scan(history, run, { pack = DEFAULT_PACK } = {}) {
  const t0 = performance.now();
  const rows = [];
  for (const r of history) rows.push({ ...r, kind: 'history' });
  for (const r of run) rows.push({ ...r, kind: 'run' });
  const audit = run.length === 0;
  const isTarget = (r) => audit || r.kind === 'run';
  const ctx = makeCtx(rows, pack);
  const out = { alerts: [], settled: 0 };
  const taken = scanDup(rows, ctx, isTarget, out);
  scanSplit(rows, ctx, isTarget, out, taken);
  scanStatement(rows, ctx, isTarget, out, taken);
  scanPayee(rows, ctx, isTarget, out);
  scanAmount(rows, ctx, isTarget, out);
  out.alerts.sort((a, b) => LEVELS[b.level] - LEVELS[a.level] || b.atRisk - a.atRisk);
  out.alerts.forEach((a, n) => { a.id = `${a.type}-${a.row}-${n}`; });
  // 同一家一次跳很多則一樣的，多半是記帳習慣（例如一張帳單固定拆兩行）。收成一疊，問一次就好。
  const per = new Map();
  for (const a of out.alerts) if (a.type === 'dup') push(per, ctx.cl[a.row] + '|' + a.level, a);
  for (const [k, l] of per) if (l.length >= 8) l.forEach((a, n) => { a.stack = k; a.stackSize = l.length; a.stackTop = n === 0; });
  const target = rows.filter(isTarget);
  // 第一次付的廠商：不算有問題，但假廠商一定會出現在這份名單裡，所以列出來給人確認
  const metBefore = new Set(rows.filter((r) => r.kind === 'history').map((r) => ctx.cl[r.i])), firstTime = new Map();
  if (!audit && metBefore.size >= 5) for (const r of target) if (r.amount > 0 && !metBefore.has(ctx.cl[r.i])) firstTime.set(ctx.cl[r.i], r.i);
  // 不同幣別不能直接加，金額只加最常見的那一種，其他另外列
  const curs = new Map(); for (const r of target) curs.set(r.cur || '', (curs.get(r.cur || '') || 0) + 1);
  const main = [...curs].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  const worst = new Map();
  for (const a of out.alerts) if (!worst.has(a.row)) worst.set(a.row, a);
  return {
    rows, alerts: out.alerts, firstTime: [...firstTime.values()], settled: out.settled, audit, pack: pack.id,
    stats: {
      history: history.length, run: run.length, checked: target.length,
      cur: main, otherCur: [...curs.keys()].filter((c) => c !== main),
      total: target.filter((r) => (r.cur || '') === main).reduce((s, r) => s + Math.max(0, r.amount ?? 0), 0),
      hold: [...worst.values()].filter((a) => a.level === 'hold').length,
      check: [...worst.values()].filter((a) => a.level === 'check').length,
      atRisk: [...worst.values()].filter((a) => a.level === 'hold' && (rows[a.row].cur || '') === main).reduce((s, a) => s + a.atRisk, 0),
      cards: out.alerts.filter((a) => !a.stack || a.stackTop).length,
      ms: performance.now() - t0,
    },
  };
}
export { makeCtx };
