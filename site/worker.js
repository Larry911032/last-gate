import { scan } from './engine/scan.js';
import { readFile, findHeader, guessColumns, toRows } from './engine/table.js';
let tables = {};
const jobs = {
  async read({ slot, name, buf }) { const t = await readFile(name, buf); const h = findHeader(t); tables[slot] = t; return { header: t[h].map(String), headerRow: h, map: guessColumns(t[h].map(String)), sample: t.slice(h + 1, h + 4), n: t.length - h - 1 }; },
  scan({ maps, sample }) {
    const conv = (s) => (maps[s] ? toRows(tables[s], maps[s].map, maps[s].headerRow) : { rows: [], bad: [] });
    const h = conv('history'), r = conv('run'); if (sample) { if (maps.run) r.rows = r.rows.slice(0, sample); else h.rows = h.rows.slice(0, sample); }
    return { ...scan(h.rows, r.rows), bad: { history: h.bad, run: r.bad } };
  },
};
onmessage = async (e) => { const { id, job, arg } = e.data; try { postMessage({ id, ok: await jobs[job](arg) }); } catch (x) { postMessage({ id, err: x.message || String(x) }); } };
