// 授權碼：收到錢以後，老闆在自己電腦用私鑰簽一組碼給客人。網頁只有公鑰，只能驗、不能造。
export const PUBLIC_KEY = null; // 正式收費前，用 tools/license.mjs new-key 產生後貼到這裡
export const PLANS = {
  free: { name: '試用', price: 0, rows: 500 },
  company: { name: '公司', price: 2400, rows: Infinity },
  firm: { name: '事務所', price: 7900, rows: Infinity },
};
const enc = new TextEncoder(), ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export async function newKey() { const k = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']); return { priv: await crypto.subtle.exportKey('jwk', k.privateKey), pub: await crypto.subtle.exportKey('jwk', k.publicKey) }; }
export async function issue(privJwk, { to, plan, until }) {
  const key = await crypto.subtle.importKey('jwk', privJwk, ALG, false, ['sign']);
  const p = b64(enc.encode(JSON.stringify({ to, plan, until })));
  return 'LG1.' + p + '.' + b64(await crypto.subtle.sign(SIG, key, enc.encode(p)));
}
export async function check(code, pubJwk = PUBLIC_KEY, today = new Date().toISOString().slice(0, 10)) {
  if (!pubJwk) return { ok: false, why: '還沒開始收費，目前沒有正式授權碼' };
  const [v, p, s, extra] = String(code).trim().split('.');
  if (v !== 'LG1' || !p || !s || extra) return { ok: false, why: '授權碼格式不對，請整段複製' };
  try {
    const key = await crypto.subtle.importKey('jwk', pubJwk, ALG, false, ['verify']);
    if (!(await crypto.subtle.verify(SIG, key, un64(s), enc.encode(p)))) return { ok: false, why: '授權碼不正確' };
    const d = JSON.parse(new TextDecoder().decode(un64(p)));
    if (!Object.hasOwn(PLANS, d.plan)) return { ok: false, why: '授權碼裡的方案不存在' };
    if (d.until < today) return { ok: false, why: `授權在 ${d.until} 到期了`, ...d };
    return { ok: true, ...d };
  } catch { return { ok: false, why: '授權碼不正確' }; }
}
