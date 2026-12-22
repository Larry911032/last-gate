// 留紀錄：每一個決定都接在前一個後面算指紋（SHA-256）。事後改任何一筆，後面全部對不起來。
const enc = new TextEncoder();
export const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const body = (e) => JSON.stringify([e.n, e.at, e.who, e.act, e.pay, e.note, e.prev]);
export async function append(trail, { at = new Date().toISOString(), who = '我', act, pay = '', note = '' }) {
  const e = { n: trail.length + 1, at, who, act, pay, note, prev: trail.length ? trail[trail.length - 1].hash : '0'.repeat(64) };
  e.hash = await sha(body(e)); trail.push(e); return e;
}
/** 全部正確回傳 0，否則回傳第一筆被動過的編號。注意：整份重算可以騙過它，所以最後的指紋要另外留存。 */
export async function verify(trail) {
  let prev = '0'.repeat(64);
  for (let i = 0; i < trail.length; i++) { const e = trail[i]; if (e.n !== i + 1 || e.prev !== prev || (await sha(body(e))) !== e.hash) return i + 1; prev = e.hash; }
  return 0;
}
