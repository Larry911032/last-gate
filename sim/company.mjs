// 模擬一家台灣中型製造商的付款紀錄。全部是編的，跟任何真實公司無關。
// 每一筆都有 bill（真正屬於哪張帳單）。兩筆 bill 相同＝重複付。
import { rng } from './rng.mjs';

const A = ['河晟', '群曜', '禾鉅', '沐川', '晉澄', '宥盛', '嵐谷', '瑞杉', '昕越', '朔風', '霽光', '翊田', '柏逸', '泓岳', '沅昇', '璟禾', '拓岑', '曜石', '楷峰', '辰嶼', '浚豪', '澔成', '苡安', '翰陞', '喬嶺', '岱青', '旭穗', '芮泰', '頌揚', '謙禾'];
const B = ['精密', '五金', '包材', '化工', '物流', '電機', '模具', '企業', '實業', '鋼鐵', '塑膠', '自動化', '環保', '資訊', '印刷'];
const S = ['股份有限公司', '有限公司', '有限公司', '企業社'];
const EN1 = ['Norvane', 'Kestrel', 'Halden', 'Ostrava', 'Bramwell', 'Tilia', 'Quarrington', 'Sundby', 'Marrow Lane', 'Pellworm'];
const EN2 = ['Tooling', 'Bearings', 'Polymers', 'Drives', 'Freight', 'Coatings', 'Seals', 'Sensors', 'Optics'];
const ES = ['Co., Ltd.', 'GmbH', 'Inc.', 'Ltd.'];
const day0 = Math.round(Date.UTC(2025, 11, 1) / 864e5);

