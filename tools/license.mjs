// node tools/license.mjs new-key                         產生一組鑰匙（private.jwk 不要上傳）
// node tools/license.mjs issue 客戶名稱 company 2027-12-31   發一組授權碼
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { newKey, issue } from '../site/engine/license.js';
const [cmd, to, plan, until] = process.argv.slice(2);
if (cmd === 'new-key') {
  if (existsSync('private.jwk')) { console.log('private.jwk 已經存在。覆蓋掉的話，以前發的授權碼都會失效，所以先停在這裡。'); process.exit(1); }
  const k = await newKey(); writeFileSync('private.jwk', JSON.stringify(k.priv), { mode: 0o600 });
  console.log('私鑰存在 private.jwk，請備份，不要上傳。\n把下面這行貼到 site/engine/license.js 的 PUBLIC_KEY：\n' + JSON.stringify(k.pub));
} else if (cmd === 'issue' && /^\d{4}-\d\d-\d\d$/.test(until ?? '')) console.log(await issue(JSON.parse(readFileSync('private.jwk', 'utf8')), { to, plan, until }));
else console.log('用法：new-key ，或 issue 客戶名稱 company|firm 到期日(YYYY-MM-DD)');
