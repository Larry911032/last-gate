// 考題。跟訓練用的 company.mjs 是分開寫的：公司型態、單號格式、金額分布、出錯方式都不同，
// 還故意放進訓練時沒教過的錯法（標 new），以及目前做不到的錯法。
import { rng } from './rng.mjs';

const N1 = ['Alder', 'Brackwater', 'Corvane', 'Dunmere', 'Eastholm', 'Fennick', 'Garrowby', 'Hexley', 'Ivorne', 'Jessamy', 'Kilbracken', 'Lorrimer', 'Mossgate', 'Netherfold', 'Orrin', 'Pendrake', 'Quillon', 'Ravensby', 'Stannick', 'Thornquist', 'Umberley', 'Vexford', 'Wrenhall', 'Yarrowby'];
const N2 = ['Supply', 'Electrical', 'Timber', 'Plumbing', 'Haulage', 'Catering', 'Cleaning', 'Print', 'Steel', 'Glass', 'Paints', 'Fixings', 'Software', 'Security', 'Rentals', 'Waste'];
const N3 = ['Ltd', 'Limited', 'LLC', 'Inc', 'Pty Ltd', '& Sons', 'Group', 'Services'];
const Z1 = ['泰鄴', '郁康', '崇岳', '鎧勝', '穎澤', '佑霖', '詠豐', '翔緯', '峻達', '采邑'], Z2 = ['水電工程', '建材', '食品原料', '清潔', '運輸', '設計', '通信', '農產'], Z3 = ['股份有限公司', '有限公司', '工程行'];

export const EXAM_KINDS = {
  exact_reentry: '同一張帳單輸入兩次', punctuation: '單號符號、空格不同', prefix_drop: '少打前面的英文字', ocr: '掃描認錯字（O/0、I/1、S/5）',
  digit_swap: '單號兩碼對調', digit_drop: '單號少打一碼', resend_letter: '重寄的帳單，後面多一個字母', second_record: '同一家建了兩個廠商編號',
  tax_added: '一筆含稅、一筆未稅', no_number: '第二次沒寫單號', wrong_date: '發票日期也打錯（new）', two_typos: '單號錯兩個地方（new）',
  abbreviation: '廠商寫成縮寫、換了編號（new）', shipping_added: '第二次多加了運費（new）', statement: '單張付過，月底對帳單又整包付一次（new）',
  account_swap: '收款帳號被換掉', account_typo: '收款帳號打錯一碼（new）', lookalike: '名字很像的假廠商', brand_new_fake: '完全沒看過的假廠商（new）',
  extra_zero_ref: '付款比帳單多一個 0', extra_zero: '多一個 0，沒有帳單金額可對', decimal: '小數點掉了，變 100 倍',
};

