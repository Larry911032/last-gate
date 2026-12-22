// 客服：只從寫好的說明裡挑答案，或查客人眼前這批資料。不會自己編。沒把握就轉給真人。
import { normInv, partOf, isUrgent, toHalf, fmtMoney, isBlankInv } from './normalize.js';
import { scan } from './scan.js';

export const FAQ = [
  { id: 'upload', q: '我的資料會被上傳嗎？', k: '資料 上傳 外洩 隱私 安全 雲端 伺服器 保密 個資 存在哪 傳到 傳給 看得到 洩漏 偷看 網路上', a: '不會。檔案只在你的瀏覽器裡計算，網頁也被設定成不能連到外面的網站。你可以把網路拔掉再用，功能一樣正常。' },
  { id: 'file', q: '要準備什麼檔案？', k: '檔案 格式 準備 匯出 欄位 excel csv xlsx 什麼資料 怎麼匯入 哪些 需要 匯出 欄位 erp 準備什麼', a: '兩個檔：以前付過的（最好有一年），和這次準備付的。Excel（.xlsx）或 CSV 都可以。至少要有廠商名稱和付款金額；有單號、收款帳號、帳單金額會準很多。' },
  { id: 'xls', q: '舊的 .xls 檔打不開', k: 'xls 舊版 打不開 開啟 失敗 無法讀取 開不 舊版格式 格式錯誤', a: '用 Excel 打開後按「另存新檔」，格式選 .xlsx 或 CSV，再放進來。' },
  { id: 'release', q: '擋錯了怎麼辦？', k: '擋錯 誤擋 誤判 不該擋 放行 錯了 取消 被擋 沒問題 誤判 明明', a: '點那一筆，按「放行」就好，會留下紀錄。如果覺得這種情況以後都不該擋，再按「回報」，我們會把它變成一題考題，修好後通知你。' },
  { id: 'miss', q: '它沒抓到怎麼辦？', k: '漏抓 沒抓到 沒發現 漏掉 沒擋 漏掉 沒有發現 沒看出 回報漏', a: '到「回報」選「漏抓」。系統會把廠商名、單號、金額換成假的，只留下特徵，再產生一份回報給我們。' },
  { id: 'bank', q: '帳號變更怎麼確認？', k: '帳號 換帳號 變更 確認 銀行 詐騙 電話 打電話 換銀行 查證 改帳 帳戶 換戶頭 寄信', a: '打電話問廠商，用你以前就存的電話。不要回那封信，也不要打信裡附的電話，因為那可能是騙子寫的。確認後按「放行」。' },
  { id: 'recover', q: '已經付錯的錢要得回來嗎？', k: '要回來 追回 退款 已經付了 拿回 已經匯 匯出去 退回 請對方 追討 退錢', a: '重複付給正常往來的廠商，通常可以請對方退款，或抵下一張帳單。匯到詐騙帳戶就要立刻打 165 和你的銀行，越快越有機會。' },
  { id: 'price', q: '怎麼收費？', k: '價格 收費 費用 多少錢 方案 月費 付費 付錢 免費 價錢 一個月 每月 版價 事務所 多少', a: '每次檢查 500 筆以內免費。公司方案每月 2,400 元，事務所方案每月 7,900 元。目前還沒正式開賣，價格可能調整。' },
  { id: 'worth', q: '我們公司適合用嗎？', k: '適合 划算 值得 小公司 需要 規模 要不要買 用得 值得 太小 十個人 人數 值得買', a: '用最保守的估計，一年付款超過 5,760 萬元才划算。比這個小，用免費版或 Excel 就夠了。' },
  { id: 'erp', q: '會計軟體不是已經會提醒了嗎？', k: 'erp 會計軟體 鼎新 正航 quickbooks 已經有 內建 差別 不同 會計系 系統差 重複檢查 差在', a: '多數軟體要單號一模一樣才會提醒。差一個橫線、O 打成 0、換一個廠商編號就不會。它們通常也不會管收款帳號有沒有變。' },
  { id: 'chatgpt', q: '為什麼不用 ChatGPT 就好？', k: 'chatgpt gpt ai 聊天 直接問 claude gemini', a: '幾千筆要兩兩比對，每次答案要一樣，還要留紀錄給查帳的人看，這些聊天工具不擅長。而且你得先把付款資料貼給它。' },
  { id: 'accuracy', q: '準不準？', k: '準確 準不準 準嗎 錯誤率 正確率 漏 可靠 相信 會漏 出錯 抓得到 誤差', a: '看「成績單」那一頁，錯多少都寫在上面。它會漏，所以是多一道把關，不能取代原本的覆核。' },
  { id: 'log', q: '紀錄可以給會計師看嗎？', k: '紀錄 稽核 會計師 查帳 報告 匯出 證明 留底 留紀 查核', a: '可以。每個決定都有時間和指紋，按「下載紀錄」就能交出去。有人事後改過任何一筆，檢查時會看得出來。' },
  { id: 'offline', q: '沒有網路可以用嗎？', k: '離線 沒網路 斷網 網路 斷線 飛機 出差', a: '可以。打開過一次之後，沒有網路也能用。' },
  { id: 'stop', q: '它會自己幫我擋下匯款嗎？', k: '自動 自己 匯款 銀行 取消付款 停止 連線銀行 款項 網路銀 連到 直接擋 攔截 自動退', a: '不會。它不連銀行，只告訴你哪幾筆先不要付，再產生一份拿掉那些的清單。最後按下付款的還是你。' },
];
const grams = (s) => { const t = toHalf(s).toLowerCase().replace(/[^0-9a-z\u4e00-\u9fff]+/g, ' ').trim(), g = new Set(); for (const w of t.split(' ')) { if (/^[a-z0-9]+$/.test(w)) { if (w.length > 1) g.add(w); continue; } for (let i = 0; i < w.length - 1; i++) g.add(w.slice(i, i + 2)); } return g; };
const STOP = new Set(['幫我', '公司', '司的', '們公', '要怎', '出來', '怎麼', '麼辦', '可以', '你們', '我們', '這個', '什麼', '請問', '一下', '有沒', '沒有', '的時', '時候', '是不', '不是', '為什', '如果', '嗎我', '會不', '不會', '以嗎', '我的', '知道']);
const KEY = FAQ.map((f) => grams(f.k));
const DOC = FAQ.map((f) => { const w = new Map(); for (const g of grams(f.q)) w.set(g, 1.5); for (const g of grams(f.k)) w.set(g, 1 + (w.get(g) || 0)); return w; });
const DF = new Map(); for (const d of DOC) for (const g of d.keys()) DF.set(g, (DF.get(g) || 0) + 1);

