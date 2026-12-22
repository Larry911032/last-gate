// 真的打開瀏覽器走一遍：電腦和手機。用法：node test/browser.mjs [存截圖的資料夾]
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const PORT = 8123, U = process.env.BASE ?? `http://127.0.0.1:${PORT}/`, shots = process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
const srv = process.env.BASE ? null : spawn(process.execPath, [fileURLToPath(new URL('../tools/serve.mjs', import.meta.url))], { env: { ...process.env, PORT } }); if (srv) await new Promise((r) => srv.stdout.once('data', r));
const b = await chromium.launch({ channel: 'chrome' }); let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
try {
  for (const [name, viewport, mobile] of [['pc', { width: 1360, height: 860 }, false], ['phone', { width: 375, height: 740 }, true]]) {
    const c = await b.newContext({ viewport, isMobile: mobile, hasTouch: mobile, acceptDownloads: true }), p = await c.newPage(), errs = [], out = [];
    p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errs.push(m.text())); p.on('pageerror', (e) => errs.push(String(e))); p.on('request', (r) => { if (!r.url().startsWith(U) && !/^(blob|data):/.test(r.url())) out.push(r.url()); });
    const wide = async (w) => ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${name} ${w} 左右會捲動`), shot = (w) => shots && p.screenshot({ path: `${shots}/${name}-${w}.png`, fullPage: true });
    await p.goto(U); await p.waitForSelector('h1'); await wide('首頁'); await shot('home');
    await p.getByRole('button', { name: '用示範公司試一次' }).click(); await p.getByRole('button', { name: '跳過動畫' }).click(); await p.waitForSelector('.proof');
    ok(/先別付這 10 筆/.test(await p.textContent('.result h2')), '示範結果'); ok((await p.locator('.list .card').count()) === 10, '十張卡'); await wide('結果'); await shot('result');
    const dl = p.getByRole('button', { name: '下載可以付的清單' }); ok(await dl.isDisabled(), '沒決定完不能下載');
    // 疊起來看
    const s = p.locator('.lay input'); await s.fill('100'); const box = await p.locator('.stage .slip').evaluateAll((e) => e.map((x) => { const r = x.getBoundingClientRect(); return [r.x, r.y]; })); ok(Math.abs(box[0][0] - box[1][0]) < 1.5 && Math.abs(box[0][1] - box[1][1]) < 1.5, '兩張要剛好疊在一起'); if (shots) await p.locator('.proof').screenshot({ path: `${shots}/${name}-overlay.png` });
    for (let i = 0; i < 10; i++) { await p.locator('.list .card').nth(i).click(); await p.getByRole('button', { name: i === 9 ? '沒問題，放行' : '不要付', exact: true }).click(); await p.waitForFunction((k) => document.querySelectorAll('.card.done').length === k, i + 1); }
    const [d] = await Promise.all([p.waitForEvent('download'), dl.click()]); const lines = readFileSync(await d.path(), 'utf8').trim().split('\r\n').length - 1; ok(lines === 64, `可以付的清單要是 73-9=64，結果 ${lines}`);
    // 放自己的檔案
    await p.locator('.drop input').nth(0).setInputFiles(fileURLToPath(new URL('../site/demo/history.csv', import.meta.url))); await p.locator('.drop input').nth(1).setInputFiles({ name: '本週.csv', mimeType: 'text/csv', buffer: Buffer.from('廠商名稱,發票號碼,付款金額,收款帳號\n<img src=x onerror=alert(1)>,A-10001,100,1\n<img src=x onerror=alert(1)>,A-10001,100,1\n壞掉的列,X,一百,2\n') });
    await p.getByRole('button', { name: '開始檢查' }).click(); await p.waitForSelector('text=有 1 列看不懂'); const sk = p.getByRole('button', { name: '跳過動畫' }); if (await sk.isVisible()) await sk.click().catch(() => {}); await p.waitForSelector('text=先別付這 1 筆'); ok((await p.locator('.proof img, .card img').count()) === 0, '檔案內容不能變成網頁'); await wide('自己的檔案');
    // 只放以前付過的：健檢
    await p.reload(); await p.locator('.drop input').nth(0).setInputFiles({ name: '去年.csv', mimeType: 'text/csv', buffer: Buffer.from('廠商名稱,發票號碼,付款日期,付款金額\n甲乙工業,A-10001,2026-01-05,100\n甲乙工業,A10001,2026-02-05,100\n丙丁貿易,B-7,2026-02-05,55\n') }); await p.getByRole('button', { name: '檢查以前有沒有付錯' }).click(); if (await sk.isVisible()) await sk.click().catch(() => {}); await p.waitForSelector('text=可能已經付錯 100'); await p.getByRole('button', { name: '要追回', exact: true }).click(); const [d2] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: '下載要追回的清單' }).click()]); ok(readFileSync(await d2.path(), 'utf8').trim().split('\r\n').length === 2, '要追回的清單一筆'); await wide('健檢');
    // 考考它
    await p.goto(U + '#attack'); await p.waitForSelector('.verdict'); await wide('考考它'); ok(/擋下來了/.test(await p.textContent('.verdict')), '原封不動要擋');
    await p.getByRole('button', { name: '0 換成 O' }).click(); ok(/擋下來了/.test(await p.textContent('.verdict')), 'O/0 要擋'); await shot('attack');
    await p.getByRole('button', { name: '還原' }).click(); await p.getByRole('button', { name: '換掉收款帳號' }).click(); ok(/擋下來了/.test(await p.textContent('.verdict')), '換帳號要擋');
    // 客服
    await p.goto(U + '#help'); await p.waitForSelector('.chat'); await wide('客服'); await p.getByLabel('輸入問題').fill('我的資料會被上傳嗎'); await p.getByRole('button', { name: '送出', exact: true }).click(); ok(/不會。檔案只在/.test(await p.textContent('.log')), '客服回答'); await p.getByLabel('輸入問題').fill('你會煮飯嗎'); await p.getByRole('button', { name: '送出', exact: true }).click(); ok(/沒有把握/.test(await p.textContent('.log')), '不會就說不會');
    for (const x of ['客人按', '我這邊收到', '叫 AI 改規則', '通過了，發布']) await p.locator('.steps .btn.main').filter({ hasText: x }).click(); const t = await p.textContent('.steps'); ok(/舊規則：14 \/ 15/.test(t) && /新規則：15 \/ 15/.test(t) && /可以付/.test(t), '修好流程'); await wide('修好流程'); await shot('help');
    // 回報 -> 修好通知
    { const c2 = await b.newContext({ viewport, serviceWorkers: 'block' }), q = await c2.newPage(); await q.route('**/releases.json', (r) => r.fulfill({ json: [{ version: '9', note: '測試修正。', fixes: ['R-TEST01'] }] })); await q.goto(U); await q.evaluate(() => localStorage.setItem('lastgate.reports', '["R-TEST01"]')); await q.reload(); await q.waitForSelector('#notice >> text=你回報的 R-TEST01 修好了'); await q.getByRole('button', { name: '知道了' }).click(); ok((await q.locator('#notice > div').count()) === 0, '通知關掉'); await q.reload(); await q.waitForSelector('h1'); await q.waitForTimeout(500); ok((await q.locator('#notice > div').count()) === 0, '同一則不再通知'); await c2.close(); }
    for (const k of ['score', 'plan']) { await p.goto(U + '#' + k); await p.waitForSelector('main table'); await wide(k); await shot(k); }
    ok(errs.length === 0, `${name} 主控台有錯：${errs.join(' | ')}`); ok(out.length === 0, `連到外面了：${out}`);
    // 拔掉網路
    await p.goto(U); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => (await (await caches.open('lastgate')).keys()).length > 25, null, { timeout: 15000 }); await c.setOffline(true); await p.reload(); await p.getByRole('button', { name: '用示範公司試一次' }).click(); await p.getByRole('button', { name: '跳過動畫' }).click(); await p.waitForSelector('text=先別付這 10 筆'); n++; await c.setOffline(false);
    await c.close(); console.log(`${name} 通過`);
  }
  console.log(`${n} 項檢查全部通過`);
} finally { await b.close(); srv?.kill(); }