export function makeExam(seed, { n = 2200, runShare = 0.1, errors = 44 } = {}) {
  const R = rng(seed * 7919 + 13), zh = seed % 3 === 0;
  const vendors = [];
  const names = R.shuffle(zh ? Z1.flatMap((a) => Z2.map((b) => a + b)) : N1.flatMap((a) => N2.map((b) => a + ' ' + b)));
  const nv = zh ? 70 : 110;
  for (let i = 0; i < nv; i++) {
    const fmt = R.pick(['S', 'S', 'D', 'L', 'M', 'X', 'O']);
    vendors.push({ id: String(20000 + i * 7), name: names[i] + (zh ? R.pick(Z3) : ' ' + R.pick(N3)), fmt, c: R.int(1000, 60000), step: R.int(1, 30), pre: R.letters(R.int(1, 3)), w: Math.exp(R.norm() * 1.2),
      mu: 5.2 + R.norm() * 1.1, sd: 0.3 + R.f() * 0.9, tariff: R.p(0.3) ? Array.from({ length: R.int(1, 4) }, () => R.int(20, 900) * 5) : null, sub: R.p(0.07), acct: R.digits(6) + ' ' + R.digits(8), tax: 'GB' + R.digits(9) });
  }
  const tw = vendors.reduce((s, v) => s + v.w, 0);
  const draw = () => { let x = R.f() * tw; for (const v of vendors) if ((x -= v.w) <= 0) return v; return vendors[0]; };
  const t0 = 20000 + R.int(0, 300), span = 365;
  const num = (v, d) => { v.c += R.int(1, v.step);
    const y = new Date(d * 864e5);
    return { S: () => `${v.pre}${v.c}`, D: () => `${v.c}/${y.getUTCFullYear() % 100}`, L: () => `SI-${String(v.c).padStart(8, '0')}`, M: () => `${v.pre}-${String(y.getUTCMonth() + 1).padStart(2, '0')}${String(y.getUTCDate()).padStart(2, '0')}-${v.c % 90 + 10}`, X: () => R.digits(10), O: () => `${v.c}` }[v.fmt](); };
  const rows = []; let bill = 0;
  const mk = (v, d, amt, o = {}) => ({ vendorId: v.id, vendor: v.name, taxId: v.tax, acct: v.acct, cur: 'GBP', inv: num(v, d), invDate: d, payDate: d + R.int(10, 50), amount: amt, ref: null, memo: '', bill: 'q' + ++bill, truth: '', ...o });
  for (const v of vendors.filter((x) => x.sub)) for (let m = 0; m < 12; m++) rows.push(mk(v, t0 + m * 30.4 | 0, 100 * Math.round(Math.exp(v.mu)), { payDate: (t0 + m * 30.4 | 0) + 20 }));
  while (rows.length < n) {
    const v = draw(); if (v.sub) continue; const d = t0 + R.int(0, span);
    rows.push(mk(v, d, v.tariff ? R.pick(v.tariff) * 100 : Math.max(500, Math.round(Math.exp(v.mu + R.norm() * v.sd) * 100))));
  }
  // 正常但很像重複：工程款分期（備註寫 stage 或 n of m）、同一天多張同額票券
  for (let k = 0; k < 4; k++) { const v = draw(), inv = num(v, t0), a = R.int(20, 200) * 10000, s = t0 + R.int(120, 280); for (let q = 1; q <= 4; q++) rows.push(mk(v, s, a, { inv, payDate: s + q * 25, memo: R.pick([`part ${q} of 4`, `${q}/4`]) })); }
  rows.sort((a, b) => a.payDate - b.payDate);
  const cutDay = rows[Math.floor(rows.length * (1 - runShare))].payDate;
  const history = rows.filter((r) => r.payDate < cutDay), clean = rows.filter((r) => r.payDate >= cutDay && r.payDate < cutDay + 30);
  const inj = [], kinds = Object.keys(EXAM_KINDS), used = new Set();
  const recent = history.filter((r) => r.payDate > cutDay - 120 && !r.memo);
  for (let i = 0; i < errors; i++) {
    const k = kinds[i % kinds.length]; let e = null;
    for (let t = 0; t < 60 && !e; t++) { const s = R.pick(recent); if (used.has(s)) continue; e = spoil(k, s, vendors.find((v) => v.id === s.vendorId), R, history); if (e) used.add(s); }
    if (e) { e.truth = k; e.payDate = cutDay + R.int(0, 20); inj.push(e); }
  }
  return { history, run: R.shuffle([...clean, ...inj]) };
}