/** 回傳 {how:'data'|'faq'|'human', text, id} */
export function answer(q, result) {
  const inv = toHalf(q).match(/[A-Za-z]{0,4}-?\d[\dA-Za-z-]{3,}/)?.[0];
  if (inv && result) {
    const r = result.rows.find((x) => !isBlankInv(x.inv) && normInv(x.inv) === normInv(inv) && (result.audit || x.kind === 'run')) ?? result.rows.find((x) => !isBlankInv(x.inv) && normInv(x.inv) === normInv(inv));
    if (!r) return { how: 'human', text: `這批資料裡沒有 ${inv}。確認一下單號，或把問題轉給我們。` };
    const a = result.alerts.filter((x) => x.row === r.i);
    if (!a.length) return { how: 'data', text: `${r.inv}（${r.vendor}，${fmtMoney(r.amount)} 元）沒有被擋。` };
    return { how: 'data', row: r.i, text: `${r.inv}（${r.vendor}，${fmtMoney(r.amount)} 元）${a[0].level === 'hold' ? '先不要付' : '建議問一下'}：${a[0].why.join('；')}。${a[0].action}` };
  }
  const g = [...grams(q)].filter((x) => !STOP.has(x));
  const sc = DOC.map((d, i) => [g.reduce((s, x) => s + (d.get(x) || 0) * Math.log(1 + FAQ.length / (DF.get(x) || 1)), 0), i]).sort((a, b) => b[0] - a[0]);
  const [top, i] = sc[0], cover = g.length ? g.filter((x) => DOC[i].has(x)).length / g.length : 0;
  // 只對到問句裡的客套話不算，至少要對到一個關鍵字
  if (top < 2.6 || !g.some((x) => KEY[i].has(x)) || cover < 0.1 || top < sc[1][0] * 1.12) return { how: 'human', text: '這題我沒有把握，不亂回答。要不要轉給真人？' };
  return { how: 'faq', id: FAQ[i].id, text: FAQ[i].a };
}

