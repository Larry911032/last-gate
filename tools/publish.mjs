// 把考試結果整理成網頁用的 site/data/scores.json。數字不手寫。
import { readFileSync, writeFileSync } from 'node:fs';
const j = (f) => JSON.parse(readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8'));
const first = j('成績_第一次考.json'), t = first.total;
// 第一次考的「完全沒看過的假廠商」有瑕疵：同一批塞了兩個同編號的，第二個被第一個牽連抓到。那 60 題要扣掉。
const flaw = first.kinds.brand_new_fake.hold + first.kinds.brand_new_fake.check;
first.fixedRecall = Math.round(((t.hold + t.check - flaw) / t.errors) * 1000) / 10;
writeFileSync(new URL('../site/data/scores.json', import.meta.url), JSON.stringify({ first: { fixedRecall: first.fixedRecall, rawRecall: t.recall }, now: j('成績_重新出題.json'), real: j('成績_真實資料.json'), support: (({ n, right, handed, wrong }) => ({ n, right, handed, wrong }))(j('成績_客服第二次考.json')) }) + '\n');
console.log(first.fixedRecall);
