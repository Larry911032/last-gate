// 小工具。文字一律用 textContent 放進去，檔案裡的內容不會被當成程式執行。
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}
export const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false)); return el; };
export function save(name, text, type = 'text/csv;charset=utf-8') { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('lastgate.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('lastgate.' + k, JSON.stringify(v)); } catch { /* 無痕模式存不了，不影響使用 */ } } };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 逐字比，回傳每個字是不是跟另一邊不同 */
export function diffMarks(a, b) {
  a = [...a]; b = [...b]; if (a.length > 60 || b.length > 60) return a.map(() => false);
  const L = Array.from({ length: a.length + 1 }, () => new Uint8Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0; while (i < a.length) { if (j < b.length && a[i] === b[j]) { out.push(false); i++; j++; } else if (j < b.length && L[i][j + 1] >= L[i + 1][j]) j++; else { out.push(true); i++; } } return out;
}
export function marked(text, other) { if (other === undefined || other === null || !text) return [text]; const m = diffMarks(text, other), out = []; if (m.filter(Boolean).length > m.length * 0.45) return [h('mark', { class: 'all' }, text)]; // 差太多就整段圈起來
  let buf = '', on = false; [...text].forEach((c, i) => { if (m[i] !== on) { if (buf) out.push(on ? h('mark', {}, buf) : buf); buf = ''; on = m[i]; } buf += c; }); if (buf) out.push(on ? h('mark', {}, buf) : buf); return out; }
