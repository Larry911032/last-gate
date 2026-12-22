// 閘門動畫：每一張紙就是一筆真的付款，會不會被擋下來是引擎算出來的。
// 畫面只由時間 t 決定，所以可以跳到任何一刻，也方便測試。
const C = { white: '#fbfcfa', check: '#faeeb4', hold: '#f8dadd', ink: '#23327a', rule: '#a9b7d6', seal: '#c3251b', desk: '#e1ebe5' };
const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
export function makeFlow(canvas, items) {
  const cap = 170, g = canvas.getContext('2d'); let list = items;
  if (items.length > cap) { const bad = items.filter((x) => x.level).slice(0, 60), ok = items.filter((x) => !x.level); const k = Math.ceil(ok.length / (cap - bad.length)); list = ok.filter((_, i) => i % k === 0); bad.forEach((b, i) => list.splice(Math.floor(((i + 1) * list.length) / (bad.length + 1)), 0, b)); }
  const dt = Math.min(0.085, 5 / Math.max(1, list.length)), TRAVEL = 1.25, AFTER = 0.95, total = list.length * dt + TRAVEL + AFTER;
  let held = 0, passed = 0; const slots = list.map((x) => (x.level ? held++ : passed++));
  function frame(t) {
    const r = Math.min(2, devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * r) || canvas.height !== Math.round(H * r)) { canvas.width = Math.round(W * r); canvas.height = Math.round(H * r); }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
    const s = W < 600 ? 0.78 : 1.18, sw = 92 * s, sh = 56 * s, gx = W * (W < 600 ? 0.46 : 0.5), ly = W < 600 ? 104 : 128, trayY = H - 26, sx = W - sw * 0.72;
    // 輸送軌道
    g.strokeStyle = C.rule; g.lineWidth = 1; for (const y of [ly - sh * 0.95, ly + sh * 0.95]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.strokeStyle = C.ink; g.lineWidth = 1.5; g.fillStyle = C.desk; g.fillRect(W * 0.06, trayY - 6, W * 0.88, 26); g.strokeRect(W * 0.06, trayY - 6, W * 0.88, 26);
    g.fillStyle = C.ink; g.font = "600 13px 'PingFang TC','Microsoft JhengHei',sans-serif"; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('先別付的留在這裡', W * 0.06 + 10, trayY + 8);
    g.textAlign = 'right'; g.fillText('可以付', W - 14, ly + sh * 1.22);
    let drop = 0;
    const slip = (x, y, a, it, stamp) => {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = it.level && stamp ? C[it.level] : C.white; g.strokeStyle = C.ink; g.lineWidth = 1.25; g.fillRect(-sw / 2, -sh / 2, sw, sh); g.strokeRect(-sw / 2, -sh / 2, sw, sh);
      g.fillStyle = C.ink; g.font = `600 ${Math.round(10.5 * s + 0.6)}px 'PingFang TC','Microsoft JhengHei',sans-serif`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      if (it.name) { g.fillText([...it.name].slice(0, 6).join(''), -sw / 2 + 6, -sh / 2 + 15 * s); g.font = `400 ${Math.round(13 * s)}px Hand, serif`; g.fillText(it.amt, -sw / 2 + 6, sh / 2 - 8 * s); }
      g.strokeStyle = C.rule; g.beginPath(); g.moveTo(-sw / 2 + 5, -sh / 2 + 21 * s); g.lineTo(sw / 2 - 5, -sh / 2 + 21 * s); g.stroke();
      if (stamp) { const c = it.level === 'check' ? C.ink : C.seal, k = 15 * s; g.globalAlpha = Math.min(1, stamp * 1.6); g.translate(sw / 2 - 19 * s, 2); g.rotate(-0.14); const z = 1 + (1 - stamp) * 1.2; g.scale(z, z); g.strokeStyle = c; g.lineWidth = 2.2; g.strokeRect(-k, -k, 2 * k, 2 * k); g.fillStyle = c; g.font = `800 ${21 * s}px Head, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.level === 'check' ? '問' : '停', 0, 1); }
      g.restore();
    };
    const late = [];
    list.forEach((it, i) => {
      const u = t - i * dt; if (u < 0) return; const lane = ((i * 7) % 3) - 1, y = ly + lane * sh * 0.3;
      if (u < TRAVEL) { const p = u / TRAVEL; slip(-sw + (gx - sw * 0.5 + sw) * p, y, 0, it, 0); if (it.level && u > TRAVEL - 0.12) drop = 1; return; }
      const v = (u - TRAVEL) / AFTER;
      if (!it.level) { const e = ease(v), k = slots[i], py = ly + sh * 0.3 - Math.min(k * (44 / Math.max(44, passed)), 44); slip(gx - sw * 0.5 + (sx - gx + sw * 0.5) * e, y + (py - y) * e, ((k * 29) % 9 - 4) * 0.008 * e, it, 0); return; }
      if (v < 0.35) drop = 1;
      const n = Math.max(held, 6), k = slots[i], tx = W * 0.06 + sw * 0.62 + ((W * 0.88 - sw * 1.24) * (k + 0.5)) / n, ty = trayY - sh * 0.5 - (k % 2) * 7;
      late.push([gx - sw * 0.5 + (tx - gx + sw * 0.5) * ease((v - 0.28) / 0.72), y + (ty - y) * ease((v - 0.28) / 0.72), ((k * 37) % 13 - 6) * 0.012 * ease(v), it, ease(v / 0.28)]);
    });
    // 柵欄
    const top = ly - sh * 1.02, bot = ly + sh * 1.05; g.fillStyle = C.ink; g.fillRect(gx - 5, top - 10, 10, bot - top + 22);
    g.save(); g.translate(gx, top + 4); g.rotate(drop ? Math.PI / 2 : -0.62); const len = sh * 1.95; for (let j = 0; j < 6; j++) { g.fillStyle = j % 2 ? C.white : C.seal; g.fillRect((len / 6) * j, -4.5, len / 6, 9); } g.strokeStyle = C.ink; g.lineWidth = 1.2; g.strokeRect(0, -4.5, len, 9); g.restore();
    g.beginPath(); g.arc(gx, top - 12, 9, 0, 7); g.fillStyle = drop ? C.seal : C.white; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 2; g.stroke();
    late.forEach((a) => slip(...a));
  }
  return { total, frame, list,
    play(done) { let t0 = null, stop = false; const step = (n) => { if (stop) return; t0 ??= n; const t = (n - t0) / 1000; frame(Math.min(t, total)); if (t < total) requestAnimationFrame(step); else done?.(); }; requestAnimationFrame(step); return () => { stop = true; frame(total); }; } };
}