export function makeCompany(seed, { vendors = 60, months = 12, errors = 30, runDays = 10, rate = 1, contracts = 3, dirty = false, kindsOnly = null, oneCur = false } = {}) {
  const R = rng(seed);
  const vs = [], used = new Set();
  for (let i = 0; i < vendors; i++) {
    let name; const foreign = i % 7 === 3;
    do { name = foreign ? R.pick(EN1) + ' ' + R.pick(EN2) + ' ' + R.pick(ES) : R.pick(A) + R.pick(B) + R.pick(S); } while (used.has(foreign ? name.split(' ').slice(0, 2).join() : name.slice(0, 4)));
    used.add(foreign ? name.split(' ').slice(0, 2).join() : name.slice(0, 4));
    const kind = i < Math.ceil(vendors * 0.08) ? 'rent' : R.pick(['goods', 'goods', 'goods', 'fixed', 'fixed', 'service']);
    vs.push({
      id: 'V' + String(1001 + i), name, foreign, kind, tax: foreign ? '' : '0' + R.digits(7),
      acct: (foreign ? 'XX' + R.digits(2) + '-' : '99' + R.int(0, 9) + '-') + R.digits(foreign ? 14 : 12),
      base: Math.round(Math.exp(R.norm() * 0.9 + (kind === 'rent' ? 10.6 : 10.2))), unit: R.pick([85, 120, 340, 450, 1200, 2600]) * 100,
      style: dirty ? R.pick(['tw', 'inv', 'num', 'ym', 'short', 'short', 'po', 'none', 'none']) : foreign ? R.pick(['inv', 'num', 'ym']) : R.pick(['tw', 'tw', 'tw', 'inv', 'none']),
      seq: R.int(300, 9800), sh: R.int(1, 240), po: 'PO' + R.digits(5),
      per: R.int(1, 5) * rate, cur: foreign && !oneCur ? 'USD' : 'TWD', terms: R.pick([15, 30, 30, 45, 60]),
      phone: foreign ? '+00 ' + R.digits(8) : '0' + R.int(2, 8) + '-0000-' + R.digits(4),
    });
  }
  const rows = []; let bill = 0;
  const invOf = (v, d) => {
    v.seq += R.int(1, 4);
    if (v.style === 'tw') return R.letters(2) + '-' + R.digits(8);
    if (v.style === 'inv') return 'INV-' + String(v.seq).padStart(5, '0');
    if (v.style === 'short') return String((v.sh += 1));
    if (v.style === 'po') { if (R.p(0.15)) v.po = 'PO' + R.digits(5); return v.po; } // 同一張採購單分很多次付，正常
    if (v.style === 'num') return String(70000 + v.seq);
    if (v.style === 'ym') { const x = new Date(d * 864e5); return `${x.getUTCFullYear()}${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(v.seq % 1000).padStart(3, '0')}`; }
    return '';
  };
  const row = (v, d, amount, o = {}) => {
    const r = { vendorId: v.id, vendor: v.name, taxId: v.tax, acct: v.acct, cur: v.cur, inv: invOf(v, d), invDate: d, payDate: d + v.terms + R.int(-2, 4), amount, ref: amount, memo: '', bill: 'b' + ++bill, truth: '', ...o };
    rows.push(r); return r;
  };
  const end = day0 + months * 30;
  const goods = ['原料', '刀具', '包材', '零件加工', '運費', '維修', '耗材', '檢測費'];
  for (const v of vs) {
    if (v.kind === 'rent') {
      const amt = Math.round(v.base / 500) * 50000 || 1500000;
      for (let m = 0; m < months; m++) { const d = day0 + m * 30 + 1, mm = new Date(d * 864e5).getUTCMonth() + 1; row(v, d, amt, { inv: R.p(0.5) ? '' : invOf(v, d), payDate: d + 4 + R.int(0, 2), memo: `${mm}月份` + R.pick(['租金', '服務費']) }); }
      continue;
    }
    for (let d = day0 + R.int(0, 20); d < end; d += Math.max(2, Math.round((30 / v.per) * (0.5 + R.f())))) {
      const amt = v.kind === 'fixed' ? v.unit * R.pick([10, 20, 20, 50, 100]) : v.kind === 'service' ? Math.round((v.base * (0.6 + R.f())) / 100) * 10000 : Math.round(v.base * 100 * Math.exp(R.norm() * 0.5));
      const r = row(v, d, Math.max(30000, amt), { memo: R.pick(goods) });
      if (v.kind === 'fixed' && R.p(0.12)) row(v, d, r.amount, { memo: r.memo }); // 同一天兩張一樣金額的帳單，正常
      if (R.p(0.012)) row(v, d + 6, -Math.round(r.amount * 0.1), { memo: '折讓', inv: r.inv });
    }
  }
  // 分期付款：同一個合約編號、同樣金額，備註寫第幾期（正常，但很像重複付）
  for (let k = 0; k < contracts; k++) {
    const v = R.pick(vs.filter((x) => x.kind === 'service' || x.kind === 'goods')), n = R.pick([3, 4]), amt = R.int(8, 40) * 1000000;
    const inv = 'C' + R.digits(6), s = day0 + R.int(20, Math.max(21, months * 30 - 200));
    for (let q = 0; q < n; q++) row(v, s, amt, { inv, payDate: s + 30 + q * R.pick([30, 45]), memo: `設備款 第${q + 1}期` });
  }
  // 付錯、沖銷、重付（公司自己已經修好了）
  for (let k = 0; k < 2; k++) {
    const r = R.pick(rows.filter((x) => x.amount > 0 && x.inv));
    rows.push({ ...r, payDate: r.payDate + 7, truth: 'settled' }, { ...r, amount: -r.amount, ref: -r.amount, payDate: r.payDate + 12, memo: '沖銷重複付款', truth: 'settled' });
  }

  if (dirty) {
    // 小額固定費用：一週好幾次、金額一樣、沒單號（規費、快遞、停車），正常
    for (const v of R.shuffle(vs).slice(0, 4)) { const amt = R.pick([50, 80, 100, 150, 500]) * 100; for (let d = day0; d < end; d += R.int(2, 9)) row(v, d, amt, { inv: '', memo: R.pick(['規費', '快遞', '']) }); }
  }
  rows.sort((a, b) => a.payDate - b.payDate);
  const cut = rows[rows.length - 1].payDate - runDays - 70;
  const runStart = cut, runEnd = cut + runDays;
  const base = rows.filter((r) => r.payDate < runEnd);
  const isRun = (r) => r.payDate >= runStart;
  const pool = base.filter((r) => r.amount > 0 && !r.truth && !isRun(r) && r.payDate > runStart - 150);
  const inject = [];
  const kinds = R.shuffle(Array.from({ length: errors }, (_, i) => (kindsOnly ?? KINDS)[i % (kindsOnly ?? KINDS).length]));
  const touched = new Set();
  for (const k of kinds) {
    const src = R.pick(pool.filter((r) => !touched.has(r)));
    if (!src) break; touched.add(src);
    const v = vs.find((x) => x.id === src.vendorId);
    const out = mutate(k, src, v, R, vs);
    if (!out) continue;
    for (const o of [].concat(out)) { if (dirty && !['zero', 'swap', 'zero2'].includes(k)) { if (R.p(0.4)) o.invDate += R.int(-6, 25); if (R.p(0.3)) o.memo = ''; } o.payDate = runStart + R.int(0, runDays - 1); inject.push(o); }
  }
  // 廠商真的換了帳號（不是詐騙，但一樣要打電話確認）
  const real = R.pick(base.filter((r) => isRun(r) && r.amount > 0));
  if (real) { real.acct = '998-' + R.digits(12); real.truth = 'acct_real'; }
  if (dirty) {
    // 每家公司匯出的欄位不一樣齊
    const noDate = R.p(0.35), noMemo = R.p(0.3), noTax = R.p(0.4), noAcct = R.p(0.4);
    for (const r of [...base, ...inject]) { if (noDate) r.invDate = null; if (noMemo) r.memo = ''; if (noTax) r.taxId = ''; if (noAcct) r.acct = ''; }
  }
  const history = base.filter((r) => !isRun(r));
  const run = R.shuffle([...base.filter(isRun), ...inject]);
  return { vendors: vs, history, run };
}

