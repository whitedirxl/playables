/*
 * HUNGRY VAMPIRE — two-flow pipe puzzle.
 * A vampire on a strictly sausage-and-beer diet. Two sources at the top
 * (beer keg, sausage grinder), two dishes at the bottom (plate, mug), and
 * the routes MUST cross, so bridge pieces carry one flow over the other.
 * Tap pipes to rotate them. Win when sausages reach the plate and beer
 * reaches the mug, with nothing mixed up, before the hunger meter runs out.
 *
 * Pieces are lists of independent "channels" (bit masks N/E/S/W), so a
 * bridge is two channels that never touch, and a T-junction is one channel
 * with three openings (that's how flows get mixed).
 */
(function () {
  'use strict';
  var PK = window.PK, W = PK.W;

  var COLS = 5, ROWS = 5, CELL = 92;
  var BX = (W - COLS * CELL) / 2, BY = 262;
  var N = 1, E = 2, S = 4, WEST = 8, DIRS = [N, E, S, WEST];
  var STEP = {}; STEP[N] = [-1, 0]; STEP[E] = [0, 1]; STEP[S] = [1, 0]; STEP[WEST] = [0, -1];
  var BEER_COL = 1, SAUS_COL = 3, PLATE_COL = 1, MUG_COL = 3;
  var SAUSAGE = 1, BEER = 2, MIXED = 3;
  var HUNGER_SECONDS = 45;
  var FLOW_COL = { 1: '#b5452b', 2: '#f2a900', 3: '#7d6b4a' };
  var FLOW_HI = { 1: '#f08a5d', 2: '#fff3bf', 3: '#a89470' };
  var BASES = { I: [N | S], L: [N | E], T: [N | E | S], X: [N | S, E | WEST] };

  var cells, pathA, pathB, state, stateT, hunger, fails, idleT, taps, plateFill, mugFill, exits, vampT, mixedWarn;

  function cx(c) { return BX + c * CELL + CELL / 2; }
  function cy(r) { return BY + r * CELL + CELL / 2; }
  function rot1(m) { return ((m << 1) | (m >> 3)) & 15; }
  function rotN(m, n) { for (var i = 0; i < n; i++) m = rot1(m); return m; }
  function opp(d) { return d === N ? S : d === S ? N : d === E ? WEST : E; }
  function chanMask(p, k) { return rotN(p.chans[k], p.rot); }
  function key(r, c) { return r * COLS + c; }
  function shuffled(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ---------- generation ----------
  // Self-avoiding random walk from start to goal. `info` lets path B cross path A
  // only straight through, perpendicular to a straight piece of A.
  function walk(start, goal, maxLen, blocked, aInfo) {
    var out = [start], seen = {}; seen[key(start[0], start[1])] = true;
    function rec(r, c, lastDir) {
      if (r === goal[0] && c === goal[1]) return true;
      if (out.length >= maxLen) return false;
      var opts = shuffled(DIRS);
      var here = aInfo && aInfo[key(r, c)];
      if (here) opts = [lastDir]; // on a bridge: must keep going straight
      for (var i = 0; i < opts.length; i++) {
        var d = opts[i];
        if (!here && d === N && Math.random() < 0.65) continue;
        var nr = r + STEP[d][0], nc = c + STEP[d][1], k = key(nr, nc);
        if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS || seen[k] || blocked[k]) continue;
        if (aInfo && aInfo[k]) {
          var ai = aInfo[k];
          if (ai.end || !ai.straight) continue;
          var vertical = ai.mask === (N | S);
          if (vertical && (d === N || d === S)) continue;
          if (!vertical && (d === E || d === WEST)) continue;
          if (nr === goal[0] && nc === goal[1]) continue;
        }
        seen[k] = true; out.push([nr, nc]);
        if (rec(nr, nc, d)) return true;
        out.pop(); seen[k] = false;
      }
      return false;
    }
    return rec(start[0], start[1], S) ? out : null;
  }
  function dirBetween(a, b) {
    var dr = b[0] - a[0], dc = b[1] - a[1];
    return dr === -1 ? N : dr === 1 ? S : dc === 1 ? E : WEST;
  }
  function masksFor(path) {
    return path.map(function (cur, i) {
      var a = i === 0 ? N : dirBetween(cur, path[i - 1]);
      var b = i === path.length - 1 ? S : dirBetween(cur, path[i + 1]);
      return a | b;
    });
  }
  function piece(kind, rot) { return { kind: kind, chans: BASES[kind].slice(), rot: rot, spin: 0, flow: [0, 0], fill: [0, 0], need: null, path: null }; }

  function buildPuzzle() {
    pathA = null; pathB = null;
    for (var attempt = 0; attempt < 400; attempt++) {
      var blocked = {}; blocked[key(0, BEER_COL)] = true; blocked[key(ROWS - 1, MUG_COL)] = true;
      var A = walk([0, SAUS_COL], [ROWS - 1, PLATE_COL], 9, blocked, null);
      if (!A) continue;
      var am = masksFor(A), aInfo = {};
      A.forEach(function (rc, i) {
        aInfo[key(rc[0], rc[1])] = { mask: am[i], straight: am[i] === (N | S) || am[i] === (E | WEST), end: i === 0 || i === A.length - 1 };
      });
      var B = walk([0, BEER_COL], [ROWS - 1, MUG_COL], 11, {}, aInfo);
      if (!B) continue;
      pathA = A; pathB = B; break;
    }
    if (!pathA || !pathB) { // deterministic fallback (never expected)
      pathA = [[0, 3], [1, 3], [2, 3], [2, 2], [2, 1], [3, 1], [4, 1]];
      pathB = [[0, 1], [1, 1], [1, 2], [2, 2], [3, 2], [3, 3], [4, 3]];
    }
    cells = [];
    for (var r = 0; r < ROWS; r++) { cells.push([]); for (var c = 0; c < COLS; c++) cells[r].push(null); }
    var bm = masksFor(pathB), am2 = masksFor(pathA);
    var crossing = {};
    pathB.forEach(function (rc) { crossing[key(rc[0], rc[1])] = true; });
    function place(path, masks, who) {
      path.forEach(function (rc, i) {
        var k = key(rc[0], rc[1]);
        if (who === 'A' && crossing[k]) { var px = piece('X', 0); px.path = 'X'; cells[rc[0]][rc[1]] = px; return; }
        if (cells[rc[0]][rc[1]]) return; // bridge already placed
        var need = masks[i], kind = (need === (N | S) || need === (E | WEST)) ? 'I' : 'L';
        var p = piece(kind, 0), sol = 0;
        while (rotN(p.chans[0], sol) !== need) sol++;
        p.rot = sol; p.need = need; p.path = who;
        cells[rc[0]][rc[1]] = p;
      });
    }
    place(pathA, am2, 'A');
    place(pathB, bm, 'B');
    var decoys = ['I', 'L', 'L', 'T'];
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      if (!cells[r][c]) cells[r][c] = piece(decoys[PK.randInt(0, 3)], PK.randInt(0, 3));
    }
    for (var tries = 0; tries < 60; tries++) {
      for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
        var q = cells[r][c];
        if (q.need != null && (Math.random() < 0.35)) q.rot = (q.rot + PK.randInt(1, 3)) % 4;
      }
      if (!simulate().win) break;
    }
  }

  // ---------- flow simulation ----------
  function simulate() {
    var r, c, k;
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) { cells[r][c].flow[0] = 0; cells[r][c].flow[1] = 0; }
    var ex = {};
    function run(col, type) {
      var q = [[0, col, N]];
      while (q.length) {
        var it = q.pop(), rr = it[0], cc = it[1], from = it[2], p = cells[rr][cc], ch = -1;
        for (k = 0; k < p.chans.length; k++) if (chanMask(p, k) & from) ch = k;
        if (ch < 0 || (p.flow[ch] & type)) continue;
        p.flow[ch] |= type;
        var m = chanMask(p, ch);
        for (var i = 0; i < 4; i++) {
          var d = DIRS[i]; if (!(m & d) || d === from) continue;
          var nr = rr + STEP[d][0], nc = cc + STEP[d][1];
          if (nr >= ROWS && d === S) { ex[cc] = (ex[cc] || 0) | type; continue; }
          if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS) continue;
          q.push([nr, nc, opp(d)]);
        }
      }
    }
    run(SAUS_COL, SAUSAGE);
    run(BEER_COL, BEER);
    var mixed = false;
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) for (k = 0; k < 2; k++) if (cells[r][c].flow[k] === MIXED) mixed = true;
    exits = ex;
    return { win: ex[PLATE_COL] === SAUSAGE && ex[MUG_COL] === BEER, mixed: mixed };
  }

  // ---------- game flow ----------
  function init() {
    if (fails == null) fails = 0;
    buildPuzzle();
    state = 'play'; stateT = 0; hunger = 1; idleT = 0; taps = 0; plateFill = 0; mugFill = 0; vampT = 0; mixedWarn = false;
    simulate();
    PK.setHook(PK.cfg.hook);
    hint();
  }
  function hint() {
    var all = pathA.concat(pathB);
    for (var i = 0; i < all.length; i++) {
      var p = cells[all[i][0]][all[i][1]];
      if (p.need != null && chanMask(p, 0) !== p.need) { PK.showHand(cx(all[i][1]), cy(all[i][0]), 'tap'); return; }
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
    var res = simulate();
    if (res.mixed && !mixedWarn) { mixedWarn = true; PK.floatText('Yuck! Beer-sausage soup!', W / 2, BY - 24, '#ffd8a8', 30); PK.sfx.splash(); }
    if (!res.mixed) mixedWarn = false;
    if (res.win) { state = 'flow'; stateT = 0; PK.sfx.splash(); PK.track('solved', { taps: taps }); }
  }

  function update(dt) {
    stateT += dt; vampT += dt; idleT += dt;
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      var p = cells[r][c];
      p.spin = Math.min(0, p.spin + dt * 14);
      for (var k = 0; k < p.chans.length; k++) {
        var on = p.flow[k] && p.spin > -0.05;
        p.fill[k] = on ? Math.min(1, p.fill[k] + dt * 6) : Math.max(0, p.fill[k] - dt * 8);
      }
    }
    if (state === 'play') {
      hunger = Math.max(0, hunger - dt / HUNGER_SECONDS);
      if (hunger <= 0) {
        state = 'fail'; stateT = 0; fails++;
        PK.sfx.fail(); PK.shake(8); PK.setHook('He got HANGRY!');
        PK.track('fail', { reason: 'hunger', attempt: fails });
      }
      if (idleT > 4) { hint(); idleT = -100; }
    } else if (state === 'flow') {
      plateFill = Math.min(1, plateFill + dt * 0.8); mugFill = Math.min(1, mugFill + dt * 0.8);
      hunger = Math.min(1, hunger + dt * 0.8);
      if (stateT > 1.4) {
        state = 'win'; stateT = 0;
        PK.sfx.win(); PK.confetti(270, 780, 120); PK.setHook('Mmm! Dinner is served!');
        PK.floatText('BURP!', 270, 700, '#ffe066', 48);
        PK.track('win', { taps: taps, hungerLeft: Math.round(hunger * 100) });
      }
    } else if (state === 'win') {
      if (Math.random() < dt * 3) PK.confetti(PK.rand(100, 440), 260, 16, 0.5);
      if (stateT > 1.8 && stateT - dt <= 1.8) PK.endCard({ win: true });
    } else if (state === 'fail') {
      if (stateT > 1.3 && stateT - dt <= 1.3) {
        if (fails >= 2) PK.endCard({ win: false, sub: 'Feed Count Snackula in the full game!' });
        else PK.showRetry('Faster!', function () { init(); });
      }
    }
  }

  // ---------- art ----------
  function drawBackground(c) {
    var v = PK.view, t = PK.time();
    var g = c.createLinearGradient(0, v.top, 0, v.bottom);
    g.addColorStop(0, '#2d1b4e'); g.addColorStop(1, '#140b1f');
    c.fillStyle = g; c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
    c.fillStyle = 'rgba(255,255,255,0.035)';
    for (var row = 0; row < 26; row++) for (var col = -2; col < 11; col++) { PK.rrect(c, col * 60 + (row % 2) * 30, v.top + row * 38, 56, 34, 5); c.fill(); }
    // gothic windows
    [[28, 300], [512, 300]].forEach(function (w) {
      c.fillStyle = '#3b5bdb'; c.beginPath(); c.moveTo(w[0] - 20, w[1] + 120); c.lineTo(w[0] - 20, w[1]); c.quadraticCurveTo(w[0], w[1] - 40, w[0] + 20, w[1]); c.lineTo(w[0] + 20, w[1] + 120); c.fill();
      c.fillStyle = '#ffe8a3'; c.beginPath(); c.arc(w[0] + 4, w[1] + 10, 8, 0, 6.3); c.fill();
    });
    // bats
    c.fillStyle = '#0b0612';
    for (var i = 0; i < 3; i++) {
      var bx = (t * (30 + i * 12) + i * 200) % 640 - 50, by = 150 + i * 40 + Math.sin(t * 3 + i) * 10, f = Math.sin(t * 14 + i) * 6;
      c.beginPath(); c.moveTo(bx, by); c.lineTo(bx - 14, by - 6 - f); c.lineTo(bx - 7, by); c.lineTo(bx, by + 4); c.lineTo(bx + 7, by); c.lineTo(bx + 14, by - 6 - f); c.closePath(); c.fill();
    }
  }

  function drawHunger(c) {
    var x = 92, y = 102, w = 400, h = 22;
    c.fillStyle = 'rgba(0,0,0,0.35)'; PK.rrect(c, x - 4, y - 4, w + 8, h + 8, 16); c.fill();
    var col = hunger > 0.5 ? '#51cf66' : hunger > 0.25 ? '#fcc419' : '#ff6b6b';
    if (hunger <= 0.25 && state === 'play' && Math.sin(PK.time() * 14) > 0) col = '#ff2d2d';
    c.fillStyle = col; PK.rrect(c, x, y, Math.max(12, w * hunger), h, 12); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; PK.rrect(c, x + 4, y + 3, Math.max(4, w * hunger - 8), 6, 3); c.fill();
    // fork icon
    c.fillStyle = '#fff4e6'; c.beginPath(); c.arc(64, y + h / 2, 20, 0, 6.3); c.fill();
    c.strokeStyle = '#862e9c'; c.lineWidth = 3; c.stroke();
    c.strokeStyle = '#862e9c'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(64, y + 2); c.lineTo(64, y + 23); c.moveTo(57, y + 2); c.lineTo(57, y + 9); c.moveTo(71, y + 2); c.lineTo(71, y + 9); c.moveTo(57, y + 9); c.quadraticCurveTo(64, y + 14, 71, y + 9); c.stroke();
  }

  function drawSources(c) {
    var t = PK.time();
    // stub pipes down to the board
    [[BEER_COL, BEER], [SAUS_COL, SAUSAGE]].forEach(function (s) {
      var x = cx(s[0]);
      c.fillStyle = '#3d4a55'; c.fillRect(x - 17, 226, 34, BY - 226);
      c.fillStyle = '#a9b8c4'; c.fillRect(x - 13, 226, 26, BY - 226);
      c.fillStyle = FLOW_COL[s[1]]; c.fillRect(x - 7, 226, 14, BY - 226);
    });
    // beer keg
    var kx = cx(BEER_COL), ky = 186;
    c.fillStyle = '#8d5524'; c.beginPath(); c.ellipse(kx, ky, 60, 42, 0, 0, 6.3); c.fill();
    c.fillStyle = '#a9713c'; c.beginPath(); c.ellipse(kx, ky - 4, 52, 34, 0, 0, 6.3); c.fill();
    c.strokeStyle = '#495057'; c.lineWidth = 6;
    c.beginPath(); c.ellipse(kx, ky, 60, 42, 0, -1.2, 1.2); c.stroke(); c.beginPath(); c.ellipse(kx, ky, 60, 42, 0, Math.PI - 1.2, Math.PI + 1.2); c.stroke();
    c.fillStyle = '#f2a900'; PK.rrect(c, kx - 28, ky - 16, 56, 26, 8); c.fill();
    PK.text('BEER', kx, ky - 2, { size: 20, color: '#5c3d1e' });
    c.fillStyle = '#fff3bf'; for (var f = 0; f < 4; f++) { c.beginPath(); c.arc(kx - 24 + f * 16, ky - 32 + Math.sin(t * 3 + f) * 2, 9, 0, 6.3); c.fill(); }
    // sausage grinder
    var gx = cx(SAUS_COL), gy = 186;
    c.fillStyle = '#868e96'; c.beginPath(); c.moveTo(gx - 52, gy - 44); c.lineTo(gx + 52, gy - 44); c.lineTo(gx + 20, gy + 10); c.lineTo(gx - 20, gy + 10); c.closePath(); c.fill();
    c.fillStyle = '#adb5bd'; c.beginPath(); c.moveTo(gx - 44, gy - 40); c.lineTo(gx + 10, gy - 40); c.lineTo(gx - 6, gy + 4); c.lineTo(gx - 16, gy + 4); c.closePath(); c.fill();
    c.fillStyle = '#495057'; PK.rrect(c, gx - 22, gy + 6, 44, 34, 8); c.fill();
    for (var s = 0; s < 3; s++) { c.save(); c.translate(gx - 26 + s * 26, gy - 40); c.rotate(-0.4 + s * 0.4); c.fillStyle = '#b5452b'; PK.rrect(c, -8, -14, 16, 30, 8); c.fill(); c.fillStyle = '#f08a5d'; c.fillRect(-3, -8, 3, 16); c.restore(); }
    var ang = state === 'flow' || state === 'win' ? t * 10 : t * 2;
    c.save(); c.translate(gx + 34, gy + 22); c.rotate(ang);
    c.strokeStyle = '#343a40'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(26, 0); c.stroke();
    c.fillStyle = '#e03131'; c.beginPath(); c.arc(26, 0, 7, 0, 6.3); c.fill();
    c.restore();
    PK.text('SAUSAGE', gx, gy - 8, { size: 17, color: '#fff', stroke: 'rgba(0,0,0,.5)', strokeWidth: 4 });
  }

  function seg(c, d) { var v = STEP[d], h = CELL / 2; c.moveTo(0, 0); c.lineTo(v[1] * h, v[0] * h); }
  function channelPath(c, m) {
    c.beginPath();
    var ends = DIRS.filter(function (d) { return m & d; });
    if (ends.length === 2) {
      var a = STEP[ends[0]], b = STEP[ends[1]], h = CELL / 2;
      c.moveTo(a[1] * h, a[0] * h); c.lineTo(0, 0); c.lineTo(b[1] * h, b[0] * h);
    } else ends.forEach(function (d) { seg(c, d); });
  }
  function drawChannel(c, m, flow, fill, over) {
    c.lineCap = 'butt'; c.lineJoin = 'round';
    if (over) { c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 40; channelPath(c, m); c.stroke(); }
    c.strokeStyle = '#3d4a55'; c.lineWidth = 34; channelPath(c, m); c.stroke();
    c.strokeStyle = over ? '#c3ccd4' : '#a9b8c4'; c.lineWidth = 26; channelPath(c, m); c.stroke();
    c.strokeStyle = '#2a333b'; c.lineWidth = 14; channelPath(c, m); c.stroke();
    if (fill > 0 && flow) {
      c.globalAlpha = fill;
      c.strokeStyle = FLOW_COL[flow]; c.lineWidth = 14; channelPath(c, m); c.stroke();
      c.setLineDash(flow === BEER ? [3, 9] : [12, 6]); c.lineDashOffset = -PK.time() * 40;
      c.strokeStyle = FLOW_HI[flow]; c.lineWidth = flow === BEER ? 5 : 6; channelPath(c, m); c.stroke();
      c.setLineDash([]); c.globalAlpha = 1;
    }
  }

  function drawBoard(c) {
    c.fillStyle = 'rgba(0,0,0,0.35)'; PK.rrect(c, BX - 12, BY - 8, COLS * CELL + 24, ROWS * CELL + 24, 24); c.fill();
    c.fillStyle = '#5c3d2e'; PK.rrect(c, BX - 12, BY - 12, COLS * CELL + 24, ROWS * CELL + 24, 24); c.fill();
    for (var r = 0; r < ROWS; r++) for (var col = 0; col < COLS; col++) {
      c.fillStyle = (r + col) % 2 ? '#e9d8c4' : '#f3e6d4';
      PK.rrect(c, BX + col * CELL + 3, BY + r * CELL + 3, CELL - 6, CELL - 6, 14); c.fill();
    }
    for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
      var p = cells[r][col];
      c.save(); c.translate(cx(col), cy(r)); c.rotate(p.spin);
      for (var k = 0; k < p.chans.length; k++) drawChannel(c, chanMask(p, k), p.flow[k], p.fill[k], k === 1);
      c.restore();
    }
  }

  function drawVampire(c, x, y, mood, t) {
    c.save(); c.translate(x, y);
    var bob = mood === 'happy' ? -Math.abs(Math.sin(t * 8)) * 8 : Math.sin(t * 2) * 2;
    c.translate(0, bob);
    // cape + collar
    c.fillStyle = '#212529'; c.beginPath(); c.moveTo(-70, 80); c.lineTo(-46, 10); c.lineTo(46, 10); c.lineTo(70, 80); c.fill();
    c.fillStyle = '#c92a2a'; c.beginPath(); c.moveTo(-58, -10); c.lineTo(-30, 26); c.lineTo(0, 14); c.lineTo(30, 26); c.lineTo(58, -10); c.lineTo(30, 6); c.lineTo(0, 0); c.lineTo(-30, 6); c.closePath(); c.fill();
    // face
    var face = mood === 'angry' ? '#ffa8a8' : '#dfe7ea';
    c.fillStyle = face; c.beginPath(); c.ellipse(0, -30, 44, 48, 0, 0, 6.3); c.fill();
    c.fillStyle = '#212529'; c.beginPath(); c.moveTo(-46, -40); c.quadraticCurveTo(-44, -86, 0, -84); c.quadraticCurveTo(44, -86, 46, -40); c.lineTo(28, -58); c.lineTo(0, -44); c.lineTo(-28, -58); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-46, -40); c.lineTo(-52, -62); c.lineTo(-38, -60); c.fill(); c.beginPath(); c.moveTo(46, -40); c.lineTo(52, -62); c.lineTo(38, -60); c.fill();
    // eyes
    if (mood === 'happy') {
      c.strokeStyle = '#212529'; c.lineWidth = 4;
      c.beginPath(); c.arc(-16, -28, 7, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); c.beginPath(); c.arc(16, -28, 7, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    } else {
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-16, -30, 10, 12, 0, 0, 6.3); c.ellipse(16, -30, 10, 12, 0, 0, 6.3); c.fill();
      c.fillStyle = mood === 'angry' ? '#e03131' : '#862e9c';
      var look = mood === 'hungry' ? -4 : 0;
      c.beginPath(); c.arc(-15, -30 + look, 5, 0, 6.3); c.arc(17, -30 + look, 5, 0, 6.3); c.fill();
      if (mood === 'angry') { c.strokeStyle = '#212529'; c.lineWidth = 4; c.beginPath(); c.moveTo(-28, -48); c.lineTo(-6, -40); c.moveTo(28, -48); c.lineTo(6, -40); c.stroke(); }
    }
    // mouth + fangs
    c.fillStyle = '#5c0f1f';
    if (mood === 'happy') {
      c.beginPath(); c.arc(0, -6, 16, 0, Math.PI); c.fill();
      c.save(); c.translate(0, -2); c.rotate(Math.sin(t * 10) * 0.2); c.fillStyle = '#b5452b'; PK.rrect(c, -28, -5, 56, 11, 5); c.fill(); c.restore();
    } else if (mood === 'angry') {
      PK.rrect(c, -16, -10, 32, 12, 4); c.fill();
    } else {
      var open = 6 + Math.abs(Math.sin(t * 4)) * 6;
      c.beginPath(); c.ellipse(0, -4, 14, open, 0, 0, 6.3); c.fill();
      c.fillStyle = '#ff8787'; c.beginPath(); c.ellipse(0, -4 + open - 3, 7, 5, 0, 0, 6.3); c.fill();
    }
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-10, -12); c.lineTo(-6, 2); c.lineTo(-2, -12); c.moveTo(2, -12); c.lineTo(6, 2); c.lineTo(10, -12); c.fill();
    if (mood === 'happy') { c.fillStyle = 'rgba(255,135,135,0.6)'; c.beginPath(); c.arc(-28, -14, 6, 0, 6.3); c.arc(28, -14, 6, 0, 6.3); c.fill(); }
    if (mood === 'angry') {
      for (var s = 0; s < 2; s++) { var ph = (t * 1.5 + s * 0.5) % 1; c.fillStyle = 'rgba(255,255,255,' + (1 - ph) * 0.6 + ')'; c.beginPath(); c.arc(s ? 40 : -40, -80 - ph * 40, 8 + ph * 10, 0, 6.3); c.fill(); }
    }
    c.restore();
  }

  function drawTable(c) {
    var v = PK.view, t = PK.time(), exitY = BY + ROWS * CELL + 12;
    var flowing = state === 'flow' || state === 'win';
    var mood = state === 'win' ? 'happy' : state === 'fail' ? 'angry' : hunger < 0.35 ? 'angry' : 'hungry';
    drawVampire(c, 270, 800, mood, vampT);
    // exit pipes
    [[PLATE_COL, 842], [MUG_COL, 790]].forEach(function (e) {
      var x = cx(e[0]), got = exits[e[0]] || 0;
      c.fillStyle = '#3d4a55'; c.fillRect(x - 17, exitY - 12, 34, e[1] - exitY + 12);
      c.fillStyle = '#a9b8c4'; c.fillRect(x - 13, exitY - 12, 26, e[1] - exitY + 12);
      if (got) { c.fillStyle = FLOW_COL[got]; c.fillRect(x - 7, exitY - 12, 14, e[1] - exitY + 12); }
    });
    // table
    c.fillStyle = '#5c3d2e'; c.fillRect(v.left, 866, v.right - v.left, v.bottom - 866);
    c.fillStyle = '#7a5240'; c.fillRect(v.left, 860, v.right - v.left, 16);
    c.fillStyle = '#e9ecef'; c.fillRect(v.left, 866, v.right - v.left, 6);
    // candle
    c.fillStyle = '#fff4e6'; PK.rrect(c, 254, 830, 14, 34, 4); c.fill();
    c.fillStyle = '#ffa94d'; c.beginPath(); c.ellipse(261, 822 + Math.sin(t * 15) * 1.5, 5, 10, 0, 0, 6.3); c.fill();
    // plate + sausages
    var px = cx(PLATE_COL);
    c.fillStyle = '#ced4da'; c.beginPath(); c.ellipse(px, 862, 62, 16, 0, 0, 6.3); c.fill();
    c.fillStyle = '#f8f9fa'; c.beginPath(); c.ellipse(px, 858, 52, 12, 0, 0, 6.3); c.fill();
    var ns = flowing ? Math.round(plateFill * 5) : 0;
    for (var i = 0; i < ns; i++) { c.fillStyle = '#b5452b'; PK.rrect(c, px - 40 + (i % 3) * 26, 846 - Math.floor(i / 3) * 10, 30, 12, 6); c.fill(); }
    if ((exits[PLATE_COL] || 0) & BEER) { c.fillStyle = 'rgba(242,169,0,0.7)'; c.beginPath(); c.ellipse(px, 858, 40, 8, 0, 0, 6.3); c.fill(); }
    // mug
    var mx = cx(MUG_COL), mt = 800, mh = 62;
    c.strokeStyle = '#dee2e6'; c.lineWidth = 8; c.beginPath(); c.arc(mx + 30, mt + 30, 16, -1.3, 1.3); c.stroke();
    c.fillStyle = 'rgba(230,245,255,0.35)'; PK.rrect(c, mx - 28, mt, 56, mh, 8); c.fill();
    var lvl = flowing ? mugFill : 0.08;
    c.fillStyle = '#f2a900'; PK.rrect(c, mx - 24, mt + mh - 4 - (mh - 10) * lvl, 48, (mh - 10) * lvl + 1, 4); c.fill();
    if (flowing && mugFill > 0.6) { c.fillStyle = '#fff9db'; for (var b = 0; b < 4; b++) { c.beginPath(); c.arc(mx - 18 + b * 12, mt + 6, 9, 0, 6.3); c.fill(); } }
    if ((exits[MUG_COL] || 0) & SAUSAGE) { c.fillStyle = '#b5452b'; PK.rrect(c, mx - 10, mt - 14, 14, 40, 7); c.fill(); }
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 4; PK.rrect(c, mx - 28, mt, 56, mh, 8); c.stroke();
    // speech
    if (state === 'play') {
      var ph = (t * 1.1) % 1;
      PK.text(hunger < 0.35 ? 'FEED ME!' : 'So hungry...', 270, 912 - ph * 6, { size: 30, color: '#fff', stroke: '#862e9c', strokeWidth: 6, alpha: 1 - ph * 0.4 });
    }
  }

  function draw(c) {
    drawBackground(c);
    drawHunger(c);
    drawSources(c);
    drawTable(c);
    drawBoard(c);
  }

  function drawIcon(c, s) {
    var g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#5f3dc4'); g.addColorStop(1, '#1a1026');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    var k = s / 240; c.save(); c.scale(k, k);
    drawVampire(c, 120, 150, 'happy', 0.2);
    c.fillStyle = '#f2a900'; PK.rrect(c, 172, 160, 44, 56, 8); c.fill();
    c.fillStyle = '#fff9db'; c.beginPath(); c.arc(184, 162, 9, 0, 6.3); c.arc(196, 160, 9, 0, 6.3); c.arc(207, 163, 8, 0, 6.3); c.fill();
    c.fillStyle = '#b5452b'; PK.rrect(c, 20, 186, 64, 20, 10); c.fill(); PK.rrect(c, 30, 166, 56, 20, 10); c.fill();
    c.restore();
  }

  window.__vamp = {
    state: function () { return state; },
    solve: function () {
      var out = [], seen = {};
      pathA.concat(pathB).forEach(function (rc) {
        var k = key(rc[0], rc[1]); if (seen[k]) return; seen[k] = true;
        var p = cells[rc[0]][rc[1]]; if (p.need == null) return;
        var n = 0, r = p.rot; while (rotN(p.chans[0], r) !== p.need) { r = (r + 1) % 4; n++; }
        out.push({ taps: n, x: cx(rc[1]), y: cy(rc[0]) });
      });
      return out;
    },
    bridges: function () { var n = 0; cells.forEach(function (row) { row.forEach(function (p) { if (p.kind === 'X') n++; }); }); return n; }
  };
  PK.run({ init: init, update: update, draw: draw, onDown: onDown, drawIcon: drawIcon });
})();
