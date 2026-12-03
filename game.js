/*
 * REEF RESCUE — rotate-the-pipes playable with an oxygen timer.
 * Inspired by Fishdom's "save the fish" pipe mini-games. All-original art.
 *
 * Tap a pipe to rotate it 90°. Connect the water tank (top) to the fish
 * bowl (bottom) before the oxygen meter runs out. A fresh solvable puzzle
 * is generated on every load.
 */
(function () {
  'use strict';
  var PK = window.PK, W = PK.W;

  var COLS = 5, ROWS = 5, CELL = 92;
  var BX = (W - COLS * CELL) / 2, BY = 262;
  var ENTRY = 1, EXIT = 3;
  var N = 1, E = 2, S = 4, WEST = 8;
  var DIRS = [N, E, S, WEST];
  var STEP = {}; STEP[N] = [-1, 0]; STEP[E] = [0, 1]; STEP[S] = [1, 0]; STEP[WEST] = [0, -1];
  var O2_SECONDS = 32;
  var BOWL = { x: BX + EXIT * CELL + CELL / 2, y: 848, r: 84 };
  var TANK = { x: BX + ENTRY * CELL + CELL / 2, y: 150, w: 128, h: 82 };

  var cells, path, state, stateT, o2, fails, idleT, level, bubbles, taps, fishT, connectedSet;

  function cx(c) { return BX + c * CELL + CELL / 2; }
  function cy(r) { return BY + r * CELL + CELL / 2; }
  function rot1(m) { return ((m << 1) | (m >> 3)) & 15; }
  function rotN(m, n) { for (var i = 0; i < n; i++) m = rot1(m); return m; }
  function opp(d) { return d === N ? S : d === S ? N : d === E ? WEST : E; }
  function maskOf(p) { return rotN(p.base, p.rot); }

  // ---------- puzzle generation ----------
  function genPath() {
    for (var attempt = 0; attempt < 500; attempt++) {
      var seen = {}, out = [[0, ENTRY]];
      seen[ENTRY] = true;
      var ok = walk(0, ENTRY, seen, out);
      if (ok && out.length >= 7 && out.length <= 11) return out;
    }
    // fallback: straight down then across
    var fb = []; for (var r = 0; r < ROWS; r++) fb.push([r, ENTRY]);
    for (var c = ENTRY + 1; c <= EXIT; c++) fb.push([ROWS - 1, c]);
    return fb;
  }
  function walk(r, c, seen, out) {
    if (r === ROWS - 1 && c === EXIT) return true;
    if (out.length > 11) return false;
    var opts = DIRS.slice().sort(function () { return Math.random() - 0.5; });
    opts.sort(function (a, b) { return (a === S ? -0.6 : 0) - (b === S ? -0.6 : 0) + (Math.random() - 0.5) * 0.9; });
    for (var i = 0; i < opts.length; i++) {
      var d = opts[i]; if (d === N && Math.random() < 0.7) continue;
      var nr = r + STEP[d][0], nc = c + STEP[d][1];
      if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS || seen[nr * COLS + nc]) continue;
      seen[nr * COLS + nc] = true; out.push([nr, nc]);
      if (walk(nr, nc, seen, out)) return true;
      out.pop(); seen[nr * COLS + nc] = false;
    }
    return false;
  }
  function dirBetween(a, b) {
    var dr = b[0] - a[0], dc = b[1] - a[1];
    return dr === -1 ? N : dr === 1 ? S : dc === 1 ? E : WEST;
  }

  function buildPuzzle() {
    path = genPath();
    cells = [];
    for (var r = 0; r < ROWS; r++) { cells.push([]); for (var c = 0; c < COLS; c++) cells[r].push(null); }
    for (var i = 0; i < path.length; i++) {
      var cur = path[i];
      var a = i === 0 ? N : dirBetween(cur, path[i - 1]);
      var b = i === path.length - 1 ? S : dirBetween(cur, path[i + 1]);
      var need = a | b;
      var base = (need === (N | S) || need === (E | WEST)) ? (N | S) : (N | E);
      var sol = 0; while (rotN(base, sol) !== need) sol++;
      cells[cur[0]][cur[1]] = { base: base, rot: sol, need: need, onPath: true, spin: 0, fill: 0 };
    }
    var bases = [N | S, N | E, N | E, N | E | S];
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      if (!cells[r][c]) cells[r][c] = { base: bases[PK.randInt(0, 3)], rot: PK.randInt(0, 3), need: 0, onPath: false, spin: 0, fill: 0 };
    }
    // scramble the path, leaving ~1 in 4 already correct so players see "flow" quickly
    for (var tries = 0; tries < 50; tries++) {
      for (i = 0; i < path.length; i++) {
        var p = cells[path[i][0]][path[i][1]];
        if (i === 0 || Math.random() > 0.25) p.rot = (p.rot + PK.randInt(1, 3)) % 4;
        if (maskOf(p) === p.need && i === 0) p.rot = (p.rot + 1) % 4;
      }
      if (!flowCheck().win) break;
    }
  }

  function flowCheck() {
    var seen = {}, order = [];
    var first = cells[0][ENTRY];
    if (!(maskOf(first) & N)) return { set: seen, win: false };
    var q = [[0, ENTRY]]; seen[ENTRY] = 1;
    while (q.length) {
      var cur = q.shift(), m = maskOf(cells[cur[0]][cur[1]]);
      order.push(cur);
      for (var i = 0; i < 4; i++) {
        var d = DIRS[i]; if (!(m & d)) continue;
        var nr = cur[0] + STEP[d][0], nc = cur[1] + STEP[d][1];
        if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS) continue;
        if (seen[nr * COLS + nc]) continue;
        if (maskOf(cells[nr][nc]) & opp(d)) { seen[nr * COLS + nc] = seen[cur[0] * COLS + cur[1]] + 1; q.push([nr, nc]); }
      }
    }
    var last = cells[ROWS - 1][EXIT];
    return { set: seen, win: !!seen[(ROWS - 1) * COLS + EXIT] && !!(maskOf(last) & S) };
  }

  // ---------- flow ----------
  function init() {
    if (fails == null) fails = 0;
    buildPuzzle();
    state = 'play'; stateT = 0; o2 = 1; idleT = 0; level = 0.22; taps = 0; fishT = 0;
    bubbles = [];
    connectedSet = flowCheck().set;
    PK.setHook(PK.cfg.hook);
    hint();
  }

  function hint() {
    for (var i = 0; i < path.length; i++) {
      var p = cells[path[i][0]][path[i][1]];
      if (maskOf(p) !== p.need) { PK.showHand(cx(path[i][1]), cy(path[i][0]), 'tap'); return; }
    }
  }

  function onDown(x, y) {
    if (state !== 'play') return;
    var c = Math.floor((x - BX) / CELL), r = Math.floor((y - BY) / CELL);
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return;
    var p = cells[r][c];
    p.rot = (p.rot + 1) % 4; p.spin -= Math.PI / 2;
    taps++; idleT = 0; PK.hideHand(); PK.sfx.click();
    if (taps === 1) PK.track('interaction', { tap: 1 });
    var res = flowCheck();
    connectedSet = res.set;
    if (res.win) { state = 'flow'; stateT = 0; PK.sfx.splash(); PK.track('solved', { taps: taps }); }
  }

  function update(dt) {
    stateT += dt; fishT += dt; idleT += dt;
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      var p = cells[r][c];
      p.spin = Math.min(0, p.spin + dt * 14);
      var settledRot = p.spin > -0.05;
      var on = connectedSet[r * COLS + c] && settledRot;
      p.fill = on ? Math.min(1, p.fill + dt * 6) : Math.max(0, p.fill - dt * 8);
    }
    if (Math.random() < dt * 5) bubbles.push({ x: PK.rand(PK.view.left, PK.view.right), y: PK.view.bottom + 10, r: PK.rand(3, 9), s: PK.rand(40, 90) });
    for (var i = bubbles.length - 1; i >= 0; i--) {
      var b = bubbles[i]; b.y -= b.s * dt; b.x += Math.sin(b.y / 30) * 0.3;
      if (b.y < PK.view.top - 20) bubbles.splice(i, 1);
    }

    if (state === 'play') {
      o2 = Math.max(0, o2 - dt / O2_SECONDS);
      if (o2 <= 0) {
        state = 'fail'; stateT = 0; fails++;
        PK.sfx.fail(); PK.shake(6); PK.setHook('Out of air!');
        PK.track('fail', { reason: 'oxygen', attempt: fails });
      }
      if (idleT > 4) { hint(); idleT = -100; }
    } else if (state === 'flow') {
      level = Math.min(0.88, level + dt * 0.55);
      o2 = Math.min(1, o2 + dt * 0.8);
      if (stateT > 1.4) {
        state = 'win'; stateT = 0;
        PK.sfx.win(); PK.confetti(BOWL.x, BOWL.y - 60, 120); PK.setHook('Saved! Great job!');
        PK.floatText('Fresh water!', BOWL.x - 60, BOWL.y - 140, '#7ee8ff', 40);
        PK.track('win', { taps: taps, o2Left: Math.round(o2 * 100) });
      }
    } else if (state === 'win') {
      if (Math.random() < dt * 3) PK.confetti(PK.rand(100, 440), 260, 16, 0.5);
      if (stateT > 1.7 && stateT - dt <= 1.7) PK.endCard({ win: true });
    } else if (state === 'fail') {
      if (stateT > 1.3 && stateT - dt <= 1.3) {
        if (fails >= 2) PK.endCard({ win: false, sub: 'He needs you! Save him in the full game.' });
        else PK.showRetry('Hurry!', function () { init(); });
      }
    }
  }

  // ---------- art ----------
  function drawBackground(c) {
    var v = PK.view, t = PK.time();
    var g = c.createLinearGradient(0, v.top, 0, v.bottom);
    g.addColorStop(0, '#1b8fd6'); g.addColorStop(0.5, '#0b5b9e'); g.addColorStop(1, '#063055');
    c.fillStyle = g; c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
    // light rays
    c.save(); c.globalAlpha = 0.08; c.fillStyle = '#fff';
    for (var i = 0; i < 5; i++) {
      var x = 40 + i * 120 + Math.sin(t * 0.5 + i) * 20;
      c.beginPath(); c.moveTo(x, v.top); c.lineTo(x + 50, v.top); c.lineTo(x - 60, 960); c.lineTo(x - 130, 960); c.fill();
    }
    c.restore();
    // sand
    c.fillStyle = '#e6c98a';
    c.beginPath(); c.moveTo(v.left, 900); c.quadraticCurveTo(180, 870, 300, 905); c.quadraticCurveTo(440, 935, v.right, 895); c.lineTo(v.right, v.bottom); c.lineTo(v.left, v.bottom); c.fill();
    // seaweed
    [[18, 900, 0], [60, 910, 1], [500, 900, 2], [528, 910, 3]].forEach(function (s) {
      c.strokeStyle = s[2] % 2 ? '#2f9e44' : '#40c057'; c.lineWidth = 10; c.lineCap = 'round';
      c.beginPath(); c.moveTo(s[0], s[1]);
      for (var k = 1; k <= 6; k++) c.lineTo(s[0] + Math.sin(t * 1.6 + k * 0.8 + s[2]) * 10, s[1] - k * 26);
      c.stroke();
    });
    c.fillStyle = 'rgba(255,255,255,0.35)';
    for (i = 0; i < bubbles.length; i++) { c.beginPath(); c.arc(bubbles[i].x, bubbles[i].y, bubbles[i].r, 0, 6.3); c.fill(); }
  }

  function drawO2(c) {
    var x = 92, y = 108, w = 400, h = 24;
    c.fillStyle = 'rgba(0,0,0,0.3)'; PK.rrect(c, x - 4, y - 4, w + 8, h + 8, 16); c.fill();
    var col = o2 > 0.5 ? '#51cf66' : o2 > 0.25 ? '#fcc419' : '#ff6b6b';
    if (o2 <= 0.25 && state === 'play' && Math.sin(PK.time() * 14) > 0) col = '#ff2d2d';
    c.fillStyle = col; PK.rrect(c, x, y, Math.max(12, w * o2), h, 12); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; PK.rrect(c, x + 4, y + 3, Math.max(4, w * o2 - 8), 6, 3); c.fill();
    // bubble icon
    c.fillStyle = '#d0f0ff'; c.beginPath(); c.arc(64, y + h / 2, 20, 0, 6.3); c.fill();
    c.strokeStyle = '#1c7ed6'; c.lineWidth = 3; c.stroke();
    PK.text('O₂', 64, y + h / 2 + 1, { size: 17, color: '#1c7ed6' });
  }

  function drawPipeShape(c, mask, fill, s) {
    var half = CELL / 2;
    var ends = [];
    for (var i = 0; i < 4; i++) if (mask & DIRS[i]) ends.push(DIRS[i]);
    function seg(d) {
      var v = STEP[d]; c.beginPath(); c.moveTo(0, 0); c.lineTo(v[1] * half, v[0] * half); c.stroke();
    }
    c.lineCap = 'butt';
    c.strokeStyle = '#3d4a55'; c.lineWidth = 34 * s; ends.forEach(seg);
    c.fillStyle = '#3d4a55'; c.beginPath(); c.arc(0, 0, 17 * s, 0, 6.3); c.fill();
    c.strokeStyle = '#a9b8c4'; c.lineWidth = 26 * s; ends.forEach(seg);
    c.fillStyle = '#a9b8c4'; c.beginPath(); c.arc(0, 0, 13 * s, 0, 6.3); c.fill();
    c.strokeStyle = '#2a333b'; c.lineWidth = 14 * s; ends.forEach(seg);
    c.fillStyle = '#2a333b'; c.beginPath(); c.arc(0, 0, 7 * s, 0, 6.3); c.fill();
    if (fill > 0) {
      c.globalAlpha = fill;
      c.strokeStyle = '#3fc5ff'; c.lineWidth = 14 * s; ends.forEach(seg);
      c.fillStyle = '#3fc5ff'; c.beginPath(); c.arc(0, 0, 7 * s, 0, 6.3); c.fill();
      c.globalAlpha = 1;
    }
    // collars at the tile edge
    c.fillStyle = '#6c7a86';
    ends.forEach(function (d) {
      var v = STEP[d]; c.save(); c.translate(v[1] * (half - 6), v[0] * (half - 6)); c.rotate(d === N || d === S ? 0 : Math.PI / 2);
      PK.rrect(c, -20 * s, -5, 40 * s, 10, 3); c.fill(); c.restore();
    });
  }

  function drawBoard(c) {
    c.fillStyle = 'rgba(0,0,0,0.3)'; PK.rrect(c, BX - 12, BY - 8, COLS * CELL + 24, ROWS * CELL + 24, 24); c.fill();
    c.fillStyle = '#c9a66b'; PK.rrect(c, BX - 12, BY - 12, COLS * CELL + 24, ROWS * CELL + 24, 24); c.fill();
    for (var r = 0; r < ROWS; r++) for (var col = 0; col < COLS; col++) {
      c.fillStyle = (r + col) % 2 ? '#ead7a8' : '#f2e2b8';
      PK.rrect(c, BX + col * CELL + 3, BY + r * CELL + 3, CELL - 6, CELL - 6, 14); c.fill();
    }
    for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
      var p = cells[r][col];
      c.save(); c.translate(cx(col), cy(r)); c.rotate(p.spin);
      drawPipeShape(c, maskOf(p), p.fill, 1);
      c.restore();
    }
  }

  function drawTank(c) {
    var t = PK.time(), x = TANK.x - TANK.w / 2, y = TANK.y;
    // stub pipe down to the board
    c.fillStyle = '#3d4a55'; c.fillRect(TANK.x - 17, y + TANK.h - 4, 34, BY - (y + TANK.h) + 4);
    c.fillStyle = '#a9b8c4'; c.fillRect(TANK.x - 13, y + TANK.h - 4, 26, BY - (y + TANK.h) + 4);
    c.fillStyle = '#3fc5ff'; c.fillRect(TANK.x - 7, y + TANK.h - 4, 14, BY - (y + TANK.h) + 4);
    c.fillStyle = 'rgba(0,0,0,0.25)'; PK.rrect(c, x - 6, y - 2, TANK.w + 12, TANK.h + 10, 18); c.fill();
    c.fillStyle = '#dff4ff'; PK.rrect(c, x - 6, y - 6, TANK.w + 12, TANK.h + 10, 18); c.fill();
    c.save(); PK.rrect(c, x, y, TANK.w, TANK.h, 12); c.clip();
    c.fillStyle = '#1c7ed6'; c.fillRect(x, y, TANK.w, TANK.h);
    c.fillStyle = '#3fc5ff';
    c.beginPath(); c.moveTo(x, y + 18);
    for (var i = 0; i <= 16; i++) c.lineTo(x + i * TANK.w / 16, y + 16 + Math.sin(t * 4 + i * 0.8) * 4);
    c.lineTo(x + TANK.w, y + TANK.h); c.lineTo(x, y + TANK.h); c.fill();
    c.restore();
    PK.text('WATER', TANK.x, y + 50, { size: 20, color: '#fff', stroke: 'rgba(0,0,0,.3)', strokeWidth: 4 });
  }

  function drawBowl(c) {
    var t = PK.time(), b = BOWL, flowing = state === 'flow' || state === 'win';
    // stub from board to bowl
    var sy = BY + ROWS * CELL + 12;
    c.fillStyle = '#3d4a55'; c.fillRect(b.x - 17, sy - 12, 34, b.y - b.r + 14 - sy + 12);
    c.fillStyle = '#a9b8c4'; c.fillRect(b.x - 13, sy - 12, 26, b.y - b.r + 14 - sy + 12);
    if (flowing) {
      c.fillStyle = '#3fc5ff'; c.fillRect(b.x - 7, sy - 12, 14, b.y - b.r + 14 - sy + 12);
      // stream into bowl
      c.fillRect(b.x - 6, b.y - b.r + 10, 12, b.r * 2 * (1 - level) - 6);
    }
    // bowl glass
    c.fillStyle = 'rgba(220,245,255,0.25)'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 6.3); c.fill();
    c.save(); c.beginPath(); c.arc(b.x, b.y, b.r - 4, 0, 6.3); c.clip();
    var top = b.y + b.r - level * b.r * 2;
    c.fillStyle = '#1c9be6';
    c.beginPath(); c.moveTo(b.x - b.r, top);
    for (var i = 0; i <= 12; i++) c.lineTo(b.x - b.r + i * b.r / 6, top + Math.sin(t * 5 + i) * (flowing ? 5 : 2));
    c.lineTo(b.x + b.r, b.y + b.r); c.lineTo(b.x - b.r, b.y + b.r); c.fill();
    c.fillStyle = '#e6c98a'; c.fillRect(b.x - b.r, b.y + b.r - 16, b.r * 2, 16);
    // fish
    var mood = state === 'win' ? 'happy' : state === 'fail' ? 'faint' : o2 < 0.5 ? 'gasp' : 'ok';
    var fy = Math.max(top + 14, b.y + b.r - 34), fx = b.x + Math.sin(fishT * 1.5) * (level > 0.5 ? 30 : 8);
    if (mood === 'happy') { fy = b.y - 10 - Math.abs(Math.sin(fishT * 6)) * 30; }
    if (mood === 'faint') fy = b.y + b.r - 30;
    drawFish(c, fx, fy, mood, 1, Math.cos(fishT * 1.5) < 0 && level > 0.5);
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 6;
    c.beginPath(); c.arc(b.x, b.y, b.r, 0, 6.3); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 5;
    c.beginPath(); c.arc(b.x, b.y, b.r - 14, Math.PI * 1.1, Math.PI * 1.35); c.stroke();
    if (mood === 'gasp' && state === 'play') {
      var ph = (t * 1.2) % 1;
      c.fillStyle = 'rgba(255,255,255,' + (1 - ph) + ')';
      PK.text(o2 < 0.25 ? 'HELP!' : 'Water...', b.x - 120, b.y - 50 - ph * 10, { size: 28, color: '#fff', stroke: '#c92a2a', strokeWidth: 5, alpha: 1 - ph * 0.5 });
    }
  }

  function drawFish(c, x, y, mood, s, flip) {
    c.save(); c.translate(x, y); c.scale(flip ? -s : s, s);
    if (mood === 'faint') c.rotate(Math.PI);
    var body = mood === 'faint' ? '#b3a6c4' : '#9b5de5', dark = mood === 'faint' ? '#8a7f99' : '#ffb703';
    var wag = Math.sin(fishT * (mood === 'happy' ? 18 : 8)) * 0.3;
    c.save(); c.translate(-30, 0); c.rotate(wag);
    c.fillStyle = dark; c.beginPath(); c.moveTo(4, 0); c.lineTo(-22, -18); c.quadraticCurveTo(-14, 0, -22, 18); c.closePath(); c.fill();
    c.restore();
    c.fillStyle = body; c.beginPath(); c.ellipse(0, 0, 34, 24, 0, 0, 6.3); c.fill();
    c.fillStyle = mood === 'faint' ? '#d6cde0' : '#c9a7ff'; c.beginPath(); c.ellipse(4, 9, 24, 11, 0, 0, 6.3); c.fill();
    c.fillStyle = mood === 'faint' ? '#a89cb8' : '#ffd166'; [[-12, -8, 4], [-2, -13, 3], [-16, 4, 3]].forEach(function (d) { c.beginPath(); c.arc(d[0], d[1], d[2], 0, 6.3); c.fill(); });
    c.fillStyle = dark; c.beginPath(); c.moveTo(-4, -20); c.quadraticCurveTo(6, -38, 16, -20); c.fill();
    // eye
    c.fillStyle = '#fff'; c.beginPath(); c.arc(16, -6, 9, 0, 6.3); c.fill();
    if (mood === 'faint') {
      c.strokeStyle = '#333'; c.lineWidth = 3; c.beginPath(); c.moveTo(11, -11); c.lineTo(21, -1); c.moveTo(21, -11); c.lineTo(11, -1); c.stroke();
    } else if (mood === 'happy') {
      c.strokeStyle = '#222'; c.lineWidth = 3; c.beginPath(); c.arc(16, -4, 5, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    } else {
      c.fillStyle = '#222'; c.beginPath(); c.arc(18, -6, 4.5, 0, 6.3); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(19.5, -8, 1.6, 0, 6.3); c.fill();
    }
    // mouth
    c.fillStyle = '#8a1c1c';
    if (mood === 'gasp') { var o = 3 + Math.abs(Math.sin(fishT * 8)) * 5; c.beginPath(); c.ellipse(31, 8, 4, o, 0, 0, 6.3); c.fill(); }
    else if (mood === 'happy') { c.beginPath(); c.arc(27, 6, 6, 0, Math.PI); c.fill(); }
    else { c.strokeStyle = '#8a1c1c'; c.lineWidth = 2.5; c.beginPath(); c.arc(27, 8, 4, 0.2, Math.PI - 0.2); c.stroke(); }
    if (mood !== 'faint') { c.fillStyle = 'rgba(255,120,140,0.6)'; c.beginPath(); c.arc(12, 9, 4, 0, 6.3); c.fill(); }
    c.restore();
  }

  function draw(c) {
    drawBackground(c);
    drawO2(c);
    drawTank(c);
    drawBowl(c);
    drawBoard(c);
  }

  function drawIcon(c, s) {
    var g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#3fc5ff'); g.addColorStop(1, '#0b5b9e');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    var k = s / 240; c.save(); c.scale(k, k);
    c.save(); c.translate(56, 186); drawPipeShape(c, N | E, 1, 1.1); c.restore();
    c.save(); c.translate(184, 186); drawPipeShape(c, N | WEST, 1, 1.1); c.restore();
    fishT = 0.3; drawFish(c, 120, 100, 'happy', 2.2, false);
    c.restore();
  }

  window.__reef = {
    state: function () { return state; },
    solve: function () { // test helper: returns taps needed per path cell
      return path.map(function (pc) { var p = cells[pc[0]][pc[1]], n = 0, r = p.rot; while (rotN(p.base, r) !== p.need) { r = (r + 1) % 4; n++; } return { r: pc[0], c: pc[1], taps: n, x: cx(pc[1]), y: cy(pc[0]) }; });
    }
  };
  PK.run({ init: init, update: update, draw: draw, onDown: onDown, drawIcon: drawIcon });
})();
