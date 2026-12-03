/*
 * FROG ALCHEMIST — number-sequence match-3.
 * Same engine as a classic match-3, but a "match" is a SEQUENCE, not a colour:
 * line up 1-2-3 (or 1-2-3-4, or 1-2-3-4-5) in a row or column, in either direction.
 * Every rune you clear drops into the frog's cauldron as gold.
 * 4-long sequences make a rocket (clears a line), 5-long make a bomb (5x5).
 */
(function () {
  'use strict';
  var PK = window.PK, W = PK.W;

  var COLS = 7, ROWS = 7, CELL = 66;
  var BX = (W - COLS * CELL) / 2, BY = 470;
  var GOAL = 40, MOVES = 15;
  var WEIGHTS = [0, 0.27, 0.26, 0.23, 0.14, 0.10]; // value 1..5 — low numbers common so sequences are findable
  var POP_TIME = 0.22;
  var COIN_ICON = { x: 70, y: 425 };
  var CAULDRON = { x: 270, y: 330 };
  var RUNE_COL = [null, '#e03131', '#f59f00', '#2f9e44', '#1c7ed6', '#9c36b5'];
  var RUNE_DARK = [null, '#a51d1d', '#b57400', '#1e6b2d', '#0f4f8c', '#6b2380'];

  var grid, state, stateT, moves, collected, shown, selected, press, swapPair, popT, cascade, idleT, flyers, beams, sparks, bloomT, coinPulse, splash;

  function cx(c) { return BX + c * CELL + CELL / 2; }
  function cy(r) { return BY + r * CELL + CELL / 2; }
  function randType() {
    var x = Math.random(), acc = 0;
    for (var v = 1; v <= 5; v++) { acc += WEIGHTS[v]; if (x < acc) return v; }
    return 1;
  }
  function tile(t, r, c) { return { t: t, sp: null, x: cx(c), y: cy(r), vy: 0, pop: 0, bump: 0 }; }
  function typeAt(r, c) {
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return -1;
    var k = grid[r][c]; return k && !k.pop ? k.t : -1;
  }

  // ---------- sequence detection ----------
  function scanLine(cells, dir, runs) {
    var n = cells.length, vals = cells.map(function (rc) { return typeAt(rc[0], rc[1]); });
    for (var pass = 0; pass < 2; pass++) {
      var cl = pass ? cells.slice().reverse() : cells, vl = pass ? vals.slice().reverse() : vals;
      for (var i = 0; i < n; i++) {
        if (vl[i] !== 1) continue;
        var j = i; while (j + 1 < n && vl[j + 1] === vl[j] + 1) j++;
        if (j - i + 1 >= 3) runs.push({ cells: cl.slice(i, j + 1), dir: dir });
      }
    }
  }
  function findRuns() {
    var runs = [], r, c, line;
    for (r = 0; r < ROWS; r++) { line = []; for (c = 0; c < COLS; c++) line.push([r, c]); scanLine(line, 'h', runs); }
    for (c = 0; c < COLS; c++) { line = []; for (r = 0; r < ROWS; r++) line.push([r, c]); scanLine(line, 'v', runs); }
    return runs;
  }
  function swapCells(r1, c1, r2, c2) { var tmp = grid[r1][c1]; grid[r1][c1] = grid[r2][c2]; grid[r2][c2] = tmp; }

  function findMove() {
    var best = null, bestScore = 0;
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      for (var d = 0; d < 2; d++) {
        var r2 = r + (d ? 1 : 0), c2 = c + (d ? 0 : 1);
        if (r2 >= ROWS || c2 >= COLS || !grid[r][c] || !grid[r2][c2]) continue;
        var score = (grid[r][c].sp || grid[r2][c2].sp) ? 2 : 0;
        swapCells(r, c, r2, c2);
        var runs = findRuns();
        swapCells(r, c, r2, c2);
        for (var i = 0; i < runs.length; i++) score = Math.max(score, runs[i].cells.length);
        if (score > bestScore) { bestScore = score; best = { r: r, c: c, r2: r2, c2: c2 }; }
      }
    }
    return best;
  }

  function newBoard() {
    for (var tries = 0; tries < 100; tries++) {
      grid = [];
      for (var r = 0; r < ROWS; r++) { grid.push([]); for (var c = 0; c < COLS; c++) grid[r].push(tile(randType(), r, c)); }
      for (var it = 0; it < 400; it++) {
        var runs = findRuns(); if (!runs.length) break;
        for (var i = 0; i < runs.length; i++) {
          var rc = runs[i].cells[Math.floor(Math.random() * runs[i].cells.length)];
          grid[rc[0]][rc[1]].t = randType();
        }
      }
      if (!findRuns().length && findMove()) break;
    }
    for (var rr = 0; rr < ROWS; rr++) for (var cc = 0; cc < COLS; cc++) grid[rr][cc].y = cy(rr) - 600 - (ROWS - rr) * 30;
  }

  function settled() {
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      var k = grid[r][c]; if (!k) return false;
      if (Math.abs(k.x - cx(c)) > 0.5 || Math.abs(k.y - cy(r)) > 0.5) return false;
    }
    return true;
  }

  function resolveStep() {
    var runs = findRuns();
    var clear = {}, keep = {}, key, i, j;
    var forced = (swapPair && swapPair.forceSpecial) || [];
    if (!runs.length && !forced.length) return false;

    for (i = 0; i < runs.length; i++) {
      var run = runs[i];
      for (j = 0; j < run.cells.length; j++) clear[run.cells[j][0] * COLS + run.cells[j][1]] = true;
      if (run.cells.length >= 4) {
        var pick = run.cells[Math.floor(run.cells.length / 2)];
        if (swapPair) for (j = 0; j < run.cells.length; j++) {
          var rc = run.cells[j];
          if ((rc[0] === swapPair.r && rc[1] === swapPair.c) || (rc[0] === swapPair.r2 && rc[1] === swapPair.c2)) pick = rc;
        }
        var kt = grid[pick[0]][pick[1]];
        if (kt && !kt.sp) keep[pick[0] * COLS + pick[1]] = run.cells.length >= 5 ? 'bomb' : run.dir;
      }
      // light the sequence for a beat
      PK.floatText(run.cells.length === 5 ? '1-2-3-4-5!' : run.cells.length === 4 ? '1-2-3-4!' : '1-2-3!', cx(run.cells[1][1]), cy(run.cells[1][0]) - 20, '#ffe066', 28);
    }
    for (i = 0; i < forced.length; i++) clear[forced[i][0] * COLS + forced[i][1]] = true;
    if (swapPair) swapPair.forceSpecial = null;

    var queue = Object.keys(clear).map(Number), seen = {};
    while (queue.length) {
      key = queue.shift(); if (seen[key]) continue; seen[key] = true;
      var r = Math.floor(key / COLS), c = key % COLS, k = grid[r][c];
      if (!k || !k.sp || keep[key]) continue;
      var add = [];
      if (k.sp === 'h') { for (j = 0; j < COLS; j++) add.push(r * COLS + j); beams.push({ dir: 'h', r: r, c: c, life: 0.4 }); }
      else if (k.sp === 'v') { for (j = 0; j < ROWS; j++) add.push(j * COLS + c); beams.push({ dir: 'v', r: r, c: c, life: 0.4 }); }
      else {
        for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) {
          var nr = r + dr, nc = c + dc;
          if (nr >= 0 && nc >= 0 && nr < ROWS && nc < COLS) add.push(nr * COLS + nc);
        }
        beams.push({ dir: 'bomb', r: r, c: c, life: 0.45 }); PK.shake(8);
      }
      PK.sfx.whoosh();
      for (j = 0; j < add.length; j++) if (!clear[add[j]]) { clear[add[j]] = true; queue.push(add[j]); }
    }

    cascade++;
    var n = 0;
    for (key in clear) {
      key = Number(key);
      var rr = Math.floor(key / COLS), cc = key % COLS, t = grid[rr][cc];
      if (!t || keep[key]) continue;
      t.pop = 0.0001; n++;
      if (n <= 10) flyers.push({ x: t.x, y: t.y, sx: t.x, sy: t.y, t: -n * 0.04 });
      for (var s = 0; s < 4; s++) sparks.push({ x: t.x, y: t.y, vx: PK.rand(-160, 160), vy: PK.rand(-220, 60), life: 0.45, t: t.t });
    }
    for (key in keep) { var kk = grid[Math.floor(key / COLS)][key % COLS]; if (kk) { kk.sp = keep[key]; kk.bump = 1; kk.pop = 0; } }
    PK.sfx.pop(Math.min(cascade, 6));
    if (cascade === 2) PK.floatText('Bubbling!', W / 2, BY + 200, '#b2f2bb', 44);
    if (cascade === 3) PK.floatText('Golden!', W / 2, BY + 200, '#ffd43b', 48);
    if (cascade >= 4) PK.floatText('JACKPOT!', W / 2, BY + 200, '#ffec99', 52);
    popT = POP_TIME;
    return true;
  }

  function collapse() {
    for (var c = 0; c < COLS; c++) {
      var write = ROWS - 1;
      for (var r = ROWS - 1; r >= 0; r--) {
        var k = grid[r][c];
        if (k && !k.pop) { grid[r][c] = null; grid[write][c] = k; write--; }
        else if (k && k.pop) grid[r][c] = null;
      }
      var spawn = 0;
      for (var w = write; w >= 0; w--) { var nt = tile(randType(), w, c); spawn++; nt.y = BY - spawn * CELL; grid[w][c] = nt; }
    }
  }

  function shuffleBoard() {
    var all = [];
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) all.push(grid[r][c]);
    for (var tries = 0; tries < 60; tries++) {
      for (var i = all.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = all[i]; all[i] = all[j]; all[j] = tmp; }
      for (var k = 0; k < all.length; k++) grid[Math.floor(k / COLS)][k % COLS] = all[k];
      if (!findRuns().length && findMove()) break;
    }
    PK.floatText('Shuffle!', W / 2, BY + 230, '#fff', 40);
  }

  // ---------- flow ----------
  function init() {
    state = 'intro'; stateT = 0; moves = MOVES; collected = 0; shown = 0; selected = null; press = null;
    swapPair = null; popT = 0; cascade = 0; idleT = 0; flyers = []; beams = []; sparks = []; bloomT = 0; coinPulse = 0; splash = 0;
    newBoard();
    PK.setHook(PK.cfg.hook);
  }
  function showHint() { var m = findMove(); if (m) PK.showHand(cx(m.c), cy(m.r), 'swipe', cx(m.c2), cy(m.r2)); }

  function attemptSwap(r, c, r2, c2) {
    if (state !== 'idle' || r2 < 0 || c2 < 0 || r2 >= ROWS || c2 >= COLS) return;
    if (!grid[r][c] || !grid[r2][c2]) return;
    PK.hideHand(); idleT = 0; selected = null;
    swapCells(r, c, r2, c2);
    swapPair = { r: r, c: c, r2: r2, c2: c2 };
    state = 'swap'; PK.sfx.click();
  }
  function cellAt(x, y) {
    var c = Math.floor((x - BX) / CELL), r = Math.floor((y - BY) / CELL);
    return (r < 0 || c < 0 || r >= ROWS || c >= COLS) ? null : { r: r, c: c };
  }
  function onDown(x, y) { var cell = cellAt(x, y); if (cell && state === 'idle') press = { r: cell.r, c: cell.c, x: x, y: y, moved: false }; }
  function onMove(x, y) {
    if (!press || press.moved) return;
    var dx = x - press.x, dy = y - press.y;
    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
    press.moved = true;
    if (Math.abs(dx) > Math.abs(dy)) attemptSwap(press.r, press.c, press.r, press.c + (dx > 0 ? 1 : -1));
    else attemptSwap(press.r, press.c, press.r + (dy > 0 ? 1 : -1), press.c);
  }
  function onUp() {
    if (press && !press.moved && state === 'idle') {
      if (selected && Math.abs(selected.r - press.r) + Math.abs(selected.c - press.c) === 1) attemptSwap(selected.r, selected.c, press.r, press.c);
      else if (selected && selected.r === press.r && selected.c === press.c) selected = null;
      else { selected = { r: press.r, c: press.c }; PK.sfx.click(); }
    }
    press = null;
  }

  function moveTiles(dt) {
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      var k = grid[r][c]; if (!k) continue;
      var tx = cx(c), ty = cy(r), sp = 620 * dt, dx = tx - k.x, dy = ty - k.y;
      k.x += Math.abs(dx) <= sp ? dx : (dx > 0 ? sp : -sp);
      if (dy > 0.5 && state !== 'swap' && state !== 'swapback') {
        k.vy += 3200 * dt; k.y += k.vy * dt;
        if (k.y >= ty) { k.y = ty; k.vy = 0; k.bump = Math.max(k.bump, 0.35); }
      } else { k.y += Math.abs(dy) <= sp ? dy : (dy > 0 ? sp : -sp); k.vy = 0; }
      if (k.pop) k.pop += dt;
      if (k.bump > 0) k.bump = Math.max(0, k.bump - dt * 3);
    }
  }

  function countCollected() {
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) { var k = grid[r][c]; if (k && k.pop) collected++; }
  }

  function update(dt) {
    stateT += dt; idleT += dt;
    moveTiles(dt);
    for (var i = flyers.length - 1; i >= 0; i--) {
      var f = flyers[i]; f.t += dt * 1.7;
      if (f.t >= 1) { flyers.splice(i, 1); splash = 1; PK.sfx.coin(); continue; }
      if (f.t > 0) {
        var e = PK.ease.inOut(f.t);
        f.x = PK.lerp(f.sx, CAULDRON.x, e); f.y = PK.lerp(f.sy, CAULDRON.y - 40, e) - Math.sin(e * Math.PI) * 140;
      }
    }
    if (shown < collected) { shown = Math.min(collected, shown + dt * 30); coinPulse = 1; }
    for (i = beams.length - 1; i >= 0; i--) { beams[i].life -= dt; if (beams[i].life <= 0) beams.splice(i, 1); }
    for (i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i]; s.life -= dt; s.vy += 900 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    coinPulse = Math.max(0, coinPulse - dt * 3); splash = Math.max(0, splash - dt * 2.5);

    if (state === 'intro') { if (settled()) { state = 'idle'; showHint(); } return; }
    if (state === 'swap' && settled()) {
      var sp = swapPair, a = grid[sp.r][sp.c], b = grid[sp.r2][sp.c2], forced = [];
      if (a && a.sp) forced.push([sp.r, sp.c]);
      if (b && b.sp) forced.push([sp.r2, sp.c2]);
      if (findRuns().length || forced.length) {
        sp.forceSpecial = forced; moves--; cascade = 0;
        PK.track('interaction', { move: MOVES - moves });
        resolveStep(); state = 'resolve';
      } else { swapCells(sp.r, sp.c, sp.r2, sp.c2); state = 'swapback'; PK.floatText('No sequence', W / 2, BY - 18, '#ffc9c9', 26); }
    } else if (state === 'swapback' && settled()) {
      state = 'idle'; swapPair = null;
    } else if (state === 'resolve') {
      if (popT > 0) { popT -= dt; if (popT <= 0) { countCollected(); collapse(); } }
      else if (settled()) {
        if (!resolveStep()) {
          swapPair = null;
          if (collected >= GOAL) { state = 'win'; stateT = 0; }
          else if (moves <= 0) { state = 'lose'; stateT = 0; PK.setHook('Out of moves!'); PK.sfx.fail(); PK.track('fail', { gold: collected }); }
          else { state = 'idle'; idleT = 0; if (!findMove()) shuffleBoard(); }
        }
      }
    } else if (state === 'idle') {
      if (idleT > 5) { showHint(); idleT = -100; }
    } else if (state === 'win') {
      if (flyers.length === 0 && bloomT === 0) {
        bloomT = 0.001; shown = collected;
        PK.sfx.win(); PK.confetti(CAULDRON.x, CAULDRON.y - 40, 150); PK.setHook('PURE GOLD!');
        PK.track('win', { movesLeft: moves, gold: collected });
      }
      if (bloomT > 0) {
        bloomT += dt;
        if (Math.random() < dt * 6) sparks.push({ x: PK.rand(60, 480), y: 120, vx: PK.rand(-40, 40), vy: PK.rand(0, 120), life: 1.2, t: 0 });
        if (bloomT > 2.3 && bloomT - dt <= 2.3) PK.endCard({ win: true });
      }
    } else if (state === 'lose') {
      if (stateT > 1.3 && stateT - dt <= 1.3) PK.endCard({ win: false, sub: 'So close to riches! Finish the brew in the full game.' });
    }
  }

  // ---------- art ----------
  function drawRune(c, v, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(0, 25, 22, 6, 0, 0, 6.3); c.fill();
    // potion-flask silhouette
    c.fillStyle = RUNE_DARK[v];
    c.beginPath(); c.arc(0, 6, 25, 0, 6.3); c.fill(); PK.rrect(c, -10, -27, 20, 20, 5); c.fill();
    c.fillStyle = RUNE_COL[v];
    c.beginPath(); c.arc(0, 6, 22, 0, 6.3); c.fill(); PK.rrect(c, -7, -24, 14, 18, 4); c.fill();
    c.fillStyle = '#c9a26b'; PK.rrect(c, -9, -30, 18, 8, 3); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-9, -2, 5, 9, 0.4, 0, 6.3); c.fill();
    c.font = '900 30px ' + PK.FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = RUNE_DARK[v]; c.strokeText(String(v), 1, 9);
    c.fillStyle = '#fff'; c.fillText(String(v), 1, 9);
    c.restore();
  }

  function drawCoin(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#b37400'; c.beginPath(); c.arc(0, 0, 14, 0, 6.3); c.fill();
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(0, 0, 11, 0, 6.3); c.fill();
    c.fillStyle = '#ffec99'; c.beginPath(); c.arc(-3, -3, 4, 0, 6.3); c.fill();
    c.restore();
  }

  function drawFrog(c, x, y, t, happy) {
    c.save(); c.translate(x, y);
    var bob = happy ? -Math.abs(Math.sin(t * 9)) * 14 : Math.sin(t * 2) * 2;
    c.translate(0, bob);
    // robe
    c.fillStyle = '#5f3dc4'; c.beginPath(); c.moveTo(-40, 0); c.lineTo(-30, -70); c.lineTo(30, -70); c.lineTo(40, 0); c.closePath(); c.fill();
    c.fillStyle = '#ffd43b'; c.beginPath(); c.arc(-14, -40, 3, 0, 6.3); c.arc(12, -24, 3, 0, 6.3); c.arc(4, -54, 2.5, 0, 6.3); c.fill();
    // stirring arm + spoon
    var st = happy ? -1.2 : Math.sin(t * 4) * 0.4;
    c.save(); c.translate(26, -56); c.rotate(0.9 + st);
    c.strokeStyle = '#69db7c'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(34, 0); c.stroke();
    c.strokeStyle = '#8d6e63'; c.lineWidth = 6; c.beginPath(); c.moveTo(30, -10); c.lineTo(80, 14); c.stroke();
    c.restore();
    // head
    c.fillStyle = '#51cf66'; c.beginPath(); c.ellipse(0, -96, 40, 30, 0, 0, 6.3); c.fill();
    c.beginPath(); c.arc(-20, -122, 15, 0, 6.3); c.arc(20, -122, 15, 0, 6.3); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-20, -122, 10, 0, 6.3); c.arc(20, -122, 10, 0, 6.3); c.fill();
    c.fillStyle = '#212529';
    if (happy) {
      c.strokeStyle = '#212529'; c.lineWidth = 3;
      c.beginPath(); c.arc(-20, -120, 5, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); c.beginPath(); c.arc(20, -120, 5, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    } else { c.beginPath(); c.arc(-17, -121, 4.5, 0, 6.3); c.arc(23, -121, 4.5, 0, 6.3); c.fill(); }
    c.strokeStyle = '#2b8a3e'; c.lineWidth = 3.5; c.beginPath(); c.arc(0, -96, happy ? 18 : 14, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.fillStyle = 'rgba(255,120,140,0.5)'; c.beginPath(); c.arc(-28, -92, 5, 0, 6.3); c.arc(28, -92, 5, 0, 6.3); c.fill();
    // wizard hat (crown when rich)
    if (happy && bloomT > 0) {
      c.fillStyle = '#ffd43b'; c.beginPath(); c.moveTo(-26, -134); c.lineTo(-26, -160); c.lineTo(-13, -146); c.lineTo(0, -166); c.lineTo(13, -146); c.lineTo(26, -160); c.lineTo(26, -134); c.fill();
      c.fillStyle = '#e03131'; c.beginPath(); c.arc(0, -150, 4, 0, 6.3); c.fill();
    } else {
      c.fillStyle = '#5f3dc4'; c.beginPath(); c.moveTo(-34, -134); c.lineTo(8, -200); c.lineTo(30, -134); c.closePath(); c.fill();
      c.fillStyle = '#7048e8'; c.beginPath(); c.ellipse(-2, -134, 40, 8, 0, 0, 6.3); c.fill();
      c.fillStyle = '#ffd43b'; PK.text('★', 2, -158, { size: 18, color: '#ffd43b' });
    }
    c.restore();
  }

  function drawLab(c) {
    var v = PK.view, t = PK.time(), p = Math.min(1, shown / GOAL);
    var g = c.createLinearGradient(0, v.top, 0, 400);
    g.addColorStop(0, '#2b1d45'); g.addColorStop(1, '#4a2f63');
    c.fillStyle = g; c.fillRect(v.left, v.top, v.right - v.left, 400 - v.top);
    // stone wall blocks
    c.fillStyle = 'rgba(255,255,255,0.04)';
    for (var row = 0; row < 12; row++) for (var col = -2; col < 11; col++) { PK.rrect(c, col * 60 + (row % 2) * 30, v.top + row * 36, 56, 32, 5); c.fill(); }
    // round window with moon
    c.fillStyle = '#1b2a4a'; c.beginPath(); c.arc(450, 175, 46, 0, 6.3); c.fill();
    c.fillStyle = '#ffe8a3'; c.beginPath(); c.arc(462, 165, 16, 0, 6.3); c.fill();
    c.strokeStyle = '#6b4f3a'; c.lineWidth = 7; c.beginPath(); c.arc(450, 175, 46, 0, 6.3); c.stroke();
    c.beginPath(); c.moveTo(404, 175); c.lineTo(496, 175); c.moveTo(450, 129); c.lineTo(450, 221); c.stroke();
    // shelf with bottles
    c.fillStyle = '#6b4f3a'; c.fillRect(20, 190, 150, 9);
    [[40, '#e8590c'], [70, '#2f9e44'], [100, '#1c7ed6'], [130, '#9c36b5'], [155, '#f59f00']].forEach(function (b, i) {
      c.fillStyle = b[1]; c.beginPath(); c.arc(b[0], 176, 10, 0, 6.3); c.fill(); c.fillRect(b[0] - 3, 156, 6, 12);
      c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.arc(b[0] - 3, 173, 3, 0, 6.3); c.fill();
    });
    // floor
    c.fillStyle = '#3a2a2a'; c.fillRect(v.left, 360, v.right - v.left, 40);
    // lead -> gold pile
    for (var i = 0; i < 14; i++) {
      var bx = 360 + (i % 5) * 26 - Math.floor(i / 5) * -13, by = 352 - Math.floor(i / 5) * 14;
      var isGold = i < p * 14;
      c.fillStyle = isGold ? '#b37400' : '#495057'; PK.rrect(c, bx - 12, by - 8, 26, 14, 3); c.fill();
      c.fillStyle = isGold ? '#ffd43b' : '#868e96'; PK.rrect(c, bx - 10, by - 7, 22, 9, 2); c.fill();
    }
    // cauldron
    var cx0 = CAULDRON.x, cy0 = CAULDRON.y;
    c.fillStyle = '#ff922b'; for (var f = 0; f < 5; f++) { var fh = 18 + Math.sin(t * 12 + f) * 6; c.beginPath(); c.moveTo(cx0 - 40 + f * 20, cy0 + 50); c.lineTo(cx0 - 30 + f * 20, cy0 + 50 - fh); c.lineTo(cx0 - 20 + f * 20, cy0 + 50); c.fill(); }
    c.fillStyle = '#212529'; c.beginPath(); c.ellipse(cx0, cy0 + 4, 70, 50, 0, 0, Math.PI); c.fill();
    c.fillRect(cx0 - 70, cy0 - 20, 140, 24);
    var brew = p >= 1 ? '#ffd43b' : 'rgb(' + Math.round(PK.lerp(81, 255, p)) + ',' + Math.round(PK.lerp(207, 212, p)) + ',' + Math.round(PK.lerp(102, 59, p)) + ')';
    c.fillStyle = brew; c.beginPath(); c.ellipse(cx0, cy0 - 20, 66, 13 + splash * 4, 0, 0, 6.3); c.fill();
    c.fillStyle = '#343a40'; c.beginPath(); c.ellipse(cx0, cy0 - 20, 72, 14, 0, 0, Math.PI * 2); c.lineWidth = 8; c.strokeStyle = '#343a40'; c.stroke();
    for (var bb = 0; bb < 4; bb++) {
      var ph = (t * 0.9 + bb * 0.27) % 1;
      c.fillStyle = 'rgba(255,255,255,' + (0.5 - ph * 0.5) + ')';
      c.beginPath(); c.arc(cx0 - 36 + bb * 24, cy0 - 26 - ph * 50, 5 + ph * 6, 0, 6.3); c.fill();
    }
    drawFrog(c, 150, 362, t, state === 'win');
    // progress bar on cauldron
    c.fillStyle = 'rgba(0,0,0,0.4)'; PK.rrect(c, cx0 - 54, cy0 + 8, 108, 14, 7); c.fill();
    c.fillStyle = '#ffd43b'; PK.rrect(c, cx0 - 54, cy0 + 8, Math.max(10, 108 * p), 14, 7); c.fill();
  }

  function drawHud(c) {
    var v = PK.view;
    c.fillStyle = '#2a1d3a'; c.fillRect(v.left, 400, v.right - v.left, v.bottom - 400);
    c.fillStyle = 'rgba(0,0,0,0.25)'; PK.rrect(c, 24, 403, 228, 52, 20); c.fill();
    c.fillStyle = '#fff8e6'; PK.rrect(c, 24, 400, 228, 50, 20); c.fill();
    drawCoin(c, COIN_ICON.x, COIN_ICON.y, 1.3 + coinPulse * 0.3);
    var left = Math.max(0, GOAL - Math.floor(shown));
    if (left === 0) PK.text('✓ Rich!', 160, 425, { size: 28, color: '#2f9e44' });
    else PK.text(left + ' gold left', 160, 425, { size: 26, color: '#b35c00' });
    c.fillStyle = 'rgba(0,0,0,0.25)'; PK.rrect(c, 300, 403, 216, 52, 20); c.fill();
    c.fillStyle = '#fff8e6'; PK.rrect(c, 300, 400, 216, 50, 20); c.fill();
    PK.text('Moves', 360, 425, { size: 24, color: '#5c3d1e' });
    PK.text(String(moves), 464, 425, { size: 34, color: moves <= 3 ? '#e03131' : '#5f3dc4' });
  }

  function drawBoard(c) {
    c.fillStyle = 'rgba(0,0,0,0.35)'; PK.rrect(c, BX - 10, BY - 6, COLS * CELL + 20, ROWS * CELL + 20, 22); c.fill();
    c.fillStyle = '#4a3560'; PK.rrect(c, BX - 10, BY - 10, COLS * CELL + 20, ROWS * CELL + 20, 22); c.fill();
    for (var r = 0; r < ROWS; r++) for (var col = 0; col < COLS; col++) {
      c.fillStyle = (r + col) % 2 ? '#3b2a4f' : '#43305a'; c.fillRect(BX + col * CELL, BY + r * CELL, CELL, CELL);
    }
    c.save(); c.beginPath(); c.rect(BX - 10, BY - 10, COLS * CELL + 20, ROWS * CELL + 20); c.clip();
    var t = PK.time();
    for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
      var k = grid[r][col]; if (!k) continue;
      var s = 1;
      if (k.pop) { s = Math.max(0, 1 - k.pop / POP_TIME) * (1 + k.pop * 2); }
      if (k.bump) s *= 1 + Math.sin(k.bump * Math.PI) * 0.15;
      if (selected && selected.r === r && selected.c === col) {
        s *= 1.08 + Math.sin(t * 10) * 0.05;
        c.fillStyle = 'rgba(255,230,120,0.5)'; PK.rrect(c, cx(col) - 30, cy(r) - 30, 60, 60, 14); c.fill();
      }
      if (s <= 0.01) continue;
      if (k.pop) { drawCoin(c, k.x, k.y, 1.6 * s); continue; } // runes flash to gold as they pop
      if (k.sp) {
        var gl = c.createRadialGradient(k.x, k.y, 4, k.x, k.y, 34);
        gl.addColorStop(0, 'rgba(255,236,153,0.95)'); gl.addColorStop(1, 'rgba(255,236,153,0)');
        c.fillStyle = gl; c.beginPath(); c.arc(k.x, k.y, 34, 0, 6.3); c.fill();
      }
      drawRune(c, k.t, k.x, k.y, s);
      if (k.sp) drawSpecialMark(c, k, t);
    }
    for (var i = 0; i < beams.length; i++) {
      var bm = beams[i], a = bm.life / 0.4;
      c.fillStyle = 'rgba(255,236,153,' + Math.min(1, a) + ')';
      if (bm.dir === 'h') c.fillRect(BX, cy(bm.r) - 10 * a, COLS * CELL, 20 * a);
      else if (bm.dir === 'v') c.fillRect(cx(bm.c) - 10 * a, BY, 20 * a, ROWS * CELL);
      else { c.beginPath(); c.arc(cx(bm.c), cy(bm.r), (1 - a) * 170, 0, 6.3); c.fill(); }
    }
    c.restore();
    for (i = 0; i < sparks.length; i++) {
      var sp = sparks[i];
      c.fillStyle = sp.t ? RUNE_COL[sp.t] : '#ffd43b';
      c.globalAlpha = Math.min(1, sp.life / 0.45); c.beginPath(); c.arc(sp.x, sp.y, 5, 0, 6.3); c.fill(); c.globalAlpha = 1;
    }
    for (i = 0; i < flyers.length; i++) { var f = flyers[i]; if (f.t > 0) drawCoin(c, f.x, f.y, 1.2 - f.t * 0.4); }
  }

  function drawSpecialMark(c, k, t) {
    c.save(); c.translate(k.x, k.y);
    c.fillStyle = '#fff'; c.strokeStyle = '#5c3d1e'; c.lineWidth = 3;
    var o = 22 + Math.sin(t * 8) * 3;
    function arrow(rot) { c.save(); c.rotate(rot); c.beginPath(); c.moveTo(o + 10, 0); c.lineTo(o, -8); c.lineTo(o, 8); c.closePath(); c.stroke(); c.fill(); c.restore(); }
    if (k.sp === 'h') { arrow(0); arrow(Math.PI); }
    else if (k.sp === 'v') { arrow(Math.PI / 2); arrow(-Math.PI / 2); }
    else { c.lineWidth = 4; c.strokeStyle = 'hsl(' + ((t * 300) % 360) + ',90%,60%)'; c.beginPath(); c.arc(0, 0, 28, 0, 6.3); c.stroke(); }
    c.restore();
  }

  function draw(c) { drawLab(c); drawHud(c); drawBoard(c); }

  function drawIcon(c, s) {
    var g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#5f3dc4'); g.addColorStop(1, '#2b1d45');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    var k = s / 240; c.save(); c.scale(k, k);
    drawRune(c, 1, 60, 200, 0.9); drawRune(c, 2, 120, 200, 0.9); drawRune(c, 3, 180, 200, 0.9);
    drawCoin(c, 196, 70, 2.2); drawCoin(c, 170, 110, 1.5);
    var savedBloom = bloomT; bloomT = 1; drawFrog(c, 80, 168, 0.1, true); bloomT = savedBloom;
    c.restore();
  }

  window.__alchemy = { findMove: findMove, state: function () { return state; }, collected: function () { return collected; }, moves: function () { return moves; }, cell: function (r, c) { return { x: cx(c), y: cy(r) }; } };
  PK.run({ init: init, update: update, draw: draw, onDown: onDown, onMove: onMove, onUp: onUp, drawIcon: drawIcon });
})();