function spoil(k, s, v, R, history) {
  const e = { ...s }, inv = s.inv, fresh = (amt) => ({ ...s, inv: v.pre + R.digits(7), invDate: s.invDate + 40, bill: 'z' + R.digits(9), amount: amt });
  const big = s.amount > 20000;
  switch (k) {
    case 'exact_reentry': return e;
    case 'punctuation': if (!/[-/]/.test(inv) && inv.length < 6) return null; e.inv = /[-/]/.test(inv) ? inv.replace(/[-/]/g, R.pick(['', ' ', '.'])) : inv.slice(0, 2) + ' ' + inv.slice(2); return e;
    case 'prefix_drop': if (!/^[A-Z]+-?0*\d{4,}$/.test(inv)) return null; e.inv = inv.replace(/^[A-Z]+-?0*/, ''); return e;
    case 'ocr': if (!/[015]/.test(inv)) return null; e.inv = inv.replace(/[015]/, (c) => ({ 0: 'O', 1: 'l', 5: 'S' })[c]); return e;
    case 'digit_swap': { const m = [...inv].findIndex((c, i) => i > 0 && /\d/.test(c) && /\d/.test(inv[i + 1] || '') && c !== inv[i + 1]); if (m < 0) return null; e.inv = inv.slice(0, m) + inv[m + 1] + inv[m] + inv.slice(m + 2); return e; }
    case 'digit_drop': if (inv.length < 7) return null; { const i = R.int(3, inv.length - 2); e.inv = inv.slice(0, i) + inv.slice(i + 1); return e; }
    case 'resend_letter': e.inv = inv + R.pick(['A', 'B', 'R', ' COPY', '-1']); return e;
    case 'second_record': e.vendorId = String(90000 + R.int(1, 999)); e.vendor = s.vendor.toUpperCase().replace(' LTD', ' LIMITED'); e.taxId = R.p(0.5) ? s.taxId : ''; return e;
    case 'tax_added': if (!big) return null; e.amount = Math.round(s.amount * 1.05); return e;
    case 'no_number': e.inv = R.pick(['', 'N/A', 'none']); return e;
    case 'wrong_date': e.invDate += R.pick([-31, 30, 31, 61]); return e;
    case 'two_typos': { if (inv.length < 7) return null; const c = [...inv]; const a = R.int(2, 3), b = inv.length - 1; if (!/\d/.test(c[a]) || !/\d/.test(c[b])) return null; c[a] = String((+c[a] + 3) % 10); c[b] = String((+c[b] + 5) % 10); e.inv = c.join(''); return e; }
    case 'abbreviation': { e.vendorId = String(91000 + R.int(1, 999)); const w = s.vendor.split(' '); e.vendor = w.length > 1 ? w[0].slice(0, 5) + ' ' + w[1].slice(0, 4) : s.vendor.slice(0, 4); e.taxId = ''; e.acct = R.p(0.5) ? s.acct : ''; return e; }
    case 'shipping_added': if (!big) return null; e.amount = s.amount + R.int(5, 40) * 100; return e;
    case 'statement': { const g = history.filter((r) => r.vendorId === s.vendorId && Math.abs(r.payDate - s.payDate) < 40 && !r.memo).slice(0, 4); if (g.length < 3) return null; e.amount = g.reduce((t, r) => t + r.amount, 0); e.inv = 'STMT' + R.digits(4); e.invDate += 20; return e; }
    case 'account_swap': { const x = fresh(Math.round(s.amount * (0.7 + R.f()))); x.acct = R.digits(6) + ' ' + R.digits(8); return x; }
    case 'account_typo': { const x = fresh(Math.round(s.amount * (0.7 + R.f()))); const i = R.int(8, 13); x.acct = s.acct.slice(0, i) + ((+s.acct[i] + 1) % 10) + s.acct.slice(i + 1); return x; }
    case 'lookalike': { const x = fresh(Math.round(s.amount * 1.2)); x.vendorId = String(95000 + R.int(1, 999)); const p = R.int(2, 4); x.vendor = /[a-z]/.test(s.vendor) ? s.vendor.slice(0, p) + s.vendor[p] + s.vendor.slice(p) : s.vendor.slice(0, 1) + '昇' + s.vendor.slice(2); x.taxId = 'GB' + R.digits(9); x.acct = R.digits(6) + ' ' + R.digits(8); return x.vendor === s.vendor ? null : x; }
    case 'brand_new_fake': return { ...fresh(R.int(500, 9000) * 100), vendorId: '9' + R.digits(6), vendor: 'Zephyrine ' + R.letters(4) + ' Consulting', taxId: '', acct: R.digits(6) + ' ' + R.digits(8) };
    case 'extra_zero_ref': { const x = fresh(s.amount * 10); x.ref = s.amount; return x; }
    case 'extra_zero': return big ? fresh(Math.round(s.amount * (0.9 + R.f() * 0.2)) * 10) : null;
    case 'decimal': return s.amount % 100 ? fresh(s.amount * 100) : null;
  }
}
