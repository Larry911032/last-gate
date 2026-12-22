// 產生網頁用的示範檔。全部是模擬的。
import { writeFileSync, mkdirSync } from 'node:fs';
import { makeCompany } from '../sim/company.mjs';
import { toCsv } from '../site/engine/table.js';
import { fmtDate } from '../site/engine/normalize.js';
import { scan } from '../site/engine/scan.js';
const kinds = ['format', 'confus', 'alias', 'tax', 'acct', 'lookalike', 'zero', 'swap', 'same'];
const seed = +(process.argv[2] ?? 77);
const { history, run } = makeCompany(seed, { vendors: 64, errors: 9, kindsOnly: kinds, oneCur: true, runDays: 12, contracts: 4 });
const r = scan(history, run);
const hit = new Set(r.alerts.map((a) => a.row));
console.log(seed, history.length, run.length, r.stats.hold, r.stats.check, r.stats.atRisk / 100, 'missed', r.rows.filter((x) => x.kind === 'run' && x.truth && x.truth !== 'settled' && !hit.has(x.i)).map((x) => x.truth), 'false', r.rows.filter((x) => hit.has(x.i) && !x.truth).length, 'inst in run', run.filter((x) => /期/.test(x.memo)).length, 'noref', r.alerts.map((a) => r.rows[a.row].truth + ':' + a.atRisk / 100).join(' '));
if (process.argv[3] === 'write') {
  mkdirSync('site/demo', { recursive: true });
  writeFileSync('site/demo/history.csv', toCsv(history, fmtDate)); writeFileSync('site/demo/run.csv', toCsv(run, fmtDate));
}