// ---- 回報：把真資料換成假的，只留下特徵 ----
const rid = () => { const A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', b = crypto.getRandomValues(new Uint8Array(6)); return 'R-' + [...b].map((x) => A[x % A.length]).join(''); };
export function disguise(early, late) {
  // 同一個字永遠換成同一個假字，所以「哪裡一樣、哪裡不同」還在。0/O、1/I 這種長得像的不能換，不然就看不出關係。
  const pool = '2346789'.split(''), up = 'ACEFHJKMNPRTUVWXY'.split(''); const rnd = crypto.getRandomValues(new Uint8Array(40)); let q = 0;
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd[q++ % 40] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const D = Object.fromEntries([...'2346789'].map((c, i, s) => [c, null])); shuffle(pool).forEach((c, i) => { D['2346789'[i]] = c; });
  const U = {}; const upS = shuffle([...up]); up.forEach((c, i) => { U[c] = upS[i]; });
  const keepTail = (s) => s.match(/(\s*(COPY|DUP|REV\d?|補|補發|重開|副本)|[-_/ ]\d|[A-F])$/i)?.[0] ?? '';
  const inv = (s) => { const t = toHalf(s).toUpperCase(), z = t.length > 4 ? keepTail(t) : ''; return [...t.slice(0, t.length - z.length)].map((c) => D[c] ?? U[c] ?? (/[\u4e00-\u9fff]/.test(c) ? '單' : c)).join('') + z; };
  const base = 1234500, e = early?.amount || late.amount;
  const amt = (x) => (x === null || x === undefined ? null : Math.round((x / e) * base));
  const d0 = Math.min(...[early?.payDate, early?.invDate, late.payDate, late.invDate].filter((x) => x !== null && x !== undefined), 1e9);
  const day = (x) => (x === null || x === undefined ? null : 20000 + x - (d0 === 1e9 ? 0 : d0));
  const memo = (m) => { const t = partOf(m), k = t[0], n = t.slice(1); return [t === 'DEP' ? '訂金' : t === 'BAL' ? '尾款' : k === 'P' ? `第${n}期` : k === 'M' ? `${n}月` : k === 'Q' ? `Q${n}` : '', isUrgent(m) ? '急件' : ''].filter(Boolean).join(' '); };
  const same = early && (early.vendor === late.vendor);
  const f = (r, name, acct) => ({ vendor: name, vendorId: '', taxId: '', inv: inv(r.inv), invDate: day(r.invDate), payDate: day(r.payDate), amount: amt(r.amount), ref: amt(r.ref), cur: '', acct: r.acct ? acct : '', memo: memo(r.memo) });
  return { a: early ? [f(early, '廠商甲', '900-000000000001')] : [], b: f(late, same || !early ? '廠商甲' : '廠商乙', !early || early.acct === late.acct ? '900-000000000001' : '901-000000000002') };
}
export function makeReport(kind, early, late, pack) {
  const d = disguise(early, late), want = kind === '誤擋' ? '放' : '擋';
  const rep = { id: rid(), kind, ...d, want, pack: pack.id };
  rep.reproduced = verdict(rep, pack) !== want; // 換成假資料之後，問題還在不在
  return rep;
}
/** 對一題考題跑一次，回傳「擋」或「放」 */
export function verdict(c, pack) { return scan(c.a, [c.b], { pack }).alerts.length ? '擋' : '放'; }
export function runCases(cases, pack) { return cases.map((c) => ({ id: c.id, what: c.what, want: c.want, got: verdict(c, pack), ok: verdict(c, pack) === c.want })); }
/** 更新紀錄裡有沒有修到我回報過的 */
export function fixedFor(myReports, releases, seen = []) {
  const out = []; for (const r of releases) for (const id of r.fixes ?? []) if (myReports.includes(id) && !seen.includes(id)) out.push({ id, version: r.version, note: r.note }); return out;
}
