// 把人寫得亂七八糟的欄位，整理成可以比較的樣子。
// 這裡只做整理，不做判斷。

const FULL = /[\uFF01-\uFF5E]/g;
export const toHalf = (s) =>
  String(s ?? '').replace(FULL, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ');

/** 金額一律轉成「分」（整數），避免小數誤差。看不懂回傳 null。 */
export function parseAmount(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  let s = toHalf(v).trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/NT\$|NTD|TWD|USD|US\$|EUR|JPY|CNY|RMB|[$€¥£,\s元]/gi, '');
  if (s.endsWith('-')) { neg = !neg; s = s.slice(0, -1); }
  if (/^[-−–△▲]/.test(s)) { neg = !neg; s = s.slice(1); }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const c = Math.round(Number(s) * 100);
  return neg ? -c : c;
}

const dayOf = (y, m, d) => {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const t = Date.UTC(y, m - 1, d);
  const x = new Date(t);
  if (x.getUTCMonth() !== m - 1 || x.getUTCDate() !== d) return null;
  return Math.round(t / 864e5);
};

/**
 * 日期轉成「第幾天」。支援西元、民國、Excel 序號。
 * dmy=true 代表 日/月/年（歐洲寫法），由呼叫端看整欄決定。
 */
export function parseDate(v, { dmy = false } = {}) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return dayOf(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === 'number' && v > 20000 && v < 80000) return Math.floor(v) - 25569; // Excel 序號
  const s = toHalf(v).trim().replace(/^民國\s*/, '');
  let m = s.match(/^(\d{4})[-/.年]\s*(\d{1,2})[-/.月]\s*(\d{1,2})/);
  if (m) return dayOf(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{2,3})[-/.年]\s*(\d{1,2})[-/.月]\s*(\d{1,2})日?$/);
  if (m && +m[1] >= 90 && +m[1] <= 200) return dayOf(+m[1] + 1911, +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return dmy ? dayOf(+m[3], +m[2], +m[1]) : dayOf(+m[3], +m[1], +m[2]);
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return dayOf(+m[1], +m[2], +m[3]);
  m = s.match(/^(1\d{2})(\d{2})(\d{2})$/); // 1151223
  if (m) return dayOf(+m[1] + 1911, +m[2], +m[3]);
  if (/^\d{5}(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) return Math.floor(+s) - 25569;
  return null;
}

/** 整欄日期裡只要有一個「第一段大於 12」，就是 日/月/年。 */
export function looksDmy(values) {
  let first = 0, second = 0;
  for (const v of values) {
    const m = toHalf(v ?? '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}/);
    if (!m) continue;
    if (+m[1] > 12) first++;
    if (+m[2] > 12) second++;
  }
  return first > 0 && second === 0;
}

export const fmtDate = (d) => (d === null || d === undefined ? '' : new Date(d * 864e5).toISOString().slice(0, 10));
export const fmtMoney = (c, cur = '') => {
  if (c === null || c === undefined) return '';
  const neg = c < 0, a = Math.abs(c), frac = a % 100;
  const s = Math.floor(a / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac ? '.' + String(frac).padStart(2, '0') : '');
  return (neg ? '-' : '') + (cur ? cur + ' ' : '') + s;
};

// ---- 單號 ----

/** 去掉符號、大小寫、前面的 0：INV-0042、inv 42 會變成一樣。 */
export function normInv(v) {
  const s = toHalf(v).toUpperCase().replace(/[^0-9A-Z\u4e00-\u9fff]/g, '');
  return s.replace(/(^|[^0-9])0+(?=\d)/g, '$1');
}
const SWAP = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6' };
/** 再把長得像的字當成同一個（O/0、I/1、S/5、B/8）。 */
export const skelInv = (v) => normInv(toHalf(v).toUpperCase().replace(/[OQDILZSBG]/g, (c) => SWAP[c]));

/** 沒意義的單號（空白、N/A、無）不能拿來當證據。 */
export const isSciInv = (v) => /^\d(\.\d+)?E\+\d+$/i.test(toHalf(v).trim()); // 2.1687E+13：長單號被 Excel 弄壞，已經不可信
export const isBlankInv = (v) => isSciInv(v) || /^(|0+|NA|NONE|NULL|NIL|無|X+|TBA|TBC|NOINVOICE)$/.test(normInv(v)) || normInv(v) === '';

/** 差一個字：'' 沒有、'swap' 相鄰對調、'gap' 多或少一個字、'sub' 換一個字 */
export function oneEdit(a, b) {
  if (a === b) return '';
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return '';
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) return 'swap';
    return a.slice(i + 1) === b.slice(i + 1) ? 'sub' : '';
  }
  const [s, l] = la < lb ? [a, b] : [b, a];
  return s.slice(i) === l.slice(i + 1) ? 'gap' : '';
}

/**
 * 兩個單號的關係。回傳：
 * exact 一模一樣、format 只差符號或大小寫、confus 長得像的字、
 * suffix 後面多了 A/-1/補/COPY、swap 對調、gap 多或少一字、
 * sub 換一字、seq 前後連號（正常）、diff 不同、missing 至少一邊沒寫
 */
