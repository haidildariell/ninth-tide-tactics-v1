'use strict';
/* The Ninth Tide — canvas renderer: procedural tiles, tokens, HUD, overlays. */
NT.render = (function () {
  const T = NT.TILE, BX = NT.BOARD_X, BY = NT.BOARD_Y;
  let cv, ctx, shake = 0;
  const particles = [], floaters = [];

  function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + (s || 0) * 974634) | 0;
    h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177); return ((h ^ (h >> 16)) >>> 0) / 4294967295; }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function txt(s, x, y, size, color, align, weight) {
    ctx.font = (weight || 600) + ' ' + size + 'px "Trebuchet MS",Verdana,sans-serif';
    ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y); }
  function shadowText(s, x, y, size, color, align, weight) {
    txt(s, x + 2, y + 2, size, 'rgba(0,0,0,.55)', align, weight);
    txt(s, x, y, size, color, align, weight); }

  const TILE_COLORS = {
    '.': ['#c9b183', '#b89a6b'], ',': ['#9c8a63', '#857250'], '~': ['#2e7fa8', '#1f6390'],
    's': ['#8d99a6', '#707d8c'], 'r': ['#7a6a58', '#5f5244'], 'c': ['#a8b08a', '#8b946e'],
    '^': ['#6b7f8e', '#50626f'], '#': ['#4a5560', '#333d46'], 'd': ['#14425f', '#0c2f47']
  };

  function drawTile(G, x, y, time) {
    const ch = G.map[y][x], px = BX + x * T, py = BY + y * T;
    const cols = TILE_COLORS[ch] || TILE_COLORS['.'];
    const g = ctx.createLinearGradient(px, py, px, py + T);
    g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
    ctx.fillStyle = g; ctx.fillRect(px, py, T, T);
    /* speckle texture */
    for (let i = 0; i < 14; i++) {
      const sx = px + 4 + hash(x, y, i) * (T - 8), sy = py + 4 + hash(y, x, i + 40) * (T - 8);
      ctx.fillStyle = hash(x, y, i + 80) > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.12)';
      ctx.fillRect(sx, sy, 3, 2);
    }
    /* elevation shading: low tiles darker rim, high tiles lit rim */
    const terr = NT.TERRAIN[ch];
    if (terr.elev === 0) { ctx.fillStyle = 'rgba(10,50,80,.20)'; ctx.fillRect(px, py + T - 8, T, 8); }
    if (terr.high) { ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(px, py, T, 6); }
    /* decorations per terrain */
    const cx = px + T / 2, cy = py + T / 2;
    if (ch === '~' || ch === 'd') {
      ctx.strokeStyle = 'rgba(200,240,255,.5)'; ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const wy = py + 16 + i * 26 + Math.sin(time / 700 + x + i * 2) * 2;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) ctx.lineTo(px + 8 + s * 12, wy + Math.sin(s * 1.6 + time / 500) * 3);
        ctx.stroke();
      }
      if (ch === 'd') { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath();
        ctx.ellipse(cx, cy + 8, 20, 8, 0, 0, 7); ctx.fill(); }
    }
    if (ch === 'r') { /* reef rock cluster */
      ctx.fillStyle = 'rgba(0,0,0,.30)'; ctx.beginPath(); ctx.ellipse(cx, cy + 16, 24, 8, 0, 0, 7); ctx.fill();
      const rocks = [[-14, 6, 15], [8, 2, 19], [-2, -12, 13], [16, 12, 10]];
      for (const [ox, oy, r] of rocks) {
        ctx.fillStyle = '#6e5f4e'; ctx.beginPath();
        ctx.moveTo(cx + ox - r, cy + oy + r * 0.7); ctx.lineTo(cx + ox - r * 0.3, cy + oy - r);
        ctx.lineTo(cx + ox + r * 0.8, cy + oy - r * 0.4); ctx.lineTo(cx + ox + r, cy + oy + r * 0.7);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath();
        ctx.moveTo(cx + ox - r * 0.3, cy + oy - r); ctx.lineTo(cx + ox + r * 0.8, cy + oy - r * 0.4);
        ctx.lineTo(cx + ox, cy + oy + r * 0.2); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ff9d76'; ctx.beginPath(); ctx.arc(cx - 16, cy + 14, 4, 0, 7); ctx.fill();
    }
    if (ch === 'c') { /* coral garden */
      const cols2 = ['#ff7e9d', '#ffb347', '#c792ff', '#2fd4c4'];
      for (let i = 0; i < 7; i++) {
        const ox = (hash(x, y, i + 9) - 0.5) * 40, oy = (hash(y, x, i + 19) - 0.5) * 34;
        ctx.strokeStyle = cols2[i % 4]; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy + 10);
        ctx.quadraticCurveTo(cx + ox + 3, cy + oy, cx + ox + (hash(x, i, y) - 0.5) * 14, cy + oy - 12);
        ctx.stroke();
        ctx.fillStyle = cols2[(i + 1) % 4];
        ctx.beginPath(); ctx.arc(cx + ox + 6, cy + oy + 8, 3.5, 0, 7); ctx.fill();
      }
    }
    if (ch === '^') { /* tide spire */
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, cy + 20, 22, 7, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7e93a3'; ctx.beginPath();
      ctx.moveTo(cx - 20, cy + 20); ctx.lineTo(cx, cy - 26); ctx.lineTo(cx + 20, cy + 20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#9db4c4'; ctx.beginPath();
      ctx.moveTo(cx, cy - 26); ctx.lineTo(cx + 20, cy + 20); ctx.lineTo(cx + 2, cy + 20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2fd4c4'; ctx.beginPath(); ctx.arc(cx, cy - 26, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(47,212,196,.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy - 26, 8 + Math.sin(time / 400) * 2, 0, 7); ctx.stroke();
    }
    if (ch === '#') { /* ruin wall blocks */
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(px + 4, py + T - 10, T - 8, 8);
      for (let rI = 0; rI < 3; rI++) for (let cI = 0; cI < 2; cI++) {
        const bx = px + 5 + cI * 28 + (rI % 2) * 6, by = py + 6 + rI * 18;
        ctx.fillStyle = rI === 0 ? '#5c6873' : '#49535d'; ctx.fillRect(bx, by, 26, 16);
        ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(bx, by, 26, 3);
      }
      ctx.strokeStyle = 'rgba(47,212,196,.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + 12, py + 10); ctx.lineTo(px + 30, py + 34);
      ctx.lineTo(px + 22, py + 52); ctx.stroke();
    }
    if (ch === 's') { /* plaza slabs + rune circle */
      ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, T - 6, T - 6);
      ctx.beginPath(); ctx.moveTo(px + T / 2, py + 3); ctx.lineTo(px + T / 2, py + T - 3); ctx.stroke();
      if (hash(x, y, 7) > 0.55) { ctx.strokeStyle = 'rgba(47,212,196,.4)';
        ctx.beginPath(); ctx.arc(cx, cy, 12, 0, 7); ctx.stroke(); }
    }
    if (ch === '.' && hash(x, y, 3) > 0.6) { /* shells + kelp tufts */
      ctx.strokeStyle = '#4e8a5a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const ox = (hash(x, y, i) - 0.5) * 36;
        ctx.beginPath(); ctx.moveTo(cx + ox, cy + 12);
        ctx.quadraticCurveTo(cx + ox + 4, cy, cx + ox + 8, cy - 10); ctx.stroke(); }
      ctx.fillStyle = '#f2e3c9'; ctx.beginPath(); ctx.arc(cx + 14, cy + 14, 4, 0, 7); ctx.fill();
    }
    if (ch === ',') { /* basin cracks + warning chevrons */
      ctx.strokeStyle = 'rgba(60,45,25,.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + 10, py + 44); ctx.lineTo(px + 28, py + 34);
      ctx.lineTo(px + 44, py + 46); ctx.stroke();
      ctx.fillStyle = 'rgba(30,110,160,.75)';
      ctx.beginPath(); ctx.moveTo(cx - 8, py + 12); ctx.lineTo(cx + 8, py + 12);
      ctx.lineTo(cx, py + 22); ctx.closePath(); ctx.fill();
    }
    /* tide water overlay on low tiles */
    if (G.tideActive && terr.low) {
      const a = 0.45 + Math.sin(time / 450 + x * 0.7 + y) * 0.08;
      ctx.fillStyle = 'rgba(24,120,200,' + a.toFixed(3) + ')';
      ctx.fillRect(px, py, T, T);
      ctx.strokeStyle = 'rgba(220,250,255,.9)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        const wy = py + 20 + i * 24 + Math.sin(time / 380 + x + i * 3) * 2;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) ctx.lineTo(px + 9 + s * 11, wy + Math.sin(s * 1.7 + time / 300) * 3.5);
        ctx.stroke();
      }
      txt('≈', px + T - 13, py + 13, 20, '#eafcff', 'center', 800);
    } else if (!G.tideActive && G.tide === 2 && terr.low) {
      /* tide warning: pulsing edge on tiles that go under next round */
      ctx.strokeStyle = 'rgba(255,180,60,' + (0.45 + Math.sin(time / 260) * 0.3).toFixed(3) + ')';
      ctx.lineWidth = 3; ctx.strokeRect(px + 2, py + 2, T - 4, T - 4);
    }
    ctx.strokeStyle = 'rgba(6,30,45,.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
  }

  function drawGlyph(glyph, cx, cy, s, color) {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = Math.max(2, s * 0.14);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (glyph === 'wave') { for (let r = -1; r <= 1; r++) { ctx.moveTo(cx - s, cy + r * s * 0.55);
      ctx.quadraticCurveTo(cx - s * 0.4, cy + r * s * 0.55 - s * 0.5, cx, cy + r * s * 0.55);
      ctx.quadraticCurveTo(cx + s * 0.4, cy + r * s * 0.55 + s * 0.5, cx + s, cy + r * s * 0.55); } }
    else if (glyph === 'spear') { ctx.moveTo(cx - s * 0.7, cy + s); ctx.lineTo(cx + s * 0.55, cy - s * 0.6);
      ctx.moveTo(cx + s * 0.55, cy - s); ctx.lineTo(cx + s, cy - s * 0.35);
      ctx.lineTo(cx + s * 0.3, cy - s * 0.3); ctx.closePath(); }
    else if (glyph === 'shield') { ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.85, cy - s * 0.6);
      ctx.lineTo(cx + s * 0.85, cy + s * 0.2); ctx.quadraticCurveTo(cx + s * 0.85, cy + s * 0.8, cx, cy + s);
      ctx.quadraticCurveTo(cx - s * 0.85, cy + s * 0.8, cx - s * 0.85, cy + s * 0.2);
      ctx.lineTo(cx - s * 0.85, cy - s * 0.6); ctx.closePath(); }
    else if (glyph === 'bow') { ctx.arc(cx - s * 0.2, cy, s, -1.2, 1.2);
      ctx.moveTo(cx - s * 0.2 + s * Math.cos(-1.2), cy + s * Math.sin(-1.2));
      ctx.lineTo(cx - s * 0.2 + s * Math.cos(1.2), cy + s * Math.sin(1.2));
      ctx.moveTo(cx - s * 0.6, cy); ctx.lineTo(cx + s, cy); }
    else if (glyph === 'cross') { ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy + s);
      ctx.moveTo(cx - s * 0.65, cy - s * 0.25); ctx.lineTo(cx + s * 0.65, cy - s * 0.25); }
    else if (glyph === 'crab') { ctx.ellipse(cx, cy + s * 0.25, s * 0.8, s * 0.55, 0, 0, 7);
      ctx.moveTo(cx - s * 0.7, cy); ctx.lineTo(cx - s * 1.1, cy - s * 0.7);
      ctx.moveTo(cx + s * 0.7, cy); ctx.lineTo(cx + s * 1.1, cy - s * 0.7);
      ctx.moveTo(cx - s * 0.3, cy - s * 0.2); ctx.lineTo(cx - s * 0.35, cy - s * 0.8);
      ctx.moveTo(cx + s * 0.3, cy - s * 0.2); ctx.lineTo(cx + s * 0.35, cy - s * 0.8); }
    else if (glyph === 'spit') { ctx.arc(cx, cy, s * 0.55, 0, 7);
      ctx.moveTo(cx + s * 0.4, cy - s * 0.4); ctx.lineTo(cx + s, cy - s);
      ctx.moveTo(cx + s * 0.55, cy + s * 0.1); ctx.lineTo(cx + s * 1.05, cy - s * 0.25); }
    else if (glyph === 'skull') { ctx.arc(cx, cy - s * 0.15, s * 0.75, Math.PI * 0.95, Math.PI * 2.05);
      ctx.lineTo(cx + s * 0.45, cy + s * 0.8); ctx.lineTo(cx - s * 0.45, cy + s * 0.8); ctx.closePath(); }
    else if (glyph === 'maw') { ctx.arc(cx, cy, s, Math.PI * 0.15, Math.PI * 0.85);
      ctx.moveTo(cx - s, cy - s * 0.45); ctx.arc(cx, cy - s * 0.9, s, Math.PI * 0.2, Math.PI * 0.8, true);
      for (let i = -2; i <= 2; i++) { ctx.moveTo(cx + i * s * 0.42, cy + s * 0.55);
        ctx.lineTo(cx + i * s * 0.42 + s * 0.16, cy + s * 0.1); } }
    ctx.stroke();
    if (glyph === 'skull') { ctx.fillStyle = '#141a20';
      ctx.beginPath(); ctx.arc(cx - s * 0.32, cy - s * 0.1, s * 0.17, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + s * 0.32, cy - s * 0.1, s * 0.17, 0, 7); ctx.fill(); }
  }

  function drawPortrait(u, x, y, w, h) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, u.dark); g.addColorStop(1, '#0a1c2a');
    ctx.fillStyle = g; rr(x, y, w, h, 8); ctx.fill();
    ctx.strokeStyle = u.color; ctx.lineWidth = 2; rr(x, y, w, h, 8); ctx.stroke();
    const cx = x + w / 2, cy = y + h * 0.46, s = Math.min(w, h) * 0.30;
    /* shoulders + hood silhouette */
    ctx.fillStyle = u.color; ctx.beginPath();
    ctx.ellipse(cx, y + h * 1.02, w * 0.42, h * 0.42, 0, Math.PI, 7); ctx.fill();
    ctx.fillStyle = u.dark; ctx.beginPath(); ctx.arc(cx, cy, s * 1.25, 0, 7); ctx.fill();
    ctx.fillStyle = u.side === 'hero' ? '#f0c8a0' : '#c9d4c5';
    ctx.beginPath(); ctx.arc(cx, cy + s * 0.12, s * 0.82, 0, 7); ctx.fill();
    ctx.fillStyle = u.dark; ctx.beginPath();
    ctx.arc(cx, cy - s * 0.28, s * 0.86, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
    /* eyes */
    ctx.fillStyle = '#10202e';
    ctx.beginPath(); ctx.arc(cx - s * 0.3, cy + s * 0.12, s * 0.09, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + s * 0.3, cy + s * 0.12, s * 0.09, 0, 7); ctx.fill();
    drawGlyph(u.glyph, x + w - 16, y + 16, 9, u.color);
  }

  function drawUnit(G, u, time) {
    if (!u.alive) return;
    const px = BX + u.rx * T + T / 2, py = BY + u.ry * T + T / 2;
    const bob = Math.sin(time / 500 + u.id * 1.7) * 1.6;
    const R = u.boss ? 27 : 21;
    /* ground shadow + side ring */
    ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.beginPath();
    ctx.ellipse(px, py + R * 0.95, R * 0.95, R * 0.34, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = u.side === 'hero' ? '#2fd4c4' : '#ff5e5e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(px, py + R * 0.92, R * 1.02, R * 0.4, 0, 0, 7); ctx.stroke();
    if (G.selected === u && G.phase === 'player') {
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.ellipse(px, py + R * 0.92,
        R * 1.18 + Math.sin(time / 200) * 2, R * 0.48, 0, 0, 7); ctx.stroke();
    }
    /* body: cloak cone + head + weapon glyph badge */
    const top = py - R - 6 + bob;
    const g = ctx.createLinearGradient(px, top, px, py + R);
    g.addColorStop(0, u.color); g.addColorStop(1, u.dark);
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(px, top); ctx.quadraticCurveTo(px + R, py - R * 0.1, px + R * 0.82, py + R * 0.92);
    ctx.lineTo(px - R * 0.82, py + R * 0.92);
    ctx.quadraticCurveTo(px - R, py - R * 0.1, px, top); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = u.side === 'hero' ? '#f0c8a0' : '#c9d4c5';
    ctx.beginPath(); ctx.arc(px, top + R * 0.34, R * 0.42, 0, 7); ctx.fill();
    ctx.fillStyle = u.dark; ctx.beginPath();
    ctx.arc(px, top + R * 0.22, R * 0.45, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.fillStyle = '#10202e';
    ctx.beginPath(); ctx.arc(px - R * 0.16, top + R * 0.38, 2.2, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(px + R * 0.16, top + R * 0.38, 2.2, 0, 7); ctx.fill();
    drawGlyph(u.glyph, px, py + R * 0.38, R * 0.34, 'rgba(255,255,255,.92)');
    if (u.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (u.flash * 0.7).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(px, py, R + 4, 0, 7); ctx.fill(); }
    if (u.shield > 0) { ctx.strokeStyle = 'rgba(120,220,255,.85)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(px, py - 2, R + 6, 0, 7); ctx.stroke(); }
    if (u.rooted) txt('⚓', px + R, py - R, 15, '#ffd166', 'center', 800);
    if (u.marked) txt('◎', px - R, py - R, 16, '#ff8fab', 'center', 800);
    /* HP bar + AP pips */
    const bw = u.boss ? 58 : 46, bx = px - bw / 2, by = py - R - 20 + bob;
    ctx.fillStyle = 'rgba(4,18,28,.85)'; rr(bx - 1, by - 1, bw + 2, 9, 3); ctx.fill();
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#51d88a' : frac > 0.25 ? '#ffb347' : '#ff5e5e';
    if (frac > 0) { rr(bx, by, bw * frac, 7, 3); ctx.fill(); }
    if (u.shield > 0) { ctx.fillStyle = '#78dcff';
      rr(bx, by, Math.min(bw, bw * u.shield / u.maxHp), 3, 2); ctx.fill(); }
    if (u.side === 'hero') for (let i = 0; i < u.maxAp; i++) {
      ctx.fillStyle = i < u.ap ? '#ffe066' : 'rgba(255,255,255,.25)';
      ctx.beginPath(); ctx.arc(px - (u.maxAp - 1) * 6 + i * 12, by - 7, 3.6, 0, 7); ctx.fill();
    }
    if (u.boss) shadowText('VESSKAR', px, by - 18, 13, '#ffb3c6', 'center', 800);
  }

  function burst(x, y, color, n, speed) {
    for (let i = 0; i < (n || 14); i++) {
      const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * (speed || 2.2);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2,
        life: 1, color, r: 2 + Math.random() * 3 });
    }
  }
  function floater(x, y, text, color, big) {
    floaters.push({ x, y, text, color, life: 1, big: !!big });
  }
  function addShake(n) { shake = Math.min(10, shake + n); }

  const R = {};
  R.fx = { burst, floater, addShake,
    tileCenter(x, y) { return [BX + x * T + T / 2, BY + y * T + T / 2]; } };
  R.helpers = { rr, txt, shadowText, drawPortrait, drawGlyph, hash };
  R._drawTile = drawTile; R._drawUnit = drawUnit;
  R._fxState = { particles, floaters, get shake() { return shake; },
    set shake(v) { shake = v; } };
  R.init = function (canvas) { cv = canvas; ctx = cv.getContext('2d'); return ctx; };
  R.ctx = function () { return ctx; };
  return R;
})();

