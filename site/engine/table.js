// 讀檔：CSV（UTF-8、Big5、UTF-16）和 .xlsx。不用任何外部套件，資料不離開瀏覽器。
import { parseAmount, parseDate, looksDmy, toHalf } from './normalize.js';

export function decodeText(buf) {
  const u = new Uint8Array(buf);
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u);
  if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { return new TextDecoder('big5').decode(u); }
}

export function parseCsv(text) {
  const t = text.replace(/^\uFEFF/, '');
  const head = t.slice(0, t.indexOf('\n') < 0 ? t.length : t.indexOf('\n'));
  const sep = ['\t', ';', ','].map((c) => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const out = []; let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === '') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim())) out.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) out.push(row);
  return out;
}

// ---- xlsx：其實就是一個 zip，裡面是 XML ----
const MAX_UNZIP = 300e6; // 解壓縮後最多 300 MB，避免惡意檔案塞爆記憶體
async function unzip(buf) {
  const d = new DataView(buf), u = new Uint8Array(buf); let e = buf.byteLength - 22;
  while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('這不是正常的 Excel 檔（.xlsx）');
  const n = d.getUint16(e + 10, true); let p = d.getUint32(e + 16, true), total = 0; const files = new Map();
  for (let i = 0; i < n; i++) {
    const m = d.getUint16(p + 10, true), cs = d.getUint32(p + 20, true), us = d.getUint32(p + 24, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), off = d.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
    total += us; if (total > MAX_UNZIP) throw new Error('檔案解開後太大，請先分成幾個檔');
    files.set(name, { m, cs, off }); p += 46 + nl + xl + cl;
  }
  return async (name) => {
    const f = files.get(name); if (!f) return null;
    const s = f.off + 30 + d.getUint16(f.off + 26, true) + d.getUint16(f.off + 28, true), raw = u.subarray(s, s + f.cs);
    if (f.m === 0) return new TextDecoder().decode(raw);
    return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const texts = (x) => unesc([...x.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));

export async function parseXlsx(buf) {
  const get = await unzip(buf);
  const wb = await get('xl/workbook.xml'), rels = await get('xl/_rels/workbook.xml.rels');
  if (!wb || !rels) throw new Error('這不是正常的 Excel 檔（.xlsx）');
  const target = {}; for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = m[0].match(/\bId="([^"]+)"/), t = m[0].match(/\bTarget="([^"]+)"/); if (id && t) target[id[1]] = t[1].replace(/^\/?(xl\/)?/, 'xl/'); }
  const strings = []; const ss = await get('xl/sharedStrings.xml'); if (ss) for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)) strings.push(m[1] ? texts(m[1]) : '');
  const sheets = [];
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const name = unesc(m[0].match(/\bname="([^"]*)"/)?.[1] ?? ''), path = target[m[0].match(/r:id="([^"]+)"/)?.[1]], xml = path && (await get(path));
    if (!xml) continue;
    const rows = [];
    for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const row = []; let next = 0;
      for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = c[1].match(/\br="([A-Z]+)\d+"/), t = c[1].match(/\bt="(\w+)"/)?.[1];
        const col = ref ? [...ref[1]].reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1 : next; next = col + 1;
        const v = (c[2] ?? '').match(/<v>([\s\S]*?)<\/v>/)?.[1];
        row[col] = t === 's' ? strings[+v] ?? '' : t === 'inlineStr' ? texts(c[2] ?? '') : t === 'str' ? unesc(v ?? '') : t === 'e' ? '' : v === undefined ? '' : Number(v);
      }
      for (let i = 0; i < row.length; i++) row[i] ??= '';
      if (row.some((x) => String(x).trim())) rows.push(row);
    }
    if (rows.length > 1) sheets.push({ name, rows });
  }
  if (!sheets.length) throw new Error('這個 Excel 檔裡沒有資料');
  return sheets.sort((a, b) => b.rows.length - a.rows.length)[0].rows;
}

