// 認廠商：同一家公司常常有兩三個寫法。用聯集查找把它們併成一家。
import { normName, normAcct, normTax, nameSim } from './normalize.js';

export function resolveVendors(rows) {
  const ent = new Map(); // key -> {name, norm, tax, accts:Set, n}
  const keyOf = (r) => (r.vendorId ? 'I:' + r.vendorId : 'N:' + normName(r.vendor));
  const keys = new Array(rows.length);
  rows.forEach((r, i) => {
    const k = keyOf(r); keys[i] = k;
    let e = ent.get(k);
    if (!e) ent.set(k, (e = { k, name: r.vendor || r.vendorId || '', norm: normName(r.vendor), tax: '', accts: new Set(), runAccts: new Set(), n: 0, hist: 0, parent: k }));
    e.n++;
    if (!e.tax) e.tax = normTax(r.taxId);
    // 只有歷史付款的帳號才拿來認公司；這一批新出現的帳號不可信
    const a = normAcct(r.acct);
    if (r.kind === 'history') { e.hist++; if (a) e.accts.add(a); } else if (a) e.runAccts.add(a);
  });
  const find = (k) => { let e = ent.get(k); while (e.parent !== e.k) { e.parent = ent.get(e.parent).parent; e = ent.get(e.parent); } return e.k; };
  const join = (a, b) => { const x = find(a), y = find(b); if (x !== y) ent.get(y).parent = x; };

  const byTax = new Map(), byNorm = new Map(), byAcct = new Map();
  for (const e of ent.values()) {
    if (e.tax) byTax.has(e.tax) ? join(byTax.get(e.tax), e.k) : byTax.set(e.tax, e.k);
    if (e.norm.length >= 2) {
      const o = byNorm.get(e.norm);
      // 名字一樣但統編不同，不能併（可能是同名的另一家）
      if (o && !(ent.get(o).tax && e.tax && ent.get(o).tax !== e.tax)) join(o, e.k); else if (!o) byNorm.set(e.norm, e.k);
    }
  }
  for (const e of ent.values()) for (const a of e.accts) {
    const o = byAcct.get(a);
    if (!o) { byAcct.set(a, e.k); continue; }
    const p = ent.get(o);
    if (!(p.tax && e.tax && p.tax !== e.tax) && nameSim(p.norm, e.norm) >= 0.4) join(o, e.k);
  }
  // 全新的廠商名稱，但錢是付到舊廠商的帳號：其實是同一家的另一個寫法
  for (const e of ent.values()) if (!e.hist) for (const a of e.runAccts) {
    const o = byAcct.get(a);
    if (o && !(ent.get(o).tax && e.tax && ent.get(o).tax !== e.tax)) join(o, e.k);
  }
  return { cluster: keys.map(find), keys, ent, find };
}
