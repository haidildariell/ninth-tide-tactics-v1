'use strict';
/* The Ninth Tide — game logic: turns, AP, tide cycle, enemy AI, input, shots. */
(function () {
  const T = NT.TILE, BX = NT.BOARD_X, BY = NT.BOARD_Y;
  const cv = document.getElementById('cv');
  NT.render.init(cv);
  const fx = NT.render.fx;
  let seed = 1;
  function rng() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  const key = (x, y) => x + ',' + y;
  const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const inBoard = (x, y) => x >= 0 && y >= 0 && x < NT.W && y < NT.H;

  const G = {
    screen: 'title', mission: NT.MISSIONS[0], map: NT.MISSIONS[0].map,
    units: [], round: 1, tide: 0, tideActive: false, phase: 'player',
    selected: null, inspect: null, mode: 'attack', help: false,
    moveTiles: new Set(), atkTiles: new Set(), aoeTiles: new Set(), path: [],
    hover: null, cursor: null, forecast: null, log: [], banner: null,
    buttons: {}, busy: false, stats: null, rating: '', anims: []
  };
  window.NT_GAME = G;

  let nextId = 1;
  function makeUnit(side, def, name, className, x, y) {
    return { id: nextId++, side, name, className, title: def.title || className,
      weapon: def.weapon || className, glyph: def.glyph, color: def.color, dark: def.dark,
      x, y, rx: x, ry: y, hp: def.hp, maxHp: def.hp, ap: def.ap, maxAp: def.ap,
      move: def.move, range: def.range.slice(), dmg: def.dmg, hit: def.hit, def: def.def,
      init: def.init, abilities: def.abilities || [], ai: def.ai || null,
      boss: !!def.boss, shield: 0, rooted: false, marked: false, alive: true, flash: 0 };
  }

  function log(msg) { G.log.push(msg); if (G.log.length > 40) G.log.shift(); }
  function banner(text, color, ms) {
    G.banner = { text, color, until: performance.now() + (ms || 1600) };
  }
  function terrainAt(x, y) { return NT.TERRAIN[G.map[y][x]]; }
  function unitAt(x, y) { return G.units.find(u => u.alive && u.x === x && u.y === y) || null; }
  function effRange(u) { return u.range[1] + (terrainAt(u.x, u.y).high ? 1 : 0); }

  function startMission(idx, keepScreen) {
    const m = NT.MISSIONS[idx];
    G.mission = m; G.map = m.map; G.round = 1; G.tide = 0; G.tideActive = false;
    G.phase = 'player'; G.mode = 'attack'; G.help = false; G.busy = false;
    G.units = []; nextId = 1;
    for (const h of NT.HEROES) {
      const def = NT.CLASSES[h.cls];
      G.units.push(makeUnit('hero', def, h.name, def.name, h.x, h.y));
    }
    for (const [kind, x, y] of m.foes) {
      const def = Object.assign({}, NT.FOES[kind], {
        title: NT.FOES[kind].boss ? 'Boss of the Reef · Tide Maw (AoE)' : 'Foe of the reef',
        weapon: NT.FOES[kind].boss ? 'Tide Maw' : NT.FOES[kind].name });
      G.units.push(makeUnit('foe', def, def.name, def.name, x, y));
    }
    G.stats = { rounds: 1, kills: 0, foesTotal: m.foes.length, dealt: 0, taken: 0,
      heroesLeft: 5, tides: 0 };
    G.log = [];
    log(m.name + ' — ' + m.objective + '.');
    log('Tide gauge 0/3. Low ground (blue chevrons) drowns on the third tide.');
    G.selected = G.units[0]; G.inspect = G.units[0];
    G.cursor = { x: G.selected.x, y: G.selected.y };
    if (!keepScreen) G.screen = 'play';
    refreshHighlights();
  }

  /* Dijkstra over terrain move costs; occupied tiles block passage for foes. */
  function reachable(u, budget) {
    const best = new Map(), prev = new Map();
    const start = key(u.x, u.y); best.set(start, 0);
    const queue = [[0, u.x, u.y]];
    while (queue.length) {
      queue.sort((a, b) => a[0] - b[0]);
      const [cost, x, y] = queue.shift();
      if (cost > best.get(key(x, y))) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!inBoard(nx, ny)) continue;
        const terr = terrainAt(nx, ny);
        if (!terr.pass) continue;
        const occ = unitAt(nx, ny);
        if (occ && occ !== u) continue;
        const nc = cost + terr.move + (G.tideActive && terr.low ? 1 : 0);
        if (nc > budget) continue;
        if (nc < (best.get(key(nx, ny)) ?? 999)) {
          best.set(key(nx, ny), nc); prev.set(key(nx, ny), key(x, y));
          queue.push([nc, nx, ny]);
        }
      }
    }
    best.delete(start);
    return { tiles: best, prev };
  }
  function pathTo(prev, x, y) {
    const path = []; let k = key(x, y);
    while (k) { const [px, py] = k.split(',').map(Number); path.unshift([px, py]); k = prev.get(k); }
    return path;
  }

  function currentAbility(u) {
    if (!u || G.mode === 'attack' || G.mode === 'move' || G.mode === 'wait') return null;
    return u.abilities.find(a => a.id === G.mode) || null;
  }

  function refreshHighlights() {
    G.moveTiles = new Set(); G.atkTiles = new Set(); G.aoeTiles = new Set(); G.path = [];
    const u = G.selected;
    if (!u || !u.alive || G.phase !== 'player' || G.screen !== 'play') return;
    const ab = currentAbility(u);
    if (G.mode === 'move' || G.mode === 'attack') {
      if (u.ap >= 1 && !u.rooted) G.moveTiles = new Set(reachable(u, u.move).tiles.keys());
      if (u.ap >= 1) {
        for (const f of G.units) if (f.alive && f.side === 'foe') {
          const d = dist(u, f);
          if (d >= u.range[0] && d <= effRange(u)) G.atkTiles.add(key(f.x, f.y));
        }
      }
    } else if (ab) {
      if (ab.dash) { if (u.ap >= ab.ap) G.moveTiles = new Set(reachable(u, ab.dash).tiles.keys()); }
      else if (u.ap >= ab.ap) {
        for (let y = 0; y < NT.H; y++) for (let x = 0; x < NT.W; x++) {
          if (Math.abs(x - u.x) + Math.abs(y - u.y) <= ab.range) {
            const t = unitAt(x, y);
            const wantsFoe = ab.dmg || ab.mark || ab.root;
            const wantsAlly = ab.heal || ab.shield;
            if ((wantsFoe && t && t.side === 'foe') || (wantsAlly && t && t.side === 'hero') ||
                (ab.aoe && !wantsAlly)) G.atkTiles.add(key(x, y));
          }
        }
      }
    }
  }

  NT.actionsFor = function () {
    const u = G.selected;
    const list = [{ id: 'attack', name: 'Attack', ap: 1, desc: 'Strike a foe in range',
      enabled: !!u && u.side === 'hero' && u.ap >= 1 && G.phase === 'player' }];
    if (u) for (const a of u.abilities) list.push({ id: a.id, name: a.name, ap: a.ap,
      desc: a.desc, enabled: u.side === 'hero' && u.ap >= a.ap && G.phase === 'player' &&
        !(a.selfShield && u.shield >= 12) });
    list.push({ id: 'wait', name: 'Wait', ap: 0, desc: 'End this hero (keep position)',
      enabled: !!u && u.side === 'hero' && G.phase === 'player' });
    return list;
  };

  function damage(target, amount, source, label) {
    let left = amount;
    if (target.shield > 0) { const absorbed = Math.min(target.shield, left);
      target.shield -= absorbed; left -= absorbed; }
    target.hp -= left; target.flash = 1;
    const [cx, cy] = fx.tileCenter(target.x, target.y);
    fx.floater(cx, cy - 34, '-' + amount + (label ? ' ' + label : ''),
      target.side === 'hero' ? '#ff8f8f' : '#ffe066', amount >= 12);
    fx.burst(cx, cy, target.color, amount >= 10 ? 20 : 12, 2.6);
    if (source && source.side === 'hero') G.stats.dealt += amount;
    if (target.side === 'hero') G.stats.taken += amount;
    if (target.hp <= 0 && target.alive) {
      target.alive = false; target.hp = 0;
      fx.burst(cx, cy, '#ffffff', 30, 3.4); fx.addShake(target.boss ? 8 : 4);
      log(target.name + (target.side === 'foe' ? ' is defeated!' : ' has fallen!'));
      if (target.side === 'foe') G.stats.kills++;
      NT.audio.hit();
    }
    checkEnd();
  }

  function heal(target, amount) {
    const real = Math.min(amount, target.maxHp - target.hp);
    target.hp += real;
    const [cx, cy] = fx.tileCenter(target.x, target.y);
    fx.floater(cx, cy - 34, '+' + real, '#7dffb0', false);
    fx.burst(cx, cy, '#51d88a', 14, 1.8);
    NT.audio.heal();
  }

  function forecastFor(attacker, defender, ability) {
    const terr = terrainAt(defender.x, defender.y);
    let hit = attacker.hit - terr.def * 3 - (G.tideActive && terrainAt(attacker.x, attacker.y).low ? 5 : 0);
    hit = Math.max(35, Math.min(98, hit));
    let dmg = ability && ability.dmg ? ability.dmg : attacker.dmg;
    dmg = Math.max(1, dmg - Math.floor(terr.def / 2) + (defender.marked ? 4 : 0) +
      (terrainAt(attacker.x, attacker.y).high ? 2 : 0));
    let counter = null;
    if (!ability) {
      const d = dist(attacker, defender);
      if (defender.alive && d >= defender.range[0] && d <= effRange(defender))
        counter = Math.max(1, Math.floor(defender.dmg * 0.6)) + ' dmg if it survives';
    }
    return { hit, dmg, counter,
      note: defender.name + ' on ' + terr.name + (terr.def ? ' (+' + terr.def + ' DEF)' : '') +
        (defender.shield ? ' · shield ' + defender.shield : '') };
  }

  function attack(attacker, defender) {
    attacker.ap -= 1;
    const f = forecastFor(attacker, defender, null);
    const [cx, cy] = fx.tileCenter(defender.x, defender.y);
    NT.audio.attack();
    if (rng() * 100 < f.hit) {
      log(attacker.name + ' hits ' + defender.name + ' for ' + f.dmg + '.');
      damage(defender, f.dmg, attacker);
      NT.audio.hit(); fx.addShake(3);
      if (defender.alive && f.counter) {
        const cd = Math.max(1, Math.floor(defender.dmg * 0.6) -
          Math.floor(terrainAt(attacker.x, attacker.y).def / 2));
        log(defender.name + ' counters for ' + cd + '.');
        damage(attacker, cd, defender, 'counter');
      }
    } else {
      log(attacker.name + ' misses ' + defender.name + ' (' + f.hit + '%).');
      fx.floater(cx, cy - 34, 'MISS', '#bfe6f2', false);
      NT.audio.miss();
    }
    afterAction();
  }

  function pushUnit(target, fromX, fromY) {
    const dx = Math.sign(target.x - fromX), dy = Math.sign(target.y - fromY);
    const nx = target.x + dx, ny = target.y + dy;
    if (inBoard(nx, ny) && terrainAt(nx, ny).pass && !unitAt(nx, ny)) {
      target.x = nx; target.y = ny; target.rx = nx; target.ry = ny;
      log(target.name + ' is pushed back!');
    }
  }

  function useAbility(u, ab, tx, ty) {
    u.ap -= ab.ap;
    const target = unitAt(tx, ty);
    const [cx, cy] = fx.tileCenter(tx, ty);
    log(u.name + ' uses ' + ab.name + '.');
    if (ab.selfShield) { u.shield += ab.selfShield; NT.audio.shield();
      fx.floater(cx, cy - 34, '+' + ab.selfShield + ' shield', '#78dcff'); }
    else if (ab.aoe) {
      fx.burst(cx, cy, ab.heal ? '#51d88a' : '#ffb347', 34, 3.6); fx.addShake(4);
      NT.audio.attack();
      for (let y = ty - ab.aoe; y <= ty + ab.aoe; y++)
        for (let x = tx - ab.aoe; x <= tx + ab.aoe; x++) {
          if (!inBoard(x, y) || Math.abs(x - tx) + Math.abs(y - ty) > ab.aoe) continue;
          const t = unitAt(x, y); if (!t) continue;
          if (ab.heal && t.side === u.side) heal(t, ab.heal);
          if (ab.dmg && t.side !== u.side) {
            damage(t, Math.max(1, ab.dmg - Math.floor(terrainAt(x, y).def / 2)), u);
            if (t.alive && (ab.knock || ab.id === 'surge')) pushUnit(t, u.x, u.y);
          }
        }
    } else if (target) {
      if (ab.heal) heal(target, ab.heal);
      if (ab.shield) { target.shield += ab.shield; NT.audio.shield();
        fx.floater(cx, cy - 34, '+' + ab.shield + ' shield', '#78dcff'); }
      if (ab.mark) { target.marked = true; NT.audio.select();
        fx.floater(cx, cy - 34, 'MARKED', '#ff8fab'); }
      if (ab.dmg) { const f = forecastFor(u, target, ab);
        if (rng() * 100 < f.hit + 5) { damage(target, f.dmg, u);
          if (ab.root && target.alive) { target.rooted = true;
            log(target.name + ' is pinned by the harpoon!'); } }
        else fx.floater(cx, cy - 34, 'MISS', '#bfe6f2'); }
    }
    G.mode = 'attack';
    afterAction();
  }

  function moveUnit(u, tx, ty, apCost) {
    const { prev } = reachable(u, apCost === 0 ? 99 : (G.mode === 'dash' ? 3 : u.move));
    const path = pathTo(prev, tx, ty);
    u.ap -= apCost;
    u.x = tx; u.y = ty;
    G.anims.push({ u, path, t: 0 });
    NT.audio.move();
    log(u.name + ' moves to ' + terrainAt(tx, ty).name + '.');
    if (G.mode === 'dash') G.mode = 'attack';
    afterAction();
  }

  function afterAction() {
    if (G.screen !== 'play') return;
    const u = G.selected;
    if (u && (!u.alive || u.ap <= 0)) {
      const next = G.units.find(v => v.side === 'hero' && v.alive && v.ap > 0);
      if (next) { select(next); return; }
    }
    refreshHighlights();
  }

  function select(u) {
    G.selected = u; G.inspect = u; G.mode = 'attack';
    G.cursor = { x: u.x, y: u.y };
    NT.audio.select();
    refreshHighlights();
  }

  /* ---------------- enemy phase ---------------- */
  function foeAct(u) {
    const heroes = G.units.filter(v => v.side === 'hero' && v.alive);
    if (!heroes.length || !u.alive) return;
    heroes.sort((a, b) => (a.hp + dist(u, a) * 4) - (b.hp + dist(u, b) * 4));
    let target = heroes[0];
    /* boss opens with Tide Maw on a clustered hero */
    if (u.boss && u.ap >= 2) {
      const clustered = heroes.find(h =>
        heroes.filter(o => Math.abs(o.x - h.x) + Math.abs(o.y - h.y) <= 1).length >= 2 &&
        dist(u, h) <= 3);
      if (clustered) { useAbility(u, u.abilities[0], clustered.x, clustered.y); return; }
    }
    let guard = 0;
    while (u.ap > 0 && u.alive && guard++ < 6) {
      target = heroes.filter(h => h.alive)
        .sort((a, b) => (a.hp + dist(u, a) * 4) - (b.hp + dist(u, b) * 4))[0];
      if (!target) return;
      const d = dist(u, target);
      if (d >= u.range[0] && d <= effRange(u)) { attack(u, target); continue; }
      if (u.rooted) { u.ap = 0; break; }
      /* move toward (or away, for kiting spitters) the target */
      const { tiles } = reachable(u, u.move);
      let bestTile = null, bestScore = -1e9;
      for (const k of tiles.keys()) {
        const [x, y] = k.split(',').map(Number);
        const nd = Math.abs(x - target.x) + Math.abs(y - target.y);
        const terr = terrainAt(x, y);
        let score = terr.def * 2 + (terr.high ? 3 : 0) - (G.tideActive && terr.low ? 8 : 0);
        if (u.ai === 'kite') score += nd >= 2 && nd <= 4 ? 20 - Math.abs(nd - 3) * 4 : -nd * 3;
        else score += nd >= u.range[0] && nd <= effRange(u) ? 24 : -nd * 4;
        if (score > bestScore) { bestScore = score; bestTile = [x, y]; }
      }
      if (!bestTile) { u.ap = 0; break; }
      const before = dist(u, target);
      u.x = bestTile[0]; u.y = bestTile[1]; u.rx = u.x; u.ry = u.y; u.ap -= 1;
      log(u.name + ' advances.');
      if (dist(u, target) >= before && u.ai !== 'kite') { /* stuck: still try attack */ }
    }
    u.ap = Math.max(0, u.ap);
  }

  function endRound() {
    if (G.phase !== 'player' || G.screen !== 'play' || G.busy) return;
    G.phase = 'enemy'; G.moveTiles.clear(); G.atkTiles.clear(); G.forecast = null;
    banner('ENEMY PHASE', '#ff8f8f', 1100);
    log('— Enemy phase —');
    const foes = G.units.filter(u => u.side === 'foe' && u.alive)
      .sort((a, b) => b.init - a.init);
    let i = 0;
    G.busy = true;
    const step = () => {
      if (G.screen !== 'play') { G.busy = false; return; }
      if (i >= foes.length) { G.busy = false; startRound(); return; }
      const foe = foes[i++];
      if (foe.alive) { G.inspect = foe; foeAct(foe); }
      setTimeout(step, G.fast ? 60 : 420);
    };
    setTimeout(step, G.fast ? 60 : 500);
  }

  function startRound() {
    G.round++; G.stats.rounds = G.round;
    /* tide cycle: gauge fills, third round the low ground goes under */
    G.tide++;
    if (G.tide >= 3) {
      G.tide = 0; G.tideActive = true; G.stats.tides++;
      banner('≈ THE TIDE RISES ≈', '#7df0e2', 2000);
      log('HIGH TIDE! Low basins and shallows are under water.');
      NT.audio.tide(); fx.addShake(5);
      for (const u of G.units) if (u.alive && terrainAt(u.x, u.y).low) {
        log(u.name + ' is caught by the tide: 6 damage, -1 AP.');
        u.ap = Math.max(0, u.ap - 1);
        damage(u, 6, null, 'tide');
      }
    } else {
      if (G.tideActive) log('The tide ebbs. Low ground is dry again.');
      G.tideActive = false;
      banner('ROUND ' + G.round, '#aef5e9', 1100);
      log('— Round ' + G.round + ' · tide gauge ' + G.tide + '/3 —');
      if (G.tide === 2) log('Warning: the tide rises next round. Leave the low ground!');
    }
    for (const u of G.units) if (u.alive) {
      u.ap = u.maxAp; u.rooted = false;
      if (G.tideActive && terrainAt(u.x, u.y).low) u.ap = Math.max(0, u.ap - 1);
      if (u.side === 'hero' && terrainAt(u.x, u.y).heal && u.hp < u.maxHp) {
        log(u.name + ' rests in the coral (+4 HP).'); heal(u, 4);
      }
    }
    G.phase = 'player'; G.mode = 'attack';
    const first = G.units.find(u => u.side === 'hero' && u.alive);
    if (first) select(first);
    if (G.mission.kind === 'survive' && G.round > G.mission.rounds) return victory();
    checkEnd();
  }

  function rating() {
    const s = G.stats;
    const score = s.heroesLeft * 20 + Math.max(0, 60 - s.rounds * 4) +
      (s.foesTotal ? s.kills / s.foesTotal * 40 : 0);
    return score >= 130 ? 'S — Reef Legend' : score >= 105 ? 'A — Tide Warden' :
      score >= 80 ? 'B — Reef Runner' : score >= 55 ? 'C — Survivor' : 'D — Washed Ashore';
  }
  function victory() {
    if (G.screen !== 'play') return;
    G.stats.heroesLeft = G.units.filter(u => u.side === 'hero' && u.alive).length;
    G.rating = rating(); G.screen = 'victory';
    NT.audio.win(); log('Victory! ' + G.mission.objective + ' — done.');
  }
  function defeat() {
    if (G.screen !== 'play') return;
    G.stats.heroesLeft = 0; G.rating = '—'; G.screen = 'defeat';
    NT.audio.lose(); log('The reef company has fallen.');
  }
  function checkEnd() {
    if (G.screen !== 'play') return;
    const heroes = G.units.filter(u => u.side === 'hero' && u.alive).length;
    const foes = G.units.filter(u => u.side === 'foe' && u.alive).length;
    const boss = G.units.find(u => u.boss);
    if (heroes === 0) return defeat();
    if (G.mission.kind === 'boss' && boss && !boss.alive) return victory();
    if (G.mission.kind === 'rout' && foes === 0) return victory();
  }

  /* ---------------- input ---------------- */
  function tileFromEvent(e) {
    const r = cv.getBoundingClientRect();
    const mx = (e.clientX - r.left) * (1280 / r.width);
    const my = (e.clientY - r.top) * (720 / r.height);
    return { mx, my, tx: Math.floor((mx - BX) / T), ty: Math.floor((my - BY) / T) };
  }
  function hitBtn(b, mx, my) { return b && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h; }

  function clickTile(tx, ty) {
    if (!inBoard(tx, ty) || G.phase !== 'player' || G.busy) return;
    const u = G.selected, clicked = unitAt(tx, ty);
    if (clicked) G.inspect = clicked;
    if (!u || !u.alive) { if (clicked && clicked.side === 'hero') select(clicked); return; }
    const ab = currentAbility(u);
    if (ab) {
      if (ab.selfShield) { useAbility(u, ab, u.x, u.y); return; }
      if (G.atkTiles.has(key(tx, ty))) { useAbility(u, ab, tx, ty); return; }
      if (ab.dash && G.moveTiles.has(key(tx, ty))) { moveUnit(u, tx, ty, ab.ap); return; }
      if (clicked && clicked.side === 'hero' && clicked !== u) { select(clicked); return; }
      return;
    }
    if (clicked && clicked.side === 'foe' && G.atkTiles.has(key(tx, ty)) && u.ap >= 1) {
      attack(u, clicked); return;
    }
    if (clicked && clicked.side === 'hero' && clicked !== u) { select(clicked); return; }
    if (G.moveTiles.has(key(tx, ty)) && u.ap >= 1) { moveUnit(u, tx, ty, 1); return; }
    if (clicked === u) { G.mode = 'attack'; refreshHighlights(); }
  }

  cv.addEventListener('click', e => {
    NT.audio.unlock();
    const { mx, my, tx, ty } = tileFromEvent(e);
    const B = G.buttons;
    if (G.help) { G.help = false; return; }
    if (hitBtn(B.mute, mx, my)) { NT.audio.toggle(); return; }
    if (hitBtn(B.help, mx, my)) { G.help = true; NT.audio.click(); return; }
    if (G.screen === 'title') {
      for (const b of B.missions || []) if (hitBtn(b, mx, my)) {
        NT.audio.select(); startMission(b.mission); return;
      }
      return;
    }
    if (G.screen === 'victory' || G.screen === 'defeat') {
      if (hitBtn(B.again, mx, my)) {
        const next = G.screen === 'victory' && G.mission.id < 3 ? G.mission.id : G.mission.id - 1;
        NT.audio.select(); startMission(next); return;
      }
      if (hitBtn(B.menu, mx, my)) { G.screen = 'title'; startMission(0, true); G.screen = 'title'; return; }
      return;
    }
    if (hitBtn(B.endTurn, mx, my)) { NT.audio.click(); endRound(); return; }
    if (hitBtn(B.restart, mx, my)) { NT.audio.click(); startMission(G.mission.id - 1); return; }
    for (const b of B.actions || []) if (hitBtn(b, mx, my)) {
      if (!b.enabled) return;
      NT.audio.click();
      if (b.id === 'wait') { if (G.selected) { G.selected.ap = 0; log(G.selected.name + ' waits.'); afterAction(); } return; }
      G.mode = b.id;
      const ab = currentAbility(G.selected);
      if (ab && ab.selfShield) { useAbility(G.selected, ab, G.selected.x, G.selected.y); return; }
      refreshHighlights(); return;
    }
    G.cursor = { x: tx, y: ty };
    clickTile(tx, ty);
  });

  cv.addEventListener('mousemove', e => {
    const { tx, ty } = tileFromEvent(e);
    if (!inBoard(tx, ty)) { G.hover = null; G.forecast = null; G.aoeTiles.clear(); G.path = []; return; }
    G.hover = { x: tx, y: ty };
    const u = G.selected, target = unitAt(tx, ty);
    if (target) G.inspect = target;
    /* path preview */
    G.path = [];
    if (u && G.moveTiles.has(key(tx, ty))) {
      const budget = G.mode === 'dash' ? 3 : u.move;
      G.path = pathTo(reachable(u, budget).prev, tx, ty);
    }
    /* AoE preview */
    G.aoeTiles.clear();
    const ab = u && currentAbility(u);
    if (ab && ab.aoe && G.atkTiles.has(key(tx, ty)))
      for (let y = ty - ab.aoe; y <= ty + ab.aoe; y++)
        for (let x = tx - ab.aoe; x <= tx + ab.aoe; x++)
          if (inBoard(x, y) && Math.abs(x - tx) + Math.abs(y - ty) <= ab.aoe)
            G.aoeTiles.add(key(x, y));
    /* damage forecast */
    G.forecast = null;
    if (u && target && target.side === 'foe' && G.phase === 'player' && G.screen === 'play') {
      const inAtk = G.atkTiles.has(key(tx, ty));
      if (inAtk || (!ab && dist(u, target) <= effRange(u) + u.move)) {
        const f = forecastFor(u, target, ab && ab.dmg ? ab : null);
        const [sx, sy] = fx.tileCenter(tx, ty);
        G.forecast = { sx, sy, title: (ab && ab.dmg ? ab.name : u.name + ' → ' + target.name),
          hit: f.hit, dmg: f.dmg, note: f.note, counter: f.counter };
      }
    }
  });

  document.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (k === 'h') { G.help = !G.help; return; }
    if (k === 'm') { NT.audio.toggle(); return; }
    if (G.help) { if (k === 'escape') G.help = false; return; }
    if (G.screen === 'title') {
      if (k >= '1' && k <= '3') startMission(Number(k) - 1);
      if (k === 'enter') startMission(0);
      return;
    }
    if (G.screen !== 'play') { if (k === 'enter') startMission(G.mission.id - 1); return; }
    const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (dirs[k]) {
      e.preventDefault();
      G.cursor = G.cursor || { x: 0, y: 0 };
      G.cursor.x = Math.max(0, Math.min(NT.W - 1, G.cursor.x + dirs[k][0]));
      G.cursor.y = Math.max(0, Math.min(NT.H - 1, G.cursor.y + dirs[k][1]));
      const t = unitAt(G.cursor.x, G.cursor.y);
      if (t) G.inspect = t;
      NT.audio.click();
    } else if (k === 'enter') { if (G.cursor) clickTile(G.cursor.x, G.cursor.y); }
    else if (k === 'escape') { G.mode = 'attack'; G.forecast = null; refreshHighlights(); }
    else if (k === 'tab') {
      e.preventDefault();
      const heroes = G.units.filter(u => u.side === 'hero' && u.alive && u.ap > 0);
      if (heroes.length) {
        const i = heroes.indexOf(G.selected);
        select(heroes[(i + 1) % heroes.length]);
      }
    } else if (k === ' ') { e.preventDefault(); endRound(); }
    else if (k >= '1' && k <= '4') {
      const acts = NT.actionsFor(G);
      const a = acts[Number(k) - 1];
      if (a && a.enabled) {
        if (a.id === 'wait') { G.selected.ap = 0; afterAction(); }
        else { G.mode = a.id;
          const ab = currentAbility(G.selected);
          if (ab && ab.selfShield) useAbility(G.selected, ab, G.selected.x, G.selected.y);
          else refreshHighlights();
        }
      }
    }
  });

  /* ---------------- render loop + unit slide animation ---------------- */
  function frame(time) {
    for (let i = G.anims.length - 1; i >= 0; i--) {
      const a = G.anims[i]; a.t += 0.09;
      const total = a.path.length - 1;
      if (total <= 0 || a.t >= total) { a.u.rx = a.u.x; a.u.ry = a.u.y; G.anims.splice(i, 1); continue; }
      const seg = Math.floor(a.t), f = a.t - seg;
      const [x1, y1] = a.path[seg], [x2, y2] = a.path[Math.min(seg + 1, total)];
      a.u.rx = x1 + (x2 - x1) * f; a.u.ry = y1 + (y2 - y1) * f;
    }
    for (const u of G.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.06);
    NT.render.draw(G, time);
    requestAnimationFrame(frame);
  }

  /* ---------------- screenshot staging (?shot=start|play|boss|end&seed=1) ---------------- */
  function place(u, x, y, hp) { u.x = x; u.y = y; u.rx = x; u.ry = y; if (hp) u.hp = hp; }
  function stageShot(mode) {
    G.fast = true;
    if (mode === 'start') {
      startMission(0, true);
      G.screen = 'title'; G.round = 1;
      /* heroes already deployed behind the title cards */
      return;
    }
    if (mode === 'play') {
      startMission(0);
      G.round = 3; G.stats.rounds = 3; G.tide = 2; G.tideActive = false;
      const [sef, mar, bou, ily, noo] = G.units.filter(u => u.side === 'hero');
      const foes = G.units.filter(u => u.side === 'foe');
      place(sef, 4, 4, 24); place(mar, 4, 2, 31); place(bou, 5, 4, 44);
      place(ily, 3, 6, 28); place(noo, 3, 4, 30);
      place(foes[0], 7, 3, 11); place(foes[1], 8, 4, 18); place(foes[2], 7, 5, 26);
      place(foes[3], 9, 2, 20); place(foes[4], 8, 7, 18); place(foes[5], 9, 5, 19);
      place(foes[6], 10, 3, 14);
      bou.shield = 8; foes[2].marked = true;
      G.stats.kills = 1; G.stats.dealt = 47; G.stats.taken = 23;
      log('Sefin hits Skitter Crab for 9.');
      log('Marra marks the Brine Lancer — it takes +4 damage.');
      log('Warning: the tide rises next round. Leave the low ground!');
      select(mar); /* harpooner: move tiles + attack tiles both visible */
      G.hover = { x: foes[3].x, y: foes[3].y };
      const f = forecastFor(mar, foes[3], null);
      const [sx, sy] = fx.tileCenter(foes[3].x, foes[3].y);
      G.forecast = { sx, sy, title: 'Marra → ' + foes[3].name, hit: f.hit, dmg: f.dmg,
        note: f.note, counter: '6 dmg if it survives' };
      G.inspect = mar;
      fx.floater(...fx.tileCenter(7, 3), '-9', '#ffe066', false);
      return;
    }
    if (mode === 'boss') {
      startMission(2);
      G.round = 6; G.stats.rounds = 6; G.tide = 0; G.tideActive = true; G.stats.tides = 2;
      const [sef, mar, bou, ily, noo] = G.units.filter(u => u.side === 'hero');
      const foes = G.units.filter(u => u.side === 'foe');
      const boss = foes[0];
      place(sef, 5, 4, 22); place(mar, 4, 2, 29); place(bou, 6, 4, 38);
      place(ily, 4, 6, 25); place(noo, 4, 4, 27);
      place(boss, 8, 4, 84);
      place(foes[1], 7, 2, 26); place(foes[2], 10, 1, 20); place(foes[3], 7, 6, 12);
      place(foes[4], 9, 7, 40); place(foes[5], 10, 6, 18);
      place(foes[6], 8, 5, 17); place(foes[7], 10, 7, 20);
      bou.shield = 12;
      G.stats.kills = 2; G.stats.dealt = 96; G.stats.taken = 58;
      log('HIGH TIDE! Low basins and shallows are under water.');
      log('Vesskar uses Tide Maw — the reef shakes!');
      log('Bould holds the spire line with Shell Guard up.');
      banner('≈ HIGH TIDE ≈', '#7df0e2', 60000);
      select(sef);
      G.mode = 'surge'; refreshHighlights();
      /* force an AoE preview on the boss cluster */
      G.atkTiles.add(key(8, 4));
      for (let y = 3; y <= 5; y++) for (let x = 7; x <= 9; x++)
        if (Math.abs(x - 8) + Math.abs(y - 4) <= 1) G.aoeTiles.add(key(x, y));
      G.inspect = boss;
      G.hover = { x: 8, y: 4 };
      return;
    }
    if (mode === 'end') {
      startMission(2);
      G.round = 8; G.tide = 1;
      const heroes = G.units.filter(u => u.side === 'hero');
      const foes = G.units.filter(u => u.side === 'foe');
      place(heroes[0], 6, 4, 18); place(heroes[1], 5, 2, 24); place(heroes[2], 7, 4, 31);
      place(heroes[3], 5, 6, 21); place(heroes[4], 5, 4, 26);
      foes.forEach((f, i) => { if (i < 6) { f.alive = false; f.hp = 0; } });
      place(foes[6], 10, 5, 9); place(foes[7], 10, 7, 12);
      G.stats = { rounds: 8, kills: 6, foesTotal: 8, dealt: 214, taken: 87,
        heroesLeft: 5, tides: 2 };
      G.rating = rating();
      log('Vesskar, the Ninth Mouth is defeated!');
      log('Victory! Slay Vesskar, the Ninth Mouth — done.');
      G.screen = 'victory';
      return;
    }
    startMission(0, true); G.screen = 'title';
  }

  const params = new URLSearchParams(location.search);
  seed = parseInt(params.get('seed') || '7', 10) || 7;
  const shot = params.get('shot');
  if (shot) stageShot(shot);
  else { startMission(0, true); G.screen = 'title'; }
  NT.render.draw(G, performance.now());
  requestAnimationFrame(frame);
})();