export function invRelation(a, b) {
  const ba = isBlankInv(a), bb = isBlankInv(b);
  if (ba || bb) return 'missing';
  const ra = toHalf(a).trim(), rb = toHalf(b).trim();
  if (ra === rb) return 'exact';
  const na = normInv(a), nb = normInv(b);
  if (na === nb) return 'format';
  const [s, l] = na.length <= nb.length ? [na, nb] : [nb, na];
  // INV-1042 和 1042：一邊只留數字
  if (/^\d{4,}$/.test(s) && l.replace(/^[A-Z\u4e00-\u9fff]+0*/, '') === s) return 'format';
  if (s.length >= 4 && l.startsWith(s) && /^(A|B|R|R?DUP|COPY|REV\d?|補|補發|重開|副本|再)$/.test(l.slice(s.length))) return 'suffix';
  const rl = toHalf(l === na ? a : b).toUpperCase();
  if (s.length >= 4 && l.startsWith(s) && /[-_/ .]\d$/.test(rl) && l.length === s.length + 1) return 'suffix';
  if (skelInv(a) === skelInv(b)) return na.length >= 4 ? 'confus' : 'diff';
  const e = oneEdit(na, nb);
  if (e && s.length >= 5) {
    if (e === 'sub' || e === 'swap') {
      const ta = na.match(/^(.*?)(\d+)$/), tb = nb.match(/^(.*?)(\d+)$/);
      if (e === 'sub' && ta && tb && ta[1] === tb[1] && Math.abs(+ta[2] - +tb[2]) <= 9) return 'seq';
    }
    return e;
  }
  const ta = na.match(/^(.*?)(\d{2,})$/), tb = nb.match(/^(.*?)(\d{2,})$/);
  if (ta && tb && ta[1] === tb[1] && Math.abs(+ta[2] - +tb[2]) <= 60) return 'seq';
  return 'diff';
}

// ---- 公司名稱 ----

// 看起來一樣、其實是別的字母（斯拉夫字母等），詐騙常用
const HOMO = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', і: 'i', Ι: 'I', Ο: 'O', Α: 'A' };
export const hasHomoglyph = (s) => [...String(s ?? '')].some((c) => HOMO[c]) && /[A-Za-z]/.test(String(s));
export const foldHomoglyph = (s) => [...String(s ?? '')].map((c) => HOMO[c] ?? c).join('');

const SUFFIX_ZH = /(股份有限公司|\(股\)公司|\(股\)|有限公司|兩合公司|企業社|工作室|商行|公司)/g;
const SUFFIX_EN = /\b(CO|COMPANY|LTD|LIMITED|INC|INCORPORATED|LLC|LLP|CORP|CORPORATION|GMBH|PTE|PTY|PLC|BV|SA|AG|KK|THE|AND)\b/g;
export function normName(v) {
  return foldHomoglyph(toHalf(v)).toUpperCase().replace(/臺/g, '台').replace(/（/g, '(').replace(/）/g, ')')
    .replace(SUFFIX_ZH, '').replace(/[.,'’]/g, '').replace(/&/g, ' ').replace(SUFFIX_EN, ' ')
    .replace(/[^0-9A-Z\u4e00-\u9fff]/g, '');
}
/** 0～1，兩兩字組的重疊程度。 */
export function nameSim(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const g = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = g(a), B = g(b); let hit = 0;
  for (const [k, n] of A) hit += Math.min(n, B.get(k) || 0);
  return (2 * hit) / (a.length + b.length - 2);
}
/** 差一個字的公司名，例如「和泰精密」和「和秦精密」。 */
export const nameOneOff = (a, b) => {
  if (a === b || Math.min(a.length, b.length) < 4 || oneEdit(a, b) === '') return false;
  // 只差在數字的不算：「一店、二店」或純代號（2001、2002）本來就會很像
  const strip = (s) => s.replace(/\d/g, '');
  return strip(a) !== strip(b) && strip(a).length >= 3;
};

/** 帳號：去掉符號和前面的 0（Excel 常吃掉開頭的 0）。變成 9.9E+14 的已經壞掉，當作沒有。 */
export const normAcct = (v) => (isSciInv(v) ? '' : toHalf(v).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^0+/, ''));
export const normTax = (v) => { const s = toHalf(v).toUpperCase().replace(/[^0-9A-Z]/g, ''); return s.length >= 6 ? s : ''; };

// ---- 備註裡的「這不是重複」線索 ----

const ZH = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
/** 抓出「第幾期、幾月份、訂金或尾款」。兩筆都有而且不同，多半是分期或月費。 */
export function partOf(memo) {
  const s = toHalf(memo).toUpperCase();
  let m = s.match(/第\s*(十[一二]?|[一二三四五六七八九]|\d{1,2})\s*[期次批]/);
  if (m) return 'P' + (ZH[m[1]] ?? +m[1]);
  m = s.match(/\b(\d{1,2})\s*(?:\/|OF)\s*(\d{1,2})\b(?!\/)/);
  if (m && +m[1] <= +m[2] && +m[2] <= 60) return 'P' + +m[1];
  m = s.match(/(?:INSTAL+MENT|PART|PHASE|MILESTONE)\s*#?(\d{1,2})/);
  if (m) return 'P' + +m[1];
  if (/訂金|定金|頭款|DEPOSIT|DOWN ?PAYMENT/.test(s)) return 'DEP';
  if (/尾款|BALANCE|FINAL PAYMENT/.test(s)) return 'BAL';
  m = s.match(/(\d{1,2})\s*月(?!\s*\d+\s*日)/);
  if (m && +m[1] <= 12) return 'M' + +m[1];
  m = s.match(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\b/);
  if (m) return 'M' + (['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'].indexOf(m[1]) + 1);
  m = s.match(/\bQ([1-4])\b|第([一二三四1-4])季/);
  if (m) return 'Q' + (m[1] ?? ZH[m[2]] ?? m[2]);
  return '';
}
export const isUrgent = (memo) => /急件|緊急|今天(內|前)|立即|務必|保密|URGENT|ASAP|IMMEDIATELY|CONFIDENTIAL/i.test(toHalf(memo));
/** 金額兩位對調，例如 12,800 打成 18,200 */
export const digitsSwapped = (a, b) => oneEdit(String(Math.abs(a)), String(Math.abs(b))) === 'swap';