// ---- 猜每一欄是什麼 ----
export const FIELDS = {
  vendor: { label: '廠商名稱', need: true, re: /^(廠商|供應商|受款人|收款人|戶名|客商|往來對象|付款對象)(名稱|全名|簡稱)?$|^(supplier|vendor|payee|beneficiary)( ?name)?$/i },
  vendorId: { label: '廠商編號', re: /(廠商|供應商|客商)(編號|代號|代碼)|^(vendor|supplier) ?(id|no\.?|num(ber)?|code)$|^vendornum$/i },
  taxId: { label: '統一編號', re: /統一?編號?|稅號|^(vat|tax|ein|abn)( ?(id|no\.?|number|reg.*))?$/i },
  inv: { label: '單號', re: /(發票|單據|憑證|帳單|請款單?)(號碼|編號|號)|^單號$|^(invoice|inv|bill|document|reference|ref)( ?(no\.?|num(ber)?|#|id))?$|^invnum$/i },
  invDate: { label: '發票日期', re: /(發票|單據|帳單|憑證|開立)日期?|^(invoice|bill|document) ?date$/i },
  payDate: { label: '付款日期', re: /(付款|匯款|支付|放款|預計付款)日期?|^(payment|paid|pay|value|due) ?date$|^日期$|^date$/i },
  amount: { label: '付款金額', need: true, re: /^(付款|匯款|支付|實付|應付|本次付款)?(總)?金額|^(payment )?amount( paid)?$|^(paid|total|net ?amount)$/i },
  ref: { label: '帳單金額', re: /(發票|帳單|單據|請款)(總)?金額|^(invoice|bill) ?(amount|total)$/i },
  cur: { label: '幣別', re: /幣別|^(currency|ccy|cur)$/i },
  acct: { label: '收款帳號', re: /帳號|(帳|賬)戶(號碼)?$|^(bank )?(account|acct|iban)( ?(no\.?|number))?$/i },
  memo: { label: '備註', re: /備註|摘要|說明|用途|附言|^(memo|description|note|notes|remark|remarks|details)$/i },
};
export function guessColumns(header) {
  const map = {}, used = new Set();
  // 比較專門的先認，免得「發票金額」被當成付款金額
  for (const f of ['ref', 'invDate', 'vendorId', 'taxId', 'acct', 'inv', 'payDate', 'vendor', 'amount', 'cur', 'memo']) {
    const i = header.findIndex((h, j) => !used.has(j) && FIELDS[f].re.test(toHalf(h).trim().replace(/\s*[(（].*[)）]\s*$/, '').replace(/_/g, ' ')));
    if (i >= 0) { map[f] = i; used.add(i); }
  }
  if (map.amount === undefined && map.ref !== undefined) { map.amount = map.ref; delete map.ref; }
  return map;
}
/** 前面可能有公司名稱、報表標題，往下找到像標題的那一列 */
export function findHeader(rows) {
  let best = 0, score = -1;
  for (let i = 0; i < Math.min(12, rows.length); i++) { const s = Object.keys(guessColumns(rows[i].map(String))).length; if (s > score) { score = s; best = i; } }
  return best;
}

export function toRows(table, map, headerRow = 0) {
  const body = table.slice(headerRow + 1), g = (r, f) => (map[f] === undefined ? '' : r[map[f]] ?? '');
  const dmy = ['invDate', 'payDate'].some((f) => map[f] !== undefined && looksDmy(body.slice(0, 5000).map((r) => r[map[f]])));
  const rows = [], bad = [];
  body.forEach((r, i) => {
    const amount = parseAmount(g(r, 'amount')), vendor = String(g(r, 'vendor')).trim(), vendorId = String(g(r, 'vendorId')).trim();
    const line = headerRow + 2 + i;
    if (/^(合\s*計|小\s*計|總\s*計|(sub|grand )?total)/i.test(String(r.find((x) => String(x).trim()) ?? '').trim())) return; // 合計列不是付款
    if (amount === null || (!vendor && !vendorId)) { bad.push({ line, why: amount === null ? '金額看不懂' : '沒有廠商' }); return; }
    rows.push({
      line, vendor: vendor || vendorId, vendorId, taxId: String(g(r, 'taxId')).trim(), inv: String(g(r, 'inv')).trim(),
      invDate: parseDate(g(r, 'invDate'), { dmy }), payDate: parseDate(g(r, 'payDate'), { dmy }), amount,
      ref: map.ref === undefined ? null : parseAmount(g(r, 'ref')), cur: String(g(r, 'cur')).trim(), acct: String(g(r, 'acct')).trim(), memo: String(g(r, 'memo')).trim(),
    });
  });
  return { rows, bad };
}

export async function readFile(name, buf) {
  const u = new Uint8Array(buf.slice(0, 4));
  if (u[0] === 0x50 && u[1] === 0x4b) return parseXlsx(buf);
  if (u[0] === 0xd0 && u[1] === 0xcf) throw new Error('這是舊版 .xls，請在 Excel 按「另存新檔」選 .xlsx 或 CSV');
  return parseCsv(decodeText(buf));
}
const HEAD = [['vendorId', '廠商編號'], ['vendor', '廠商名稱'], ['taxId', '統一編號'], ['inv', '發票號碼'], ['invDate', '發票日期'], ['payDate', '付款日期'], ['ref', '帳單金額'], ['amount', '付款金額'], ['cur', '幣別'], ['acct', '收款帳號'], ['memo', '備註']];
/** 開頭是 = + - @ 的文字，Excel 會當公式執行，前面加一個 ' 擋掉 */
export const csvCell = (v) => { let s = String(v ?? ''); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function toCsv(rows, fmt) {
  return '\uFEFF' + [HEAD.map((h) => h[1]).join(','), ...rows.map((r) => HEAD.map(([k]) => csvCell(k === 'amount' || k === 'ref' ? (r[k] === null || r[k] === undefined ? '' : r[k] / 100) : k.endsWith('Date') ? fmt(r[k]) : r[k])).join(','))].join('\r\n');
}
