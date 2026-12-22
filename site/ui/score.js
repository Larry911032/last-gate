import { h } from './dom.js';
const n = (x) => x.toLocaleString('en-US');
export async function scorePage() {
  const d = await (await fetch('data/scores.json')).json(), T = d.now.total, R = d.real, w = R.weekly, wp = w.reduce((s, x) => s + x.payments, 0), wc = w.reduce((s, x) => s + x.cards, 0);
  const rows = Object.values(d.now.kinds).map((k) => ({ ...k, us: Math.round(((k.hold + k.check) / k.n) * 100), free: Math.round((k.sheet / k.n) * 100) })).sort((a, b) => b.us - a.us || b.free - a.free);
  const bar = (v) => { const b = h('div', { class: 'b' }); b.style.width = v + '%'; return b; };
  return h('div', {}, h('h1', {}, '它會錯多少'), h('p', { class: 'lead' }, '付款工具最怕吹牛，所以錯的也寫出來。'),
    h('section', { class: 'sec' }, h('h2', {}, '真實資料'), h('p', {}, `拿美國一家電力公司 2010 年的 ${n(R.rows)} 筆真實付款來考。我們偷塞 ${R.plantedTotal.n} 筆改過單號的重複付款，看它抓不抓得到。`),
      h('div', { class: 'facts' }, h('div', {}, '偷塞的抓到', h('b', {}, `${((R.plantedTotal.caught / R.plantedTotal.n) * 100).toFixed(1)}%`), `${R.plantedTotal.n} 筆抓到 ${R.plantedTotal.caught} 筆`), h('div', {}, '平常每千筆會跳', h('b', {}, `${Math.round((wc / wp) * 1000)} 張`), '最後五週，不知道其中幾張是真的'), h('div', {}, '檢查整年資料', h('b', {}, `${R.audit.seconds} 秒`), `${n(R.rows)} 筆`)),
      h('p', {}, `整年健檢時，它指出 ${n(R.audit.hold)} 筆疑似重複，共 ${n(Math.round(R.audit.holdUSD / 1e4) / 100)} 百萬美元。這不等於真的付錯：資料只有廠商代號、日期、單號、金額，也沒有答案可以對，有些可能是同一張帳單拆兩行記帳。`)),
    h('section', { class: 'sec' }, h('h2', {}, '模擬考'), h('p', {}, `${T.companies} 家模擬公司，${Object.keys(d.now.kinds).length} 種錯法各約 ${rows[0].n} 題。抓到 ${T.recall}%，每千筆正常付款誤報 ${T.falsePer1000} 筆。每種錯題數一樣多，跟真實世界的比例不同，所以總分只能拿來比較，不能當成你公司的成績。`),
      h('p', {}, `第一次考是 ${d.first.fixedRecall}%。看過錯題、改完規則以後，換新的公司和數字重考，才是現在這個分數。出題和寫程式的是同一個 AI，真實情況可能比較差。`),
      h('div', { class: 'key small' }, h('span', {}, '最後一關'), h('span', {}, `免費 Excel 檢查表的規則（每千筆誤報 ${T.sheetFalsePer1000} 筆）`)),
      h('div', { class: 'scroll' }, h('table', { class: 'hbar' }, h('thead', {}, h('tr', {}, h('th', {}, '錯在哪裡'), h('th', {}, '抓到幾成'), h('th', { class: 'n' }, '我們'), h('th', { class: 'n' }, 'Excel'))), h('tbody', {}, rows.map((r) => h('tr', { title: `${r.name}：我們 ${r.us}%，Excel 規則 ${r.free}%` }, h('td', {}, r.name), h('td', { class: 'cell' }, bar(r.us), bar(r.free)), h('td', { class: 'n' }, r.us + '%'), h('td', { class: 'n' }, r.free + '%')))))), h('p', { class: 'small soft' }, '標「沒教過」的，訓練資料裡沒有這種錯法。')),
    h('section', { class: 'sec' }, h('h2', {}, '自動客服'), h('p', {}, `換 ${d.support.n} 種沒看過的問法來問：答對 ${d.support.right} 題，沒把握轉給真人 ${d.support.handed} 題，答錯 ${d.support.wrong} 題。它只會從寫好的說明裡挑，不會自己編。`)),
    h('section', { class: 'sec' }, h('h2', {}, '它做不到的'), h('ul', {}, ['完全沒付過的假廠商，它分不出真假，只會列出「第一次付的」請你查。', '沒寫單號、金額又改過的重複帳單，會漏。', '供應商和員工串通，每一張單據都是真的，它不會知道。', '它不連銀行，不會自己擋下匯款。最後按付款的人還是你。', '還沒有任何真實公司用過。'].map((x) => h('li', {}, '— ' + x)))));
}
