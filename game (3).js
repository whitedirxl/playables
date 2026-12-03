/*
 * BLOOM VALLEY — match-3 + garden makeover playable.
 * Inspired by the Gardenscapes / Homescapes loop: every flower you match
 * clears weeds and brings the garden back to life. All-original art.
 *
 * Rules: swipe (or tap two tiles) to swap. 3 in a row clears, 4 makes a
 * rocket (clears a line), 5 makes a bomb (clears a 5x5 area). Swapping a
 * rocket/bomb fires it. Goal: collect GOAL flowers within MOVES moves.
 */
(function () {
  'use strict';
  var PK = window.PK, W = PK.W;

  var COLS = 7, ROWS = 7, CELL = 66;
  var BX = (W - COLS * CELL) / 2, BY = 470;
  var GOAL = 15, MOVES = 14, TYPES = 5, FLOWER = 0;
  var POP_TIME = 0.2;
  var GOAL_ICON = { x: 104, y: 428 };

  var grid, state, stateT, moves, collected, shown, selected, press, swapPair, popT, cascade, idleT, flyers, beams, sparks, weedsGone, bloomT, goalPulse;

  // ---------- helpers ----------
  function cx(c) { return BX + c * CELL + CELL / 2; }
  function cy(r) { return BY + r * CELL + CELL / 2; }
  function randType() { return Math.random() < 0.27 ? FLOWER : 1 + Math.floor(Math.random() * (TYPES - 1)); }
  function tile(t, r, c) { return { t: t, sp: null, x: cx(c), y: cy(r), vy: 0, pop: 0, bump: 0 }; }
  function typeAt(r, c) {
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return -1;
    var k = grid[r][c]; return k && !k.pop ? k.t : -1;
  }
  function hexMix(a, b, t) {
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    var r = Math.round(PK.lerp(pa >> 16, pb >> 16, t)), g = Math.round(PK.lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(PK.lerp(pa & 255, pb & 255, t));
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  // ---------- board logic ----------
  function findRuns() {
    var runs = [], r, c, e, t, k;
    for (r = 0; r < ROWS; r++) {
      c = 0;
      while (c < COLS) {
        t = typeAt(r, c); if (t < 0) { c++; continue; }
        e = c + 1; while (e < COLS && typeAt(r, e) === t) e++;
        if (e - c >= 3) { var cells = []; for (k = c; k < e; k++) cells.push([r, k]); runs.push({ cells: cells, dir: 'h' }); }
        c = e;
      }
    }
    for (c = 0; c < COLS; c++) {
      r = 0;
      while (r < ROWS) {
        t = typeAt(r, c); if (t < 0) { r++; continue; }
        e = r + 1; while (e < ROWS && typeAt(e, c) === t) e++;
        if (e - r >= 3) { var cells2 = []; for (k = r; k < e; k++) cells2.push([k, c]); runs.push({ cells: cells2, dir: 'v' }); }
        r = e;
      }
    }
    return runs;
  }

  function wouldMatch(r, c) {
    var t = typeAt(r, c); if (t < 0) return false;
    var h = 1, i;
    for (i = c - 1; typeAt(r, i) === t; i--) h++;
    for (i = c + 1; typeAt(r, i) === t; i++) h++;
    if (h >= 3) return true;
    var v = 1;
    for (i = r - 1; typeAt(i, c) === t; i--) v++;
    for (i = r + 1; typeAt(i, c) === t; i++) v++;
    return v >= 3;
  }
  function swapCells(r1, c1, r2, c2) { var tmp = grid[r1][c1]; grid[r1][c1] = grid[r2][c2]; grid[r2][c2] = tmp; }

  function findMove() {
    var best = null, bestScore = -1;
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      var dirs = [[0, 1], [1, 0]];
      for (var d = 0; d < 2; d++) {
        var r2 = r + dirs[d][0], c2 = c + dirs[d][1];
        if (r2 >= ROWS || c2 >= COLS) continue;
        var a = grid[r][c], b = grid[r2][c2];
        if (!a || !b) continue;
        var score = -1;
        if (a.sp || b.sp) score = 2;
        swapCells(r, c, r2, c2);
        if (wouldMatch(r, c) || wouldMatch(r2, c2)) score = Math.max(score, (a.t === FLOWER || b.t === FLOWER) ? 3 : 1);
        swapCells(r, c, r2, c2);
        if (score > bestScore) { bestScore = score; best = { r: r, c: c, r2: r2, c2: c2 }; }
      }
    }
    return bestScore > 0 ? best : null;
  }

  function newBoard() {
    for (var tries = 0; tries < 200; tries++) {
      grid = [];
      for (var r = 0; r < ROWS; r++) {
        grid.push([]);
        for (var c = 0; c < COLS; c++) {
          var t, guard = 0;
          do {
            t = randType(); guard++;
          } while (guard < 20 && ((c >= 2 && grid[r][c - 1].t === t && grid[r][c - 2].t === t) || (r >= 2 && grid[r - 1][c].t === t && grid[r - 2][c].t === t)));
          grid[r].push(tile(t, r, c));
        }
      }
      if (!findRuns().length && findMove()) break;
    }
    // drop-in intro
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
    var forced = [];
    if (swapPair && swapPair.forceSpecial) forced = swapPair.forceSpecial;
    if (!runs.length && !forced.length) return false;

    for (i = 0; i < runs.length; i++) {
      var run = runs[i];
      for (j = 0; j < run.cells.length; j++) clear[run.cells[j][0] * COLS + run.cells[j][1]] = true;
      if (run.cells.length >= 4) {
        var pick = run.cells[Math.floor(run.cells.length / 2)];
        if (swapPair) {
          for (j = 0; j < run.cells.length; j++) {
            var rc = run.cells[j];
            if ((rc[0] === swapPair.r && rc[1] === swapPair.c) || (rc[0] === swapPair.r2 && rc[1] === swapPair.c2)) pick = rc;
          }
        }
        var kt = grid[pick[0]][pick[1]];
        if (kt && !kt.sp) keep[pick[0] * COLS + pick[1]] = run.cells.length >= 5 ? 'bomb' : run.dir;
      }
    }
    for (i = 0; i < forced.length; i++) clear[forced[i][0] * COLS + forced[i][1]] = true;
    if (swapPair) swapPair.forceSpecial = null;

    // expand specials
    var queue = Object.keys(clear).map(Number), seen = {};
    while (queue.length) {
      key = queue.shift(); if (seen[key]) continue; seen[key] = true;
      var r = Math.floor(key / COLS), c = key % COLS, k = grid[r][c];
      if (!k || !k.sp || keep[key]) continue;
      var add = [];
      if (k.sp === 'h') { for (j = 0; j < COLS; j++) add.push(r * COLS + j); beams.push({ dir: 'h', r: r, c: c, life: 0.4 }); }
      else if (k.sp === 'v') { for (j = 0; j < ROWS; j++) add.push(j * COLS + c); beams.push({ dir: 'v', r: r, c: c, life: 0.4 }); }
      else if (k.sp === 'bomb') {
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
      if (!t) continue;
      if (keep[key]) { t.sp = keep[key]; t.bump = 1; continue; }
      t.pop = 0.0001; n++;
      if (t.t === FLOWER) flyers.push({ x: t.x, y: t.y, sx: t.x, sy: t.y, t: -n * 0.03 });
      for (var s = 0; s < 4; s++) sparks.push({ x: t.x, y: t.y, vx: PK.rand(-160, 160), vy: PK.rand(-220, 60), life: 0.45, t: t.t });
    }
    for (key in keep) { var kk = grid[Math.floor(key / COLS)][key % COLS]; if (kk) { kk.sp = keep[key]; kk.bump = 1; kk.pop = 0; } }
    PK.sfx.pop(Math.min(cascade, 6));
    if (cascade === 2) PK.floatText('Sweet!', W / 2, BY + 200, '#ffe066', 44);
    if (cascade === 3) PK.floatText('Amazing!', W / 2, BY + 200, '#ff8fd1', 48);
    if (cascade >= 4) PK.floatText('Spectacular!', W / 2, BY + 200, '#7cf5ff', 50);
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
      for (var w = write; w >= 0; w--) {
        var nt = tile(randType(), w, c);
        spawn++;
        nt.y = BY - spawn * CELL;
        grid[w][c] = nt;
      }
    }
  }

  function shuffleBoard() {
    var all = [];
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) all.push(grid[r][c]);
    for (var tries = 0; tries < 50; tries++) {
      for (var i = all.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = all[i]; all[i] = all[j]; all[j] = tmp; }
      for (var k = 0; k < all.length; k++) grid[Math.floor(k / COLS)][k % COLS] = all[k];
      if (!findRuns().length && findMove()) break;
    }
    PK.floatText('Shuffle!', W / 2, BY + 230, '#fff', 40);
  }

  // ---------- flow ----------
  function init() {
    state = 'intro'; stateT = 0; moves = MOVES; collected = 0; shown = 0; selected = null; press = null;
    swapPair = null; popT = 0; cascade = 0; idleT = 0; flyers = []; beams = []; sparks = []; weedsGone = 0; bloomT = 0; goalPulse = 0;
    newBoard();
    PK.setHook(PK.cfg.hook);
  }

  function showHint() {
    var m = findMove(); if (!m) return;
    PK.showHand(cx(m.c), cy(m.r), 'swipe', cx(m.c2), cy(m.r2));
  }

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
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return null;
    return { r: r, c: c };
  }

  function onDown(x, y) {
    var cell = cellAt(x, y); if (!cell || state !== 'idle') return;
    press = { r: cell.r, c: cell.c, x: x, y: y, moved: false };
  }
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
      var tx = cx(c), ty = cy(r), sp = 620 * dt;
      var dx = tx - k.x;
      k.x += Math.abs(dx) <= sp ? dx : (dx > 0 ? sp : -sp);
      var dy = ty - k.y;
      if (dy > 0.5 && state !== 'swap' && state !== 'swapback') {
        k.vy += 3200 * dt; k.y += k.vy * dt;
        if (k.y >= ty) { k.y = ty; k.vy = 0; k.bump = Math.max(k.bump, 0.35); }
      } else {
        k.y += Math.abs(dy) <= sp ? dy : (dy > 0 ? sp : -sp); k.vy = 0;
      }
      if (k.pop) k.pop += dt;
      if (k.bump > 0) k.bump = Math.max(0, k.bump - dt * 3);
    }
  }

  function update(dt) {
    stateT += dt; idleT += dt;
    moveTiles(dt);

    // fx
    for (var i = flyers.length - 1; i >= 0; i--) {
      var f = flyers[i]; f.t += dt * 1.6;
      if (f.t >= 1) { flyers.splice(i, 1); shown = Math.min(GOAL, shown + 1); goalPulse = 1; PK.sfx.coin(); continue; }
      if (f.t > 0) {
        var e = PK.ease.inOut(f.t);
        f.x = PK.lerp(f.sx, GOAL_ICON.x, e); f.y = PK.lerp(f.sy, GOAL_ICON.y, e) - Math.sin(e * Math.PI) * 120;
      }
    }
    for (i = beams.length - 1; i >= 0; i--) { beams[i].life -= dt; if (beams[i].life <= 0) beams.splice(i, 1); }
    for (i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i]; s.life -= dt; s.vy += 900 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    goalPulse = Math.max(0, goalPulse - dt * 3);

    // garden reacts to collected flowers
    var target = Math.floor(shown / GOAL * 8);
    if (target > weedsGone) {
      var wp = WEEDS[weedsGone];
      if (wp) { PK.confetti(wp[0], wp[1], 10, 0.3); PK.sfx.pop(8); }
      weedsGone++;
    }

    if (state === 'intro') { if (settled()) { state = 'idle'; showHint(); } return; }

    if (state === 'swap' && settled()) {
      var sp = swapPair, a = grid[sp.r][sp.c], b = grid[sp.r2][sp.c2];
      var forced = [];
      if (a && a.sp) forced.push([sp.r, sp.c]);
      if (b && b.sp) forced.push([sp.r2, sp.c2]);
      if (findRuns().length || forced.length) {
        sp.forceSpecial = forced;
        moves--; cascade = 0;
        PK.track('interaction', { move: MOVES - moves });
        resolveStep();
        state = 'resolve';
      } else {
        swapCells(sp.r, sp.c, sp.r2, sp.c2);
        state = 'swapback';
      }
    } else if (state === 'swapback' && settled()) {
      state = 'idle'; swapPair = null;
    } else if (state === 'resolve') {
      if (popT > 0) {
        popT -= dt;
        if (popT <= 0) { countCollected(); collapse(); }
      } else if (settled()) {
        if (!resolveStep()) {
          swapPair = null;
          if (collected >= GOAL) { state = 'win'; stateT = 0; }
          else if (moves <= 0) { state = 'lose'; stateT = 0; PK.setHook('Out of moves!'); PK.sfx.fail(); PK.track('fail', { collected: collected }); }
          else { state = 'idle'; idleT = 0; if (!findMove()) shuffleBoard(); }
        }
      }
    } else if (state === 'idle') {
      if (idleT > 5) { showHint(); idleT = -100; }
    } else if (state === 'win') {
      if (flyers.length === 0 && bloomT === 0) {
        bloomT = 0.001; shown = GOAL; weedsGone = 8;
        PK.sfx.win(); PK.confetti(W / 2, 260, 140); PK.setHook('Garden restored!');
        PK.track('win', { movesLeft: moves });
      }
      if (bloomT > 0) {
        bloomT += dt;
        if (Math.random() < dt * 3) PK.confetti(PK.rand(80, 460), 200, 18, 0.5);
        if (bloomT > 2.2 && bloomT - dt <= 2.2) PK.endCard({ win: true });
      }
    } else if (state === 'lose') {
      if (stateT > 1.3 && stateT - dt <= 1.3) PK.endCard({ win: false, sub: 'So close! Finish the garden in the full game.' });
    }
  }

  function countCollected() {
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      var k = grid[r][c]; if (k && k.pop && k.t === FLOWER) collected++;
    }
  }

  // ---------- art ----------
  function drawIconShape(c, t, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    if (t === 0) { // flower
      c.fillStyle = '#d43d7f';
      for (var i = 0; i < 5; i++) { var a = i * 1.2566 - 1.5708; c.beginPath(); c.arc(Math.cos(a) * 13, Math.sin(a) * 13, 11, 0, 6.3); c.fill(); }
      c.fillStyle = '#ff6fae';
      for (i = 0; i < 5; i++) { a = i * 1.2566 - 1.5708; c.beginPath(); c.arc(Math.cos(a) * 12, Math.sin(a) * 12 - 1, 9, 0, 6.3); c.fill(); }
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(0, 0, 8.5, 0, 6.3); c.fill();
      c.fillStyle = '#fff6b0'; c.beginPath(); c.arc(-2.5, -2.5, 3, 0, 6.3); c.fill();
    } else if (t === 1) { // leaf
      c.rotate(-0.6);
      c.fillStyle = '#2f9e44'; c.beginPath(); c.ellipse(0, 0, 13, 24, 0, 0, 6.3); c.fill();
      c.fillStyle = '#69db7c'; c.beginPath(); c.ellipse(-1, -2, 10, 20, 0, 0, 6.3); c.fill();
      c.strokeStyle = '#2f9e44'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -18); c.lineTo(0, 22); c.stroke();
      c.beginPath(); c.moveTo(0, -4); c.lineTo(-7, -10); c.moveTo(0, 6); c.lineTo(7, 0); c.stroke();
    } else if (t === 2) { // water drop
      c.fillStyle = '#1c7ed6';
      c.beginPath(); c.moveTo(0, -25); c.bezierCurveTo(10, -10, 19, 0, 19, 8); c.arc(0, 8, 19, 0, Math.PI); c.bezierCurveTo(-19, 0, -10, -10, 0, -25); c.fill();
      c.fillStyle = '#4dabf7';
      c.beginPath(); c.moveTo(0, -20); c.bezierCurveTo(8, -8, 15, 0, 15, 8); c.arc(0, 8, 15, 0, Math.PI); c.bezierCurveTo(-15, 0, -8, -8, 0, -20); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(-6, 6, 3.5, 6, 0.4, 0, 6.3); c.fill();
    } else if (t === 3) { // sun
      c.fillStyle = '#f08c00';
      for (i = 0; i < 8; i++) {
        c.save(); c.rotate(i * 0.785); c.beginPath(); c.moveTo(-6, -15); c.lineTo(0, -26); c.lineTo(6, -15); c.fill(); c.restore();
      }
      c.fillStyle = '#f59f00'; c.beginPath(); c.arc(0, 0, 17, 0, 6.3); c.fill();
      c.fillStyle = '#ffd43b'; c.beginPath(); c.arc(-1, -1, 14, 0, 6.3); c.fill();
      c.fillStyle = '#fff3bf'; c.beginPath(); c.arc(-5, -5, 4, 0, 6.3); c.fill();
    } else { // mushroom
      c.fillStyle = '#f1e3c8'; PK.rrect(c, -8, -2, 16, 22, 6); c.fill();
      c.fillStyle = '#b02a2a'; c.beginPath(); c.arc(0, 0, 22, Math.PI, 0); c.closePath(); c.fill();
      c.fillStyle = '#e03131'; c.beginPath(); c.arc(0, -1, 19, Math.PI, 0); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-9, -9, 4, 0, 6.3); c.arc(5, -13, 3.5, 0, 6.3); c.arc(11, -4, 3, 0, 6.3); c.fill();
    }
    c.restore();
  }

  var WEEDS = [[60, 330], [150, 352], [255, 322], [360, 350], [470, 330], [110, 372], [310, 378], [420, 372]];
  var FLOWERS = [[40, 345], [95, 360], [140, 330], [205, 372], [245, 345], [300, 360], [345, 330], [395, 365], [450, 350], [500, 370], [175, 345], [280, 380]];

  function drawGarden(c) {
    var v = PK.view, p = Math.min(1, shown / GOAL), top = v.top;
    var sky = c.createLinearGradient(0, top, 0, 400);
    sky.addColorStop(0, hexMix('#8a96a8', '#5ec8ff', p)); sky.addColorStop(1, hexMix('#c9c4b0', '#c8f1ff', p));
    c.fillStyle = sky; c.fillRect(v.left, top, v.right - v.left, 400 - top);
    // sun
    c.save(); c.globalAlpha = 0.25 + p * 0.75;
    c.fillStyle = '#ffe066'; c.beginPath(); c.arc(430, 170, 36, 0, 6.3); c.fill();
    c.restore();
    // clouds
    var t = PK.time();
    c.fillStyle = 'rgba(255,255,255,' + (0.5 + p * 0.4) + ')';
    [[(t * 12) % 700 - 100, 150], [(t * 8 + 350) % 700 - 100, 205]].forEach(function (cl) {
      c.beginPath(); c.arc(cl[0], cl[1], 20, 0, 6.3); c.arc(cl[0] + 24, cl[1] - 8, 24, 0, 6.3); c.arc(cl[0] + 50, cl[1], 18, 0, 6.3); c.fill();
    });
    // hills
    c.fillStyle = hexMix('#7d7a5c', '#5fbf5a', p);
    c.beginPath(); c.moveTo(v.left, 300); c.quadraticCurveTo(140, 230, 300, 290); c.quadraticCurveTo(440, 250, v.right, 280); c.lineTo(v.right, 400); c.lineTo(v.left, 400); c.fill();
    c.fillStyle = hexMix('#8f8a62', '#79d466', p);
    c.fillRect(v.left, 310, v.right - v.left, 90);
    // cottage
    c.fillStyle = hexMix('#9e8f80', '#fff1dc', p); c.fillRect(370, 236, 110, 76);
    c.fillStyle = hexMix('#6b4f4f', '#e8590c', p);
    c.beginPath(); c.moveTo(360, 240); c.lineTo(425, 190); c.lineTo(490, 240); c.fill();
    c.fillStyle = hexMix('#4a3a30', '#8d5524', p); PK.rrect(c, 412, 268, 26, 44, 6); c.fill();
    c.fillStyle = hexMix('#4b5563', '#a5d8ff', p); c.fillRect(384, 254, 20, 18); c.fillRect(448, 254, 20, 18);
    // tree
    c.fillStyle = '#7a5232'; PK.rrect(c, 86, 230, 18, 90, 6); c.fill();
    c.fillStyle = hexMix('#6f6b4a', '#37b24d', p);
    c.beginPath(); c.arc(95, 210, 44, 0, 6.3); c.arc(62, 236, 30, 0, 6.3); c.arc(128, 236, 30, 0, 6.3); c.fill();
    if (bloomT > 0) {
      for (var b = 0; b < 12; b++) {
        var bs = Math.min(1, bloomT * 2 - b * 0.08); if (bs <= 0) continue;
        var bx = 95 + Math.cos(b * 2.4) * (12 + (b % 4) * 9), by = 216 + Math.sin(b * 2.4) * (10 + (b % 3) * 9);
        c.fillStyle = '#ffc9e3'; c.beginPath(); c.arc(bx, by, 6 * bs, 0, 6.3); c.fill();
      }
    }
    // fence
    for (var f = 0; f < 6; f++) {
      var broken = (f === 1 || f === 4) && p < 0.5;
      c.save(); c.translate(170 + f * 28, 312); c.rotate(broken ? (f === 1 ? -0.5 : 0.4) : 0);
      c.fillStyle = hexMix('#8a7a66', '#ffffff', p); PK.rrect(c, -6, -40, 12, 42, 4); c.fill();
      c.restore();
    }
    c.fillStyle = hexMix('#8a7a66', '#ffffff', p); c.fillRect(160, 285, 160, 7);
    // weeds
    for (var w = weedsGone; w < WEEDS.length; w++) {
      var wx = WEEDS[w][0], wy = WEEDS[w][1], sway = Math.sin(t * 2 + w) * 3;
      c.fillStyle = '#3d4a2a';
      for (var bl = -2; bl <= 2; bl++) {
        c.beginPath(); c.moveTo(wx + bl * 7 - 4, wy); c.lineTo(wx + bl * 9 + sway, wy - 30 + Math.abs(bl) * 5); c.lineTo(wx + bl * 7 + 4, wy); c.fill();
      }
    }
    // flowers grow
    for (var i = 0; i < FLOWERS.length; i++) {
      var g = PK.clamp(p * FLOWERS.length - i, 0, 1); if (bloomT > 0) g = 1;
      if (g <= 0) continue;
      var fx = FLOWERS[i][0], fy = FLOWERS[i][1];
      c.strokeStyle = '#2f9e44'; c.lineWidth = 3; c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx, fy - 18 * g); c.stroke();
      drawIconShape(c, 0, fx, fy - 18 * g, 0.42 * PK.ease.outBack(g));
    }
    // ground edge
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(v.left, 392, v.right - v.left, 8);
  }

  function drawHud(c) {
    var v = PK.view;
    c.fillStyle = '#2c5f3a'; c.fillRect(v.left, 400, v.right - v.left, v.bottom - 400);
    c.fillStyle = 'rgba(0,0,0,0.15)';
    for (var i = 0; i < 30; i++) { c.beginPath(); c.arc(((i * 97) % 600) - 30, 410 + ((i * 53) % 560), 30, 0, 6.3); c.fill(); }
    // goal panel
    c.fillStyle = 'rgba(0,0,0,0.25)'; PK.rrect(c, 24, 403, 228, 52, 20); c.fill();
    c.fillStyle = '#fffaf0'; PK.rrect(c, 24, 400, 228, 50, 20); c.fill();
    var gp = 1 + goalPulse * 0.25;
    drawIconShape(c, FLOWER, GOAL_ICON.x - 52, GOAL_ICON.y - 3, 0.7 * gp);
    var left = Math.max(0, GOAL - shown);
    if (left === 0) PK.text('✓ Done!', GOAL_ICON.x + 46, GOAL_ICON.y - 3, { size: 28, color: '#2f9e44' });
    else PK.text(left + ' left', GOAL_ICON.x + 42, GOAL_ICON.y - 3, { size: 30, color: '#a61e4d' });
    // moves panel
    c.fillStyle = 'rgba(0,0,0,0.25)'; PK.rrect(c, 300, 403, 216, 52, 20); c.fill();
    c.fillStyle = '#fffaf0'; PK.rrect(c, 300, 400, 216, 50, 20); c.fill();
    PK.text('Moves', 360, 425, { size: 24, color: '#5c3d1e' });
    PK.text(String(moves), 464, 425, { size: 34, color: moves <= 3 ? '#e03131' : '#1971c2' });
  }

  function drawBoard(c) {
    c.fillStyle = 'rgba(0,0,0,0.25)'; PK.rrect(c, BX - 10, BY - 6, COLS * CELL + 20, ROWS * CELL + 20, 22); c.fill();
    c.fillStyle = '#e9f5d6'; PK.rrect(c, BX - 10, BY - 10, COLS * CELL + 20, ROWS * CELL + 20, 22); c.fill();
    for (var r = 0; r < ROWS; r++) for (var col = 0; col < COLS; col++) {
      c.fillStyle = (r + col) % 2 ? '#cfe8b6' : '#dff0c8';
      c.fillRect(BX + col * CELL, BY + r * CELL, CELL, CELL);
    }
    c.save();
    c.beginPath(); c.rect(BX - 10, BY - 10, COLS * CELL + 20, ROWS * CELL + 20); c.clip();
    var t = PK.time();
    for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
      var k = grid[r][col]; if (!k) continue;
      var s = 1;
      if (k.pop) s = Math.max(0, 1 - k.pop / POP_TIME) * (1 + k.pop * 2);
      if (k.bump) s *= 1 + Math.sin(k.bump * Math.PI) * 0.15;
      var isSel = selected && selected.r === r && selected.c === col;
      if (isSel) {
        s *= 1.08 + Math.sin(t * 10) * 0.05;
        c.fillStyle = 'rgba(255,255,255,0.7)'; PK.rrect(c, cx(col) - 30, cy(r) - 30, 60, 60, 14); c.fill();
      }
      if (s <= 0.01) continue;
      if (k.sp) {
        var gl = c.createRadialGradient(k.x, k.y, 4, k.x, k.y, 34);
        gl.addColorStop(0, 'rgba(255,255,255,0.95)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gl; c.beginPath(); c.arc(k.x, k.y, 34, 0, 6.3); c.fill();
      }
      drawIconShape(c, k.t, k.x, k.y, s * 1.05);
      if (k.sp) drawSpecialMark(c, k, t);
    }
    // beams
    for (var i = 0; i < beams.length; i++) {
      var bm = beams[i], a = bm.life / 0.4;
      c.fillStyle = 'rgba(255,255,220,' + Math.min(1, a) + ')';
      if (bm.dir === 'h') c.fillRect(BX, cy(bm.r) - 10 * a, COLS * CELL, 20 * a);
      else if (bm.dir === 'v') c.fillRect(cx(bm.c) - 10 * a, BY, 20 * a, ROWS * CELL);
      else { c.beginPath(); c.arc(cx(bm.c), cy(bm.r), (1 - a) * 170, 0, 6.3); c.fill(); }
    }
    c.restore();
    for (i = 0; i < sparks.length; i++) {
      var sp = sparks[i];
      c.fillStyle = ['#ff6fae', '#69db7c', '#4dabf7', '#ffd43b', '#e03131'][sp.t];
      c.globalAlpha = sp.life / 0.45; c.beginPath(); c.arc(sp.x, sp.y, 5, 0, 6.3); c.fill(); c.globalAlpha = 1;
    }
    for (i = 0; i < flyers.length; i++) {
      var f = flyers[i]; if (f.t <= 0) continue;
      drawIconShape(c, FLOWER, f.x, f.y, 0.9 - f.t * 0.3);
    }
  }

  function drawSpecialMark(c, k, t) {
    c.save(); c.translate(k.x, k.y);
    c.fillStyle = '#fff'; c.strokeStyle = '#5c3d1e'; c.lineWidth = 3;
    var o = 22 + Math.sin(t * 8) * 3;
    function arrow(rot) {
      c.save(); c.rotate(rot); c.beginPath(); c.moveTo(o + 10, 0); c.lineTo(o, -8); c.lineTo(o, 8); c.closePath(); c.stroke(); c.fill(); c.restore();
    }
    if (k.sp === 'h') { arrow(0); arrow(Math.PI); }
    else if (k.sp === 'v') { arrow(Math.PI / 2); arrow(-Math.PI / 2); }
    else {
      c.lineWidth = 4;
      c.strokeStyle = 'hsl(' + ((t * 300) % 360) + ',90%,60%)';
      c.beginPath(); c.arc(0, 0, 27, 0, 6.3); c.stroke();
    }
    c.restore();
  }

  function draw(c) {
    drawGarden(c);
    drawHud(c);
    drawBoard(c);
  }

  function drawIcon(c, s) {
    var g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#74d3ff'); g.addColorStop(0.6, '#c8f1ff'); g.addColorStop(0.61, '#69c95a'); g.addColorStop(1, '#3f9e3a');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    var k = s / 240;
    c.save(); c.scale(k, k);
    drawIconShape(c, 0, 120, 110, 2.6);
    drawIconShape(c, 1, 52, 190, 1.2);
    drawIconShape(c, 3, 190, 50, 1.1);
    drawIconShape(c, 0, 196, 192, 1.1);
    c.restore();
  }

  window.__bloom = { findMove: findMove, state: function () { return state; }, collected: function () { return collected; }, moves: function () { return moves; }, cell: function (r, c) { return { x: cx(c), y: cy(r) }; } };
  PK.run({ init: init, update: update, draw: draw, onDown: onDown, onMove: onMove, onUp: onUp, drawIcon: drawIcon });
})();