/* ---- HUD + overlays (same module, attached after core painters) ---- */
(function () {
  const T = NT.TILE, BX = NT.BOARD_X, BY = NT.BOARD_Y;
  const H = NT.render.helpers;
  let ctx;
  function C() { return ctx || (ctx = NT.render.ctx()); }
  function panel(x, y, w, h, fill) { const c = C();
    c.fillStyle = fill || 'rgba(7,30,46,.92)'; H.rr(x, y, w, h, 10); c.fill();
    c.strokeStyle = '#1d5a7a'; c.lineWidth = 2; H.rr(x, y, w, h, 10); c.stroke(); }
  function bar(x, y, w, h, frac, color, label) { const c = C();
    c.fillStyle = 'rgba(0,0,0,.55)'; H.rr(x, y, w, h, 4); c.fill();
    if (frac > 0) { c.fillStyle = color; H.rr(x, y, Math.max(6, w * Math.min(1, frac)), h, 4); c.fill(); }
    if (label) H.txt(label, x + w / 2, y + h / 2 + 0.5, 12, '#eafcff', 'center', 800); }

  function drawTopStrip(G, time) {
    const c = C();
    panel(8, 6, 1264, 56, 'rgba(6,26,40,.95)');
    H.shadowText('THE NINTH TIDE', 24, 22, 20, '#7df0e2', 'left', 800);
    H.txt(G.mission.name, 24, 46, 13.5, '#bfe6f2', 'left', 700);
    /* objective banner */
    panel(330, 11, 430, 46, 'rgba(10,44,64,.95)');
    H.txt('OBJECTIVE', 545, 22, 10.5, '#ffb347', 'center', 800);
    H.txt(G.mission.objective, 545, 42, 15.5, '#ffffff', 'center', 800);
    /* round + phase */
    H.shadowText('ROUND ' + G.round, 800, 22, 18, '#ffffff', 'left', 800);
    H.txt(G.phase === 'player' ? 'Hero phase' : G.phase === 'enemy' ? 'Enemy phase' : '—',
      800, 46, 13.5, G.phase === 'player' ? '#51d88a' : '#ff8f8f', 'left', 700);
    /* tide gauge: three pips + wave fill */
    const gx = 940, gy = 12, gw = 220, gh = 30;
    H.txt('TIDE GAUGE', gx, gy - 1, 10.5, '#7df0e2', 'left', 800);
    c.fillStyle = 'rgba(0,0,0,.6)'; H.rr(gx, gy + 8, gw, gh, 8); c.fill();
    const frac = G.tideActive ? 1 : G.tide / 3;
    const grad = c.createLinearGradient(gx, 0, gx + gw, 0);
    grad.addColorStop(0, '#1f8ac0'); grad.addColorStop(1, '#2fd4c4');
    c.fillStyle = grad;
    if (frac > 0) { H.rr(gx + 2, gy + 10, (gw - 4) * frac, gh - 4, 6); c.fill(); }
    c.strokeStyle = '#2fd4c4'; c.lineWidth = 2; H.rr(gx, gy + 8, gw, gh, 8); c.stroke();
    for (let i = 1; i < 3; i++) { c.strokeStyle = 'rgba(255,255,255,.5)';
      c.beginPath(); c.moveTo(gx + gw * i / 3, gy + 10); c.lineTo(gx + gw * i / 3, gy + 8 + gh - 2); c.stroke(); }
    H.txt(G.tideActive ? '≈ HIGH TIDE ≈' : 'TIDE ' + G.tide + ' / 3',
      gx + gw / 2, gy + 8 + gh / 2, 14, '#ffffff', 'center', 800);
    /* mute + help buttons */
    G.buttons.mute = { x: 1180, y: 12, w: 40, h: 40 };
    G.buttons.help = { x: 1226, y: 12, w: 40, h: 40 };
    for (const [key, label] of [['mute', NT.audio.muted ? '✕' : '♪'], ['help', '?']]) {
      const b = G.buttons[key]; panel(b.x, b.y, b.w, b.h, 'rgba(13,54,78,.95)');
      H.txt(label, b.x + b.w / 2, b.y + b.h / 2, 19, '#bfe6f2', 'center', 800);
    }
    /* turn order chips under the strip, above board */
    const order = G.units.filter(u => u.alive).slice().sort((a, b) => b.init - a.init);
    let ox = BX + 2;
    H.txt('TURN', ox + 14, BY - 11, 10, '#7df0e2', 'center', 800); ox += 34;
    for (const u of order.slice(0, 13)) {
      const w = 40;
      c.fillStyle = u.side === 'hero' ? 'rgba(13,80,80,.92)' : 'rgba(90,26,32,.92)';
      if (G.selected === u) { c.fillStyle = 'rgba(120,100,20,.95)'; }
      H.rr(ox, BY - 20, w, 18, 6); c.fill();
      c.strokeStyle = u.color; c.lineWidth = 1.6; H.rr(ox, BY - 20, w, 18, 6); c.stroke();
      H.drawGlyph(u.glyph, ox + 11, BY - 11, 5.5, '#ffffff');
      H.txt(String(u.init), ox + 28, BY - 11, 11.5, '#ffffff', 'center', 800);
      ox += w + 4;
    }
    if (G.tideActive) H.shadowText('≈ LOW GROUND UNDER ≈',
      700, BY - 11, 13.5, '#7df0e2', 'center', 800);
  }

  function drawPanel(G, time) {
    const c = C(), px = 800, pw = 464;
    panel(px, BY, pw, 576);
    const u = G.inspect || G.selected;
    if (!u) { H.txt('Select a hero', px + pw / 2, BY + 60, 18, '#bfe6f2', 'center', 700); }
    else {
      H.drawPortrait(u, px + 16, BY + 14, 104, 124);
      H.shadowText(u.name, px + 136, BY + 30, u.name.length > 18 ? 19 : 24, '#ffffff', 'left', 800);
      H.txt(u.side === 'foe' ? u.title : u.className + ' · ' + u.title,
        px + 136, BY + 56, 14.5, u.color, 'left', 700);
      H.txt(u.weapon + '  ·  DMG ' + u.dmg + '  ·  RNG ' + u.range[0] + '–' + u.range[1] +
        '  ·  DEF ' + u.def, px + 136, BY + 80, 13.5, '#bfe6f2', 'left', 600);
      const terr = NT.TERRAIN[G.map[u.y][u.x]];
      H.txt('Standing: ' + terr.name + (G.tideActive && terr.low ? ' (UNDER TIDE!)' : ''),
        px + 136, BY + 102, 13.5, G.tideActive && terr.low ? '#ffb347' : '#9fc6d8', 'left', 700);
      bar(px + 136, BY + 114, 300, 20, u.hp / u.maxHp,
        u.hp / u.maxHp > 0.5 ? '#51d88a' : '#ffb347',
        'HP ' + Math.max(0, u.hp) + ' / ' + u.maxHp + (u.shield ? '  +' + u.shield + ' shield' : ''));
      /* AP pips */
      H.txt('AP', px + 16, BY + 158, 13, '#ffe066', 'left', 800);
      for (let i = 0; i < u.maxAp; i++) {
        c.fillStyle = i < u.ap ? '#ffe066' : 'rgba(255,255,255,.18)';
        c.beginPath(); c.arc(px + 52 + i * 26, BY + 158, 9, 0, 7); c.fill();
        c.strokeStyle = 'rgba(0,0,0,.4)'; c.stroke();
      }
      if (u.rooted) H.txt('⚓ rooted', px + 180, BY + 158, 13, '#ffd166', 'left', 700);
      if (u.marked) H.txt('◎ marked +4', px + 262, BY + 158, 13, '#ff8fab', 'left', 700);
      if (u.boss) { bar(px + 16, BY + 176, pw - 32, 16, u.hp / u.maxHp, '#ff3b6b',
        'BOSS — ' + Math.max(0, u.hp) + ' HP'); }
    }
    /* action buttons */
    const sel = G.selected;
    const acts = NT.actionsFor(G);
    G.buttons.actions = [];
    let ay = BY + 206;
    H.txt(sel && G.phase === 'player' ? 'ACTIONS — ' + sel.name : 'ACTIONS',
      px + 16, ay, 13, '#7df0e2', 'left', 800); ay += 14;
    acts.forEach((a, i) => {
      const bx = px + 16 + (i % 2) * 222, by = ay + Math.floor(i / 2) * 58;
      const active = G.mode === a.id;
      panel(bx, by, 212, 50, active ? 'rgba(120,100,20,.95)' : a.enabled ? 'rgba(13,54,78,.95)' : 'rgba(20,34,44,.8)');
      H.txt((i + 1) + '  ' + a.name, bx + 12, by + 17, 15.5,
        a.enabled ? '#ffffff' : '#6d8595', 'left', 800);
      H.txt(a.desc + '  ·  ' + a.ap + ' AP', bx + 12, by + 37, 12,
        a.enabled ? '#bfe6f2' : '#546b7a', 'left', 600);
      G.buttons.actions.push({ x: bx, y: by, w: 212, h: 50, id: a.id, enabled: a.enabled });
    });
    ay += Math.ceil(acts.length / 2) * 58 + 8;
    /* roster mini-list */
    H.txt('REEF COMPANY', px + 16, ay, 12, '#7df0e2', 'left', 800); ay += 16;
    for (const h of G.units.filter(v => v.side === 'hero')) {
      c.fillStyle = h.alive ? h.color : '#3a4750';
      c.beginPath(); c.arc(px + 26, ay + 8, 7, 0, 7); c.fill();
      H.txt(h.name + ' · ' + h.className, px + 42, ay + 8, 13,
        h.alive ? '#eafcff' : '#5d707c', 'left', 700);
      bar(px + 250, ay + 1, 130, 13, Math.max(0, h.hp) / h.maxHp,
        h.hp / h.maxHp > 0.5 ? '#51d88a' : '#ffb347', null);
      H.txt(h.alive ? h.hp + ' HP' : 'down', px + 392, ay + 8, 12, '#bfe6f2', 'left', 700);
      ay += 24;
    }
    const foesLeft = G.units.filter(v => v.side === 'foe' && v.alive).length;
    H.txt('Foes remaining: ' + foesLeft, px + 16, ay + 6, 14, '#ffb3b3', 'left', 800);
    /* end turn button */
    const eb = { x: px + 240, y: BY + 576 - 58, w: 208, h: 46 };
    G.buttons.endTurn = eb;
    panel(eb.x, eb.y, eb.w, eb.h, G.phase === 'player' ? 'rgba(20,110,80,.95)' : 'rgba(30,44,54,.9)');
    H.txt('END ROUND ⏎', eb.x + eb.w / 2, eb.y + eb.h / 2, 17, '#ffffff', 'center', 800);
    const rb = { x: px + 16, y: BY + 576 - 58, w: 208, h: 46 };
    G.buttons.restart = rb;
    panel(rb.x, rb.y, rb.w, rb.h, 'rgba(13,54,78,.95)');
    H.txt('RESTART MISSION', rb.x + rb.w / 2, rb.y + rb.h / 2, 15, '#bfe6f2', 'center', 800);
  }

  function drawLog(G) {
    panel(8, 668, 1264, 46, 'rgba(6,26,40,.95)');
    const lines = G.log.slice(-2);
    lines.forEach((l, i) => H.txt(l, 24, 682 + i * 20, 14,
      i === lines.length - 1 ? '#eafcff' : '#8fb8c9', 'left', 600));
    H.txt('Click hero → blue tiles move · red tiles attack · Tab cycle · Space end round · H help',
      1256, 692, 12.5, '#6d97ab', 'right', 600);
  }

  function drawForecast(G) {
    if (!G.forecast) return;
    const c = C(), f = G.forecast;
    const w = 252, h = f.counter ? 118 : 92;
    let x = f.sx > 480 ? f.sx - w - 30 : f.sx + 30;
    x = Math.max(12, Math.min(792 - w, x));
    let y = Math.min(660 - h, Math.max(84, f.sy - h - 14));
    panel(x, y, w, h, 'rgba(8,20,32,.96)');
    c.strokeStyle = '#ffb347'; c.lineWidth = 2; H.rr(x, y, w, h, 10); c.stroke();
    H.txt(f.title, x + 14, y + 18, 15, '#ffffff', 'left', 800);
    H.txt('Hit ' + f.hit + '%    Damage ' + f.dmg, x + 14, y + 44, 15, '#ffe066', 'left', 800);
    H.txt(f.note, x + 14, y + 66, 12.5, '#bfe6f2', 'left', 600);
    if (f.counter) H.txt('Counter: ' + f.counter, x + 14, y + 92, 13, '#ff8f8f', 'left', 700);
  }

  function drawHighlights(G, time) {
    const c = C();
    const pulse = 0.5 + Math.sin(time / 280) * 0.14;
    for (const key of G.moveTiles) {
      const [x, y] = key.split(',').map(Number);
      c.fillStyle = 'rgba(64,160,255,' + (pulse * 0.55).toFixed(3) + ')';
      c.fillRect(BX + x * T + 2, BY + y * T + 2, T - 4, T - 4);
      c.strokeStyle = 'rgba(160,220,255,.9)'; c.lineWidth = 2;
      c.strokeRect(BX + x * T + 3, BY + y * T + 3, T - 6, T - 6);
      c.fillStyle = 'rgba(255,255,255,.85)';
      c.beginPath(); c.arc(BX + x * T + T / 2, BY + y * T + T / 2, 4, 0, 7); c.fill();
    }
    for (const key of G.atkTiles) {
      const [x, y] = key.split(',').map(Number);
      c.fillStyle = 'rgba(255,70,70,' + (pulse * 0.5).toFixed(3) + ')';
      c.fillRect(BX + x * T + 2, BY + y * T + 2, T - 4, T - 4);
      c.strokeStyle = 'rgba(255,170,170,.95)'; c.lineWidth = 2;
      c.strokeRect(BX + x * T + 3, BY + y * T + 3, T - 6, T - 6);
    }
    for (const key of G.aoeTiles) {
      const [x, y] = key.split(',').map(Number);
      c.fillStyle = 'rgba(255,150,40,.55)';
      c.fillRect(BX + x * T + 2, BY + y * T + 2, T - 4, T - 4);
      H.txt('✦', BX + x * T + T / 2, BY + y * T + T / 2, 22, '#fff3d6', 'center', 800);
    }
    if (G.path && G.path.length) {
      c.strokeStyle = '#ffe066'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath();
      G.path.forEach(([x, y], i) => { const cx = BX + x * T + T / 2, cy = BY + y * T + T / 2;
        i ? c.lineTo(cx, cy) : c.moveTo(cx, cy); });
      c.stroke();
    }
    if (G.cursor) { c.strokeStyle = '#ffffff'; c.lineWidth = 3;
      c.strokeRect(BX + G.cursor.x * T + 2, BY + G.cursor.y * T + 2, T - 4, T - 4); }
    if (G.hover) { c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 2.5;
      c.strokeRect(BX + G.hover.x * T + 2, BY + G.hover.y * T + 2, T - 4, T - 4); }
  }

  function drawTitle(G, time) {
    const c = C();
    c.fillStyle = 'rgba(3,16,28,.62)'; c.fillRect(0, 0, 1280, 720);
    /* rising wave silhouette */
    c.fillStyle = 'rgba(16,90,130,.55)'; c.beginPath(); c.moveTo(0, 720);
    for (let x = 0; x <= 1280; x += 32)
      c.lineTo(x, 640 + Math.sin(x / 90 + time / 600) * 16);
    c.lineTo(1280, 720); c.closePath(); c.fill();
    H.shadowText('THE NINTH TIDE', 640, 120, 76, '#aef5e9', 'center', 800);
    H.shadowText('turn-based tactics on the drowned reef of Vessal', 640, 172, 21, '#bfe6f2', 'center', 700);
    H.txt('Every third round the tide rises and takes the low ground. Hold the spires. Slay what feeds below.',
      640, 206, 16, '#ffe9b8', 'center', 700);
    G.buttons.missions = [];
    NT.MISSIONS.forEach((m, i) => {
      const x = 190 + i * 310, y = 250, w = 280, h = 210;
      panel(x, y, w, h, 'rgba(8,34,52,.96)');
      c.strokeStyle = '#2fd4c4'; c.lineWidth = 2.5; H.rr(x, y, w, h, 10); c.stroke();
      H.txt('MISSION ' + ['I', 'II', 'III'][i], x + w / 2, y + 34, 15, '#ffb347', 'center', 800);
      H.shadowText(m.name.split('—')[1].trim(), x + w / 2, y + 66, 21, '#ffffff', 'center', 800);
      wrap(m.intro, x + w / 2, y + 102, w - 36, 14, '#bfe6f2');
      H.txt(m.objective, x + w / 2, y + 146, 13, '#7df0e2', 'center', 800);
      panel(x + 55, y + h - 52, w - 110, 38, 'rgba(20,110,80,.95)');
      H.txt('▶  DEPLOY', x + w / 2, y + h - 33, 16, '#ffffff', 'center', 800);
      G.buttons.missions.push({ x, y, w, h, mission: i });
    });
    H.txt('Mouse or keyboard · Arrows/WASD cursor · Enter confirm · Tab cycle hero · Space end round · 1–4 actions · H help · M mute',
      640, 512, 15, '#bfe6f2', 'center', 700);
    H.txt(NT.TIPS[G.round % NT.TIPS.length], 640, 544, 14.5, '#8fb8c9', 'center', 600);
  }

  function wrap(text, cx, y, maxW, size, color) {
    const c = C(); c.font = '600 ' + size + 'px "Trebuchet MS",Verdana,sans-serif';
    const words = text.split(' '); let line = '', ly = y;
    for (const w of words) {
      if (c.measureText(line + ' ' + w).width > maxW && line) {
        H.txt(line, cx, ly, size, color, 'center', 600); line = w; ly += size + 5;
      } else line = line ? line + ' ' + w : w;
    }
    if (line) H.txt(line, cx, ly, size, color, 'center', 600);
    return ly;
  }

  function drawEnd(G, time) {
    const c = C(), win = G.screen === 'victory';
    c.fillStyle = win ? 'rgba(4,34,30,.66)' : 'rgba(40,8,14,.7)'; c.fillRect(0, 0, 1280, 720);
    panel(340, 118, 600, 462, 'rgba(7,30,46,.97)');
    c.strokeStyle = win ? '#51d88a' : '#ff5e5e'; c.lineWidth = 3;
    H.rr(340, 118, 600, 462, 12); c.stroke();
    H.shadowText(win ? '✦ VICTORY ✦' : 'THE TIDE TAKES ALL', 640, 190, 52,
      win ? '#a8ffc9' : '#ffb3b3', 'center', 800);
    H.txt(G.mission.name, 640, 236, 18, '#bfe6f2', 'center', 700);
    const s = G.stats;
    const rows = [['Rounds fought', s.rounds], ['Foes defeated', s.kills + ' / ' + s.foesTotal],
      ['Damage dealt', s.dealt], ['Damage taken', s.taken],
      ['Heroes standing', s.heroesLeft + ' / 5'], ['Tides weathered', s.tides]];
    rows.forEach(([k, v], i) => {
      const y = 288 + i * 36;
      H.txt(k, 470, y, 17, '#9fc6d8', 'left', 600);
      H.txt(String(v), 810, y, 19, '#ffffff', 'right', 800);
    });
    H.shadowText('Rating: ' + G.rating, 640, 288 + rows.length * 36 + 2, 22, '#ffe066', 'center', 800);
    G.buttons.again = { x: 430, y: 518, w: 190, h: 46 };
    G.buttons.menu = { x: 660, y: 518, w: 190, h: 46 };
    panel(G.buttons.again.x, G.buttons.again.y, 190, 46, 'rgba(20,110,80,.95)');
    H.txt(win && G.mission.id < 3 ? 'NEXT MISSION ▶' : 'PLAY AGAIN', 525, G.buttons.again.y + 23, 16, '#ffffff', 'center', 800);
    panel(G.buttons.menu.x, G.buttons.menu.y, 190, 46, 'rgba(13,54,78,.95)');
    H.txt('MISSION SELECT', 755, G.buttons.menu.y + 23, 16, '#bfe6f2', 'center', 800);
  }

  function drawHelp(G) {
    const c = C();
    c.fillStyle = 'rgba(3,16,28,.78)'; c.fillRect(0, 0, 1280, 720);
    panel(290, 90, 700, 540, 'rgba(7,30,46,.98)');
    H.shadowText('HOW TO PLAY', 640, 132, 34, '#aef5e9', 'center', 800);
    const lines = [
      ['Goal', 'Complete the objective before your five heroes fall.'],
      ['Hero phase', 'Click a hero, then a blue tile to move (1 AP) or a red foe to attack (1 AP).'],
      ['Abilities', 'Each hero has 2 abilities (keys 2–3). Attack is key 1, Wait is key 4.'],
      ['The tide', 'The gauge fills each round. At 3, low basins and shallows go under:'],
      ['', 'units there take 6 damage and lose 1 AP. Spires and rock stay dry.'],
      ['Terrain', 'Spire +1 range · Reef rock +3 DEF · Coral heals 4 · Ruins block.'],
      ['Forecast', 'Hover a foe to see hit chance, damage and counter-attack.'],
      ['Keyboard', 'Arrows/WASD cursor · Enter confirm · Esc cancel · Tab next hero'],
      ['', 'Space end round · 1–4 actions · H help · M mute'],
      ['Campaign', 'Three missions: rout the steps, survive the spires, slay Vesskar.']
    ];
    lines.forEach(([k, v], i) => {
      const y = 186 + i * 38;
      if (k) H.txt(k, 350, y, 16, '#ffb347', 'left', 800);
      H.txt(v, 500, y, 15.5, '#eafcff', 'left', 600);
    });
    H.txt('Click anywhere or press H / Esc to close', 640, 600, 14, '#8fb8c9', 'center', 600);
  }

  NT.render.draw = function (G, time) {
    const c = C(), fx = NT.render._fxState;
    /* sea backdrop */
    const bg = c.createLinearGradient(0, 0, 0, 720);
    bg.addColorStop(0, '#0a2c42'); bg.addColorStop(1, '#04121e');
    c.fillStyle = bg; c.fillRect(0, 0, 1280, 720);
    c.save();
    if (fx.shake > 0.2) { c.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
      fx.shake *= 0.86; }
    /* board frame + tiles */
    c.fillStyle = 'rgba(0,0,0,.5)'; H.rr(BX - 6, BY - 6, NT.W * T + 12, NT.H * T + 12, 10); c.fill();
    for (let y = 0; y < NT.H; y++) for (let x = 0; x < NT.W; x++) NT.render._drawTile(G, x, y, time);
    if (G.screen === 'play') drawHighlights(G, time);
    const sorted = G.units.filter(u => u.alive).slice().sort((a, b) => a.ry - b.ry);
    for (const u of sorted) NT.render._drawUnit(G, u, time);
    /* particles + floaters */
    for (let i = fx.particles.length - 1; i >= 0; i--) {
      const p = fx.particles[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.03;
      if (p.life <= 0) { fx.particles.splice(i, 1); continue; }
      c.globalAlpha = Math.max(0, p.life); c.fillStyle = p.color;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); c.globalAlpha = 1;
    }
    for (let i = fx.floaters.length - 1; i >= 0; i--) {
      const f = fx.floaters[i]; f.y -= 0.9; f.life -= 0.016;
      if (f.life <= 0) { fx.floaters.splice(i, 1); continue; }
      c.globalAlpha = Math.min(1, f.life * 1.6);
      H.shadowText(f.text, f.x, f.y, f.big ? 30 : 21, f.color, 'center', 800);
      c.globalAlpha = 1;
    }
    drawTopStrip(G, time);
    drawPanel(G, time);
    drawLog(G);
    if (G.screen === 'play') drawForecast(G);
    if (G.banner && time < G.banner.until) {
      const a = Math.min(1, (G.banner.until - time) / 500);
      c.globalAlpha = a;
      panel(450, 96, 380, 56, 'rgba(6,26,40,.88)');
      H.shadowText(G.banner.text, 640, 124, 27, G.banner.color || '#aef5e9', 'center', 800);
      c.globalAlpha = 1;
    }
    if (G.screen === 'title') drawTitle(G, time);
    if (G.screen === 'victory' || G.screen === 'defeat') drawEnd(G, time);
    if (G.help) drawHelp(G);
    c.restore();
  };
})();