export const KINDS = ['same', 'format', 'confus', 'typo', 'suffix', 'alias', 'tax', 'noinv', 'ship', 'date', 'acct', 'acct', 'lookalike', 'zero', 'zero2', 'swap'];

function mutate(k, r, v, R, vs) {
  const c = { ...r, truth: k };
  const s = r.inv;
  switch (k) {
    case 'same': return s ? c : null;
    case 'format': if (!s) return null; c.inv = s.includes('-') ? (R.p(0.5) ? s.replace('-', '') : s.replace('-', ' ').toLowerCase()) : s.slice(0, 3) + '-' + s.slice(3); return c;
    case 'confus': if (!/[015]/.test(s)) return null; c.inv = s.replace(/0/, 'O').replace(/1/, 'I'); return c;
    case 'typo': { if (s.length < 6) return null; let i = R.int(s.length - 5, s.length - 2); if (s[i] === s[i + 1]) return null; c.inv = s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2); return c; }
    case 'suffix': if (!s) return null; c.inv = s + R.pick(['A', '-1', ' 補', 'R']); return c;
    case 'alias': { if (!s) return null; c.vendorId = 'V9' + R.digits(3); c.vendor = v.foreign ? v.name.replace(/(Co\., Ltd\.|GmbH|Inc\.|Ltd\.)$/, '').trim() : v.name.replace('股份有限公司', '(股)公司').replace('有限公司', ''); if (R.p(0.5)) c.taxId = ''; return c; }
    case 'tax': if (!s || r.amount < 100000) return null; c.amount = Math.round((r.amount * 1.05) / 100) * 100; c.ref = c.amount; return c;
    case 'ship': if (!s || r.amount < 300000 || v.style === 'po') return null; c.amount = c.ref = r.amount + R.int(1, 60) * 1000; if (c.amount > r.amount * 1.12) return null; return c;
    case 'date': if (!s) return null; c.invDate += R.pick([-30, 30, 31, 60, 10, 9]); return c;
    case 'noinv': if (v.kind === 'rent' || v.kind === 'fixed') return null; c.inv = ''; return c;
    case 'acct': { c.bill = 'x' + R.digits(9); c.inv = s ? s.slice(0, -4) + R.digits(4) : ''; c.invDate += 25; c.amount = c.ref = Math.round((r.amount * (0.8 + R.f())) / 100) * 100; c.acct = '99' + R.int(0, 9) + '-' + R.digits(12); if (R.p(0.4)) c.memo = '急件 請今天內匯出'; return c; }
    case 'lookalike': { if (v.foreign) { c.vendor = v.name.replace('a', 'а').replace('o', 'о'); if (c.vendor === v.name) return null; } else { const t = { 精: '晶', 晟: '晠', 企: '全', 密: '蜜', 鋼: '綱', 禾: '和', 物: '勿', 五: '伍', 電: '雷', 包: '泡', 化: '華', 模: '摸', 實: '寶', 環: '還', 塑: '朔', 自: '白', 資: '姿', 印: '卬' }; const ch = [...v.name].find((x) => t[x]); if (!ch) return null; c.vendor = v.name.replace(ch, t[ch]); } c.vendorId = 'V8' + R.digits(3); c.taxId = v.foreign ? '' : '0' + R.digits(7); c.acct = '997-' + R.digits(12); c.bill = 'x' + R.digits(9); c.inv = R.letters(2) + '-' + R.digits(8); c.amount = c.ref = Math.round(r.amount * 1.3 / 100) * 100; return c; }
    case 'zero': c.bill = 'x' + R.digits(9); c.inv = s ? s.slice(0, -4) + R.digits(4) : 'Z' + R.digits(6); c.invDate += 25; c.ref = Math.round(r.amount * (0.9 + R.f() * 0.2) / 100) * 100; c.amount = c.ref * 10; return c;
    case 'zero2': c.bill = 'x' + R.digits(9); c.inv = s ? s.slice(0, -4) + R.digits(4) : 'Z' + R.digits(6); c.invDate += 25; c.amount = Math.round(r.amount * (0.9 + R.f() * 0.2) / 100) * 1000; c.ref = null; return c;
    case 'swap': { const t = String(Math.round(r.amount / 100)); let i = 0; while (i < t.length - 1 && !(t[i] < t[i + 1])) i++; if (i >= t.length - 1) return null; c.bill = 'x' + R.digits(9); c.inv = s ? s.slice(0, -4) + R.digits(4) : 'Z' + R.digits(6); c.invDate += 25; c.ref = Math.round(r.amount / 100) * 100; c.amount = Number(t.slice(0, i) + t[i + 1] + t[i] + t.slice(i + 2)) * 100; return c; }
  }
  return null;
}
