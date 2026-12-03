/*
 * ALIEN MAKEOVER — "right order" puzzle.
 * An alien lands next to the Earth Mall and has no idea how clothes work.
 * Tap a floor to teleport there and put the item on. An item only works if
 * whatever goes UNDER it is already on (underpants before pants, socks
 * before shoes, shirt before tie before jacket). Get it wrong and the alien
 * wears it on its head.
 * Level 1 teaches the rule; level 2 baits you with shoes on the nearest floor.
 */
(function () {
  'use strict';
  var PK = window.PK;

  var HERO_HOME = { x: 120, y: 880 };
  var TX = 248, TW = 268, TOWER_BOTTOM = 880;
  var ALIEN_SCALE = 0.6;
  var ALL_ITEMS = 8;

  var REQ = { underpants: [], pants: ['underpants'], belt: ['pants'], socks: [], shoes: ['socks'], shirt: [], tie: ['shirt'], jacket: ['tie'] };
  var NAME = { underpants: 'UNDIES', pants: 'PANTS', belt: 'BELT', socks: 'SOCKS', shoes: 'SHOES', shirt: 'SHIRT', tie: 'TIE', jacket: 'JACKET' };
  var FAIL_MSG = {
    pants: 'Undies go UNDER pants!', belt: 'Pants first, then belt!', shoes: 'Socks go INSIDE shoes!',
    tie: 'A tie needs a shirt!', jacket: 'Shirt and tie first!'
  };
  var LEVELS = [
    { roomH: 168, hook: 'Dress the alien for Earth!', rooms: ['pants', 'underpants', 'belt'], plan: ['underpants', 'pants', 'belt'] },
    { roomH: 132, hook: 'Careful with the order!', rooms: ['shoes', 'jacket', 'socks', 'tie', 'shirt'], plan: ['socks', 'shoes', 'shirt', 'tie', 'jacket'] }
  ];

  var level, rooms, hero, state, stateT, fails, idleT, target, levelWorn, towerIn, flash, sparks;

  function roomRect(i) {
    var h = LEVELS[level].roomH;
    return { x: TX, y: TOWER_BOTTOM - (i + 1) * h, w: TW, h: h, floor: TOWER_BOTTOM - i * h };
  }
  function wornCount() { return Object.keys(hero.worn).length; }

  function startLevel(n) {
    level = n;
    var L = LEVELS[n];
    rooms = L.rooms.map(function (k, i) { return { k: k, i: i, alive: true, fade: 0 }; });
    levelWorn = JSON.parse(JSON.stringify(hero.worn));
    hero.worn = JSON.parse(JSON.stringify(levelWorn));
    hero.x = HERO_HOME.x; hero.y = HERO_HOME.y; hero.mood = 'idle'; hero.onHead = null; hero.sc = 1;
    state = 'intro'; stateT = 0; idleT = 0; towerIn = 0; target = null;
    PK.setHook(L.hook);
  }
  function init() {
    if (fails == null) fails = 0;
    hero = { x: HERO_HOME.x, y: HERO_HOME.y, mood: 'idle', t: 0, worn: {}, onHead: null, sc: 1, shades: false };
    sparks = []; flash = 0;
    startLevel(0);
  }
  function hint() {
    var plan = LEVELS[level].plan;
    for (var p = 0; p < plan.length; p++) for (var i = 0; i < rooms.length; i++) {
      if (rooms[i].alive && rooms[i].k === plan[p]) { var rr = roomRect(i); PK.showHand(rr.x + rr.w - 90, rr.floor - rr.h * 0.45, 'tap'); return; }
    }
  }

  function onDown(x, y) {
    if (state !== 'idle') return;
    for (var i = 0; i < rooms.length; i++) {
      var r = rooms[i], rr = roomRect(i);
      if (!r.alive) continue;
      if (x >= rr.x - 10 && x <= rr.x + rr.w + 10 && y >= rr.y && y <= rr.floor + 10) {
        target = r; state = 'beam'; stateT = 0; idleT = 0;
        hero.from = { x: hero.x, y: hero.y }; hero.to = { x: rr.x + 62, y: rr.floor - 8 };
        hero.onHead = null; hero.mood = 'idle';
        PK.hideHand(); PK.sfx.whoosh();
        PK.track('interaction', { level: level + 1, pick: r.k });
        return;
      }
    }
  }

  function canWear(k) { return REQ[k].every(function (q) { return hero.worn[q]; }); }

  function update(dt) {
    stateT += dt; hero.t += dt; idleT += dt;
    towerIn = Math.min(1, towerIn + dt * 2.5);
    flash = Math.max(0, flash - dt * 3);
    for (var i = 0; i < rooms.length; i++) if (!rooms[i].alive) rooms[i].fade = Math.min(1, rooms[i].fade + dt * 3);
    for (i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i]; s.life -= dt; s.vy += 600 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    if (state === 'intro') {
      if (towerIn >= 1) { state = 'idle'; idleT = 0; if (level === 0) hint(); }
    } else if (state === 'idle') {
      if (idleT > 4.5) { hint(); idleT = -100; }
    } else if (state === 'beam') {
      // shrink out, move, grow in
      if (stateT < 0.25) hero.sc = 1 - stateT / 0.25;
      else { hero.x = hero.to.x; hero.y = hero.to.y; hero.sc = Math.min(1, (stateT - 0.25) / 0.25); }
      if (stateT > 0.55) { hero.sc = 1; state = 'dress'; stateT = 0; }
    } else if (state === 'dress') {
      if (stateT > 0.35) {
        var k = target.k;
        if (canWear(k)) {
          hero.worn[k] = true; target.alive = false; hero.mood = 'happy';
          PK.sfx.coin(); PK.floatText('+' + Math.round(100 / ALL_ITEMS) + '% style', hero.x + 70, hero.y - 100, '#7dff8a', 32);
          for (var n = 0; n < 16; n++) sparks.push({ x: hero.x, y: hero.y - 60, vx: PK.rand(-200, 200), vy: PK.rand(-320, -40), life: 0.7 });
          state = 'after'; stateT = 0;
        } else {
          hero.onHead = k; hero.mood = 'confused'; fails++;
          state = 'lose'; stateT = 0;
          PK.sfx.fail(); PK.shake(8); PK.setHook(FAIL_MSG[k] || 'Not like that!');
          PK.floatText('HA HA HA!', hero.x + 30, hero.y - 190, '#ffd43b', 40);
          PK.track('fail', { level: level + 1, item: k, attempt: fails });
        }
      }
    } else if (state === 'after') {
      if (stateT > 0.6) {
        hero.mood = 'idle';
        if (rooms.every(function (r) { return !r.alive; })) {
          if (level === 0) {
            state = 'levelup'; stateT = 0; hero.mood = 'happy';
            PK.sfx.win(); PK.confetti(380, 300, 70); PK.setHook('Looking good! Level 2!');
            PK.track('level_complete', { level: 1 });
          } else {
            state = 'win'; stateT = 0; hero.mood = 'happy'; hero.shades = true;
            PK.sfx.win(); PK.confetti(hero.x, hero.y - 120, 140); PK.setHook('Ready for Earth! 100% style');
            PK.track('win', { attempts: fails + 1 });
          }
        } else { state = 'idle'; idleT = 0; }
      }
    } else if (state === 'levelup') {
      if (stateT > 1.4) startLevel(1);
    } else if (state === 'win') {
      if (Math.random() < dt * 2.5) { flash = 1; PK.sfx.click(); }
      if (Math.random() < dt * 3) PK.confetti(PK.rand(260, 500), 220, 16, 0.5);
      if (stateT > 2 && stateT - dt <= 2) PK.endCard({ win: true });
    } else if (state === 'lose') {
      if (stateT > 1.6 && stateT - dt <= 1.6) {
        if (fails >= 2) PK.endCard({ win: false, sub: 'He still has a LOT to learn. Help him in the full game!' });
        else PK.showRetry('Try again!', function () { hero.worn = JSON.parse(JSON.stringify(levelWorn)); startLevel(level); });
      }
    }
  }

  // ---------- art: clothing items (icon versions, centred at 0,0, ~70px) ----------
  function drawItem(c, k, x, y, s, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || 0); c.scale(s, s);
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (k === 'underpants') {
      c.fillStyle = '#f8f9fa'; c.strokeStyle = '#adb5bd'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-30, -16); c.lineTo(30, -16); c.lineTo(26, 6); c.quadraticCurveTo(10, 4, 4, 18); c.lineTo(-4, 18); c.quadraticCurveTo(-10, 4, -26, 6); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#e64980'; [[-14, -6], [8, -8], [16, 2], [-4, 4]].forEach(function (h) { c.beginPath(); c.arc(h[0] - 2, h[1], 3, 0, 6.3); c.arc(h[0] + 2, h[1], 3, 0, 6.3); c.moveTo(h[0] - 5, h[1] + 1); c.lineTo(h[0], h[1] + 6); c.lineTo(h[0] + 5, h[1] + 1); c.fill(); });
      c.fillStyle = '#dee2e6'; c.fillRect(-30, -16, 60, 5);
    } else if (k === 'pants') {
      c.fillStyle = '#1c7ed6';
      c.beginPath(); c.moveTo(-24, -32); c.lineTo(24, -32); c.lineTo(28, 32); c.lineTo(8, 32); c.lineTo(0, -6); c.lineTo(-8, 32); c.lineTo(-28, 32); c.closePath(); c.fill();
      c.fillStyle = '#1864ab'; c.fillRect(-24, -32, 48, 8);
      c.strokeStyle = '#74c0fc'; c.lineWidth = 2; c.beginPath(); c.moveTo(-16, -20); c.lineTo(-18, 28); c.moveTo(16, -20); c.lineTo(18, 28); c.stroke();
    } else if (k === 'belt') {
      c.fillStyle = '#8d5524'; PK.rrect(c, -36, -7, 72, 14, 5); c.fill();
      c.fillStyle = '#ffd43b'; PK.rrect(c, -12, -12, 24, 24, 5); c.fill();
      c.fillStyle = '#8d5524'; PK.rrect(c, -6, -6, 12, 12, 3); c.fill();
      c.fillStyle = '#5c3d1e'; for (var h = 0; h < 3; h++) { c.beginPath(); c.arc(20 + h * 6, 0, 1.8, 0, 6.3); c.fill(); }
    } else if (k === 'socks') {
      c.fillStyle = '#fff';
      c.beginPath(); c.moveTo(-10, -30); c.lineTo(10, -30); c.lineTo(10, 10); c.lineTo(26, 14); c.quadraticCurveTo(34, 26, 22, 30); c.lineTo(-6, 28); c.quadraticCurveTo(-12, 24, -10, 14); c.closePath(); c.fill();
      c.fillStyle = '#e03131'; for (var st = 0; st < 4; st++) c.fillRect(-10, -26 + st * 10, 20, 5);
      c.fillStyle = '#e03131'; c.beginPath(); c.arc(24, 23, 7, 0, 6.3); c.fill();
    } else if (k === 'shoes') {
      c.fillStyle = '#e03131';
      c.beginPath(); c.moveTo(-30, 8); c.lineTo(-28, -14); c.quadraticCurveTo(-10, -18, 0, -6); c.quadraticCurveTo(24, -6, 32, 6); c.lineTo(32, 10); c.closePath(); c.fill();
      c.fillStyle = '#fff'; PK.rrect(c, -32, 6, 66, 9, 4); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-14, -10); c.lineTo(-6, -2); c.moveTo(-10, -12); c.lineTo(-2, -5); c.stroke();
    } else if (k === 'shirt') {
      c.fillStyle = '#f8f9fa'; c.strokeStyle = '#ced4da'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-14, -30); c.lineTo(-36, -18); c.lineTo(-28, 0); c.lineTo(-20, -6); c.lineTo(-20, 30); c.lineTo(20, 30); c.lineTo(20, -6); c.lineTo(28, 0); c.lineTo(36, -18); c.lineTo(14, -30); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#dee2e6'; c.beginPath(); c.moveTo(-14, -30); c.lineTo(0, -16); c.lineTo(14, -30); c.lineTo(6, -30); c.lineTo(0, -24); c.lineTo(-6, -30); c.fill();
      c.fillStyle = '#868e96'; for (var b = 0; b < 3; b++) { c.beginPath(); c.arc(0, -8 + b * 12, 2, 0, 6.3); c.fill(); }
    } else if (k === 'tie') {
      c.fillStyle = '#c92a2a'; PK.rrect(c, -7, -32, 14, 10, 3); c.fill();
      c.fillStyle = '#e03131'; c.beginPath(); c.moveTo(-6, -22); c.lineTo(6, -22); c.lineTo(12, 22); c.lineTo(0, 34); c.lineTo(-12, 22); c.closePath(); c.fill();
      c.strokeStyle = '#ffa8a8'; c.lineWidth = 3; c.beginPath(); c.moveTo(-8, -4); c.lineTo(8, -12); c.moveTo(-10, 12); c.lineTo(10, 2); c.stroke();
    } else if (k === 'jacket') {
      c.fillStyle = '#7048e8';
      c.beginPath(); c.moveTo(-16, -32); c.lineTo(-38, -20); c.lineTo(-34, 32); c.lineTo(-4, 32); c.lineTo(-4, -4); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(16, -32); c.lineTo(38, -20); c.lineTo(34, 32); c.lineTo(4, 32); c.lineTo(4, -4); c.closePath(); c.fill();
      c.fillStyle = '#5f3dc4'; c.beginPath(); c.moveTo(-16, -32); c.lineTo(-4, -4); c.lineTo(-14, -8); c.closePath(); c.fill(); c.beginPath(); c.moveTo(16, -32); c.lineTo(4, -4); c.lineTo(14, -8); c.closePath(); c.fill();
      c.fillStyle = '#ffd43b'; c.beginPath(); c.arc(-8, 10, 2.5, 0, 6.3); c.arc(-8, 20, 2.5, 0, 6.3); c.fill();
      c.fillStyle = '#ff8787'; c.beginPath(); c.moveTo(-30, -12); c.lineTo(-22, -16); c.lineTo(-24, -8); c.fill();
    }
    c.restore();
  }

  // ---------- art: the alien, wearing whatever it has on ----------
  function drawAlien(c, x, feet, h, sc) {
    var w = h.worn, mood = h.mood, t = h.t;
    c.save(); c.translate(x, feet); c.scale(sc, sc);
    var bob = mood === 'happy' ? -Math.abs(Math.sin(t * 9)) * 14 : Math.sin(t * 2.4) * 2;
    c.translate(0, bob);
    c.lineCap = 'round'; c.lineJoin = 'round';
    var skin = '#69db7c', skinDark = '#40c057';
    // legs
    c.strokeStyle = skin; c.lineWidth = 16;
    c.beginPath(); c.moveTo(-14, -48); c.lineTo(-16, -8); c.moveTo(14, -48); c.lineTo(16, -8); c.stroke();
    c.fillStyle = skinDark; c.beginPath(); c.ellipse(-20, -5, 14, 7, 0, 0, 6.3); c.ellipse(20, -5, 14, 7, 0, 0, 6.3); c.fill();
    if (w.socks) {
      c.strokeStyle = '#fff'; c.lineWidth = 17; c.beginPath(); c.moveTo(-15, -24); c.lineTo(-16, -6); c.moveTo(15, -24); c.lineTo(16, -6); c.stroke();
      c.strokeStyle = '#e03131'; c.lineWidth = 17; c.setLineDash([4, 5]); c.beginPath(); c.moveTo(-15, -24); c.lineTo(-16, -6); c.moveTo(15, -24); c.lineTo(16, -6); c.stroke(); c.setLineDash([]);
    }
    if (w.shoes) {
      c.fillStyle = '#e03131'; PK.rrect(c, -36, -14, 30, 14, 7); c.fill(); PK.rrect(c, 6, -14, 30, 14, 7); c.fill();
      c.fillStyle = '#fff'; PK.rrect(c, -37, -4, 32, 6, 3); c.fill(); PK.rrect(c, 5, -4, 32, 6, 3); c.fill();
    }
    if (w.underpants) {
      c.fillStyle = '#f8f9fa'; PK.rrect(c, -30, -62, 60, 22, 8); c.fill();
      c.fillStyle = '#e64980'; c.beginPath(); c.arc(-12, -50, 3, 0, 6.3); c.arc(8, -54, 3, 0, 6.3); c.arc(16, -46, 3, 0, 6.3); c.fill();
    }
    if (w.pants) {
      c.strokeStyle = '#1c7ed6'; c.lineWidth = 20; c.beginPath(); c.moveTo(-14, -52); c.lineTo(-16, w.shoes ? -16 : -20); c.moveTo(14, -52); c.lineTo(16, w.shoes ? -16 : -20); c.stroke();
      c.fillStyle = '#1c7ed6'; PK.rrect(c, -30, -64, 60, 20, 6); c.fill();
    }
    if (w.belt) {
      c.fillStyle = '#8d5524'; c.fillRect(-31, -64, 62, 8);
      c.fillStyle = '#ffd43b'; PK.rrect(c, -7, -66, 14, 12, 3); c.fill();
    }
    // torso
    c.fillStyle = skin; PK.rrect(c, -30, -112, 60, 58, 22); c.fill();
    if (w.shirt) {
      c.fillStyle = '#f8f9fa'; PK.rrect(c, -32, -114, 64, 56, 18); c.fill();
      c.fillStyle = '#dee2e6'; c.beginPath(); c.moveTo(-12, -114); c.lineTo(0, -102); c.lineTo(12, -114); c.fill();
    }
    if (w.tie) {
      c.fillStyle = '#c92a2a'; PK.rrect(c, -5, -108, 10, 7, 2); c.fill();
      c.fillStyle = '#e03131'; c.beginPath(); c.moveTo(-5, -101); c.lineTo(5, -101); c.lineTo(9, -72); c.lineTo(0, -64); c.lineTo(-9, -72); c.closePath(); c.fill();
    }
    if (w.jacket) {
      c.fillStyle = '#7048e8';
      c.beginPath(); c.moveTo(-34, -112); c.lineTo(-12, -112); c.lineTo(-6, -84); c.lineTo(-14, -56); c.lineTo(-34, -56); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(34, -112); c.lineTo(12, -112); c.lineTo(6, -84); c.lineTo(14, -56); c.lineTo(34, -56); c.closePath(); c.fill();
      c.fillStyle = '#ff8787'; c.beginPath(); c.moveTo(-28, -96); c.lineTo(-20, -100); c.lineTo(-22, -92); c.fill();
    }
    // arms
    var armCol = w.jacket ? '#7048e8' : w.shirt ? '#f8f9fa' : skin;
    c.strokeStyle = armCol; c.lineWidth = 13;
    c.beginPath();
    if (mood === 'happy') { c.moveTo(-28, -100); c.lineTo(-52, -150); c.moveTo(28, -100); c.lineTo(52, -150); }
    else if (mood === 'confused') { c.moveTo(-28, -100); c.lineTo(-50, -130); c.moveTo(28, -100); c.lineTo(50, -130); }
    else { c.moveTo(-28, -100); c.lineTo(-42, -62); c.moveTo(28, -100); c.lineTo(42, -62); }
    c.stroke();
    c.fillStyle = skin;
    var hands = mood === 'happy' ? [[-52, -150], [52, -150]] : mood === 'confused' ? [[-50, -130], [50, -130]] : [[-42, -62], [42, -62]];
    hands.forEach(function (p) { c.beginPath(); c.arc(p[0], p[1], 8, 0, 6.3); c.fill(); });
    // head
    c.strokeStyle = skinDark; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-14, -176); c.quadraticCurveTo(-20, -196, -26, -206); c.moveTo(14, -176); c.quadraticCurveTo(20, -196, 26, -206); c.stroke();
    c.fillStyle = '#f783ac'; c.beginPath(); c.arc(-26, -208, 7, 0, 6.3); c.arc(26, -208, 7, 0, 6.3); c.fill();
    c.fillStyle = skin; c.beginPath(); c.ellipse(0, -148, 42, 34, 0, 0, 6.3); c.fill();
    var blink = (t % 3.2) < 0.12;
    [[-18, -152], [0, -162], [18, -152]].forEach(function (e, i) {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(e[0], e[1], blink ? 2 : 9, 0, 6.3); c.fill();
      if (!blink) {
        var lx = mood === 'confused' ? Math.sin(t * 8 + i) * 3 : 1, ly = mood === 'confused' ? Math.cos(t * 8 + i) * 3 : 0;
        c.fillStyle = '#212529'; c.beginPath(); c.arc(e[0] + lx, e[1] + ly, 4.5, 0, 6.3); c.fill();
      }
    });
    if (h.shades) {
      c.fillStyle = '#212529'; PK.rrect(c, -32, -168, 64, 20, 8); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(-26, -164, 10, 3); c.fillRect(6, -164, 10, 3);
    }
    c.strokeStyle = '#2b8a3e'; c.lineWidth = 3.5; c.beginPath();
    if (mood === 'confused') { c.moveTo(-12, -128); c.quadraticCurveTo(-6, -134, 0, -128); c.quadraticCurveTo(6, -122, 12, -128); }
    else c.arc(0, -134, mood === 'happy' ? 14 : 10, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
    if (h.onHead) drawItem(c, h.onHead, 4, -200, 1.4, 0.3);
    c.restore();
    if (mood === 'confused' && sc > 0.5) {
      for (var q = 0; q < 2; q++) {
        var ph = (t * 1.2 + q * 0.5) % 1;
        PK.text('?', x + (q ? 48 : -48) * sc, feet - 160 * sc - ph * 30, { size: 34, color: '#fff', stroke: '#5f3dc4', alpha: 1 - ph });
      }
    }
  }

  // ---------- scene ----------
  function badge(c, x, y, str, fill) {
    c.save(); c.font = '900 24px ' + PK.FONT;
    var w = Math.max(56, c.measureText(str).width + 24);
    c.fillStyle = 'rgba(0,0,0,0.35)'; PK.rrect(c, x - w / 2, y - 18 + 4, w, 36, 18); c.fill();
    c.fillStyle = fill; PK.rrect(c, x - w / 2, y - 18, w, 36, 18); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 3; PK.rrect(c, x - w / 2, y - 18, w, 36, 18); c.stroke();
    c.restore();
    PK.text(str, x, y + 1, { size: 22, color: '#fff', stroke: 'rgba(0,0,0,.3)', strokeWidth: 4 });
  }

  function drawBackground(c) {
    var v = PK.view, t = PK.time();
    var g = c.createLinearGradient(0, v.top, 0, v.bottom);
    g.addColorStop(0, '#1d1640'); g.addColorStop(0.6, '#5f3dc4'); g.addColorStop(1, '#e599f7');
    c.fillStyle = g; c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
    c.fillStyle = '#fff';
    for (var i = 0; i < 30; i++) { c.globalAlpha = 0.3 + 0.5 * ((Math.sin(t * 2 + i) + 1) / 2); c.beginPath(); c.arc((i * 137) % 600 - 30, (i * 71) % 420 + v.top, 1.6, 0, 6.3); c.fill(); }
    c.globalAlpha = 1;
    // planet
    c.fillStyle = '#ffa8a8'; c.beginPath(); c.arc(70, 200, 30, 0, 6.3); c.fill();
    c.strokeStyle = '#fcc2d7'; c.lineWidth = 5; c.beginPath(); c.ellipse(70, 200, 50, 12, -0.3, 0, 6.3); c.stroke();
    // city skyline
    c.fillStyle = '#3b2a6b';
    [[-40, 640, 70], [30, 600, 60], [90, 660, 50], [140, 620, 60], [200, 680, 40]].forEach(function (b) { c.fillRect(b[0], b[1], b[2], 960 - b[1]); });
    c.fillStyle = 'rgba(255,224,102,0.7)';
    for (var wnd = 0; wnd < 14; wnd++) c.fillRect(-30 + (wnd % 5) * 52 + 6, 640 + Math.floor(wnd / 5) * 40, 8, 12);
    // ledge
    c.fillStyle = '#495057'; PK.rrect(c, 20, 880, 200, 90, 14); c.fill();
    c.fillStyle = '#868e96'; PK.rrect(c, 14, 874, 212, 16, 8); c.fill();
    // UFO hovering over the start ledge
    var ux = 120, uy = 650 + Math.sin(t * 2) * 6;
    c.fillStyle = 'rgba(178,242,187,0.18)';
    c.beginPath(); c.moveTo(ux - 26, uy + 12); c.lineTo(ux + 26, uy + 12); c.lineTo(ux + 70, 880); c.lineTo(ux - 70, 880); c.closePath(); c.fill();
    c.fillStyle = '#a5d8ff'; c.beginPath(); c.arc(ux, uy - 6, 24, Math.PI, 0); c.fill();
    c.fillStyle = '#adb5bd'; c.beginPath(); c.ellipse(ux, uy + 4, 64, 16, 0, 0, 6.3); c.fill();
    c.fillStyle = '#868e96'; c.beginPath(); c.ellipse(ux, uy + 8, 64, 10, 0, 0, Math.PI); c.fill();
    for (var l = 0; l < 5; l++) { c.fillStyle = (Math.floor(t * 4) + l) % 2 ? '#ffd43b' : '#ff8787'; c.beginPath(); c.arc(ux - 44 + l * 22, uy + 6, 4, 0, 6.3); c.fill(); }
  }

  function drawTower(c) {
    var off = (1 - PK.ease.outCubic(towerIn)) * 420;
    var L = LEVELS[level], n = rooms.length, top = TOWER_BOTTOM - n * L.roomH;
    c.save(); c.translate(off, 0);
    // sign
    c.fillStyle = '#212529'; PK.rrect(c, TX - 4, top - 62, TW + 8, 54, 14); c.fill();
    var neon = 0.75 + 0.25 * Math.sin(PK.time() * 6);
    PK.text('EARTH MALL', TX + TW / 2, top - 34, { size: 30, color: 'rgba(255,146,240,' + neon + ')', stroke: '#862e9c', strokeWidth: 4 });
    c.fillStyle = '#dee2e6'; PK.rrect(c, TX - 12, top - 8, TW + 24, n * L.roomH + 24, 10); c.fill();
    for (var i = 0; i < n; i++) {
      var rr = roomRect(i), r = rooms[i];
      c.fillStyle = '#fff0f6'; PK.rrect(c, rr.x + 6, rr.y + 8, rr.w - 12, rr.h - 14, 12); c.fill();
      // clothes rail
      c.strokeStyle = '#ced4da'; c.lineWidth = 4; c.beginPath(); c.moveTo(rr.x + 20, rr.y + 26); c.lineTo(rr.x + rr.w - 20, rr.y + 26); c.stroke();
      for (var hh = 0; hh < 5; hh++) { c.strokeStyle = ['#ffc9c9', '#a5d8ff', '#b2f2bb', '#ffec99', '#d0bfff'][hh]; c.lineWidth = 8; c.beginPath(); c.moveTo(rr.x + 34 + hh * 14, rr.y + 30); c.lineTo(rr.x + 34 + hh * 14, rr.y + 52); c.stroke(); }
      c.fillStyle = '#adb5bd'; c.fillRect(rr.x - 12, rr.floor - 8, rr.w + 24, 10);
      if (r.fade < 1) {
        var ex = rr.x + rr.w - 90, ey = rr.floor - 8, sc = (L.roomH < 150 ? 0.95 : 1.15) * (1 - r.fade * 0.6);
        c.save(); c.globalAlpha = 1 - r.fade;
        c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(ex, ey - 4, 40, 9, 0, 0, 6.3); c.fill();
        c.fillStyle = '#fcc2d7'; PK.rrect(c, ex - 30, ey - 14, 60, 12, 5); c.fill();
        drawItem(c, r.k, ex, ey - 54 + Math.sin(PK.time() * 3 + i) * 3, sc, 0);
        c.restore();
        if (r.alive) badge(c, rr.x + rr.w - 60, rr.y + 30, NAME[r.k], '#f08c00');
      }
    }
    c.restore();
  }

  function draw(c) {
    drawBackground(c);
    drawTower(c);
    // teleport beam
    if (state === 'beam') {
      var bx = stateT < 0.25 ? hero.from.x : hero.to.x, by = stateT < 0.25 ? hero.from.y : hero.to.y;
      var a = stateT < 0.25 ? stateT / 0.25 : 1 - (stateT - 0.25) / 0.3;
      c.fillStyle = 'rgba(140,233,154,' + Math.max(0, a) * 0.55 + ')';
      c.fillRect(bx - 34, by - 150, 68, 150);
    }
    drawAlien(c, hero.x, hero.y, hero, ALIEN_SCALE * Math.max(0.01, hero.sc));
    if (state !== 'beam' && state !== 'lose') badge(c, hero.x, hero.y - 150, 'STYLE ' + Math.round(wornCount() / ALL_ITEMS * 100) + '%', '#2fb84f');
    for (var i = 0; i < sparks.length; i++) {
      var s = sparks[i]; c.fillStyle = 'rgba(255,236,153,' + s.life / 0.7 + ')';
      c.beginPath(); c.arc(s.x, s.y, 4, 0, 6.3); c.fill();
    }
    if (state === 'levelup' || (state === 'intro' && level === 1)) {
      var al = state === 'levelup' ? Math.min(1, stateT * 3) : 1 - towerIn;
      PK.text('LEVEL 2', 270, 470, { size: 72, color: '#ffe066', stroke: '#862e9c', strokeWidth: 10, alpha: al });
    }
    if (flash > 0) {
      c.fillStyle = 'rgba(255,255,255,' + flash * 0.5 + ')';
      c.fillRect(PK.view.left, PK.view.top, PK.view.right - PK.view.left, PK.view.bottom - PK.view.top);
    }
  }

  function drawIcon(c, s) {
    var g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#5f3dc4'); g.addColorStop(1, '#e599f7');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    var k = s / 240; c.save(); c.scale(k, k);
    var h = { worn: { underpants: 1, pants: 1, belt: 1, socks: 1, shoes: 1, shirt: 1, tie: 1, jacket: 1 }, mood: 'happy', t: 0.05, onHead: null, shades: true };
    drawAlien(c, 120, 226, h, 0.95);
    c.restore();
  }

  window.__alien = {
    state: function () { return state; }, level: function () { return level; }, worn: function () { return Object.keys(hero.worn); },
    room: function (k) { for (var i = 0; i < rooms.length; i++) if (rooms[i].k === k && rooms[i].alive) { var r = roomRect(i); return { x: r.x + r.w / 2, y: r.floor - r.h / 2 }; } return null; }
  };
  PK.run({ init: init, update: update, draw: draw, onDown: onDown, drawIcon: drawIcon });
})();
