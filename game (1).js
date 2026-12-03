/*
 * POWER CLIMB — "beat weaker, grow stronger" number puzzle.
 * Inspired by Fishdom's eat-smaller-fish-to-grow ads. All-original art.
 *
 * Tap a room in the tower. If your power is higher than the monster's,
 * you win and absorb its power. Gems add, potions multiply. If the monster
 * is stronger, you lose. Level 1 teaches the rule. Level 2 is the real
 * puzzle: grabbing the shiny x2 potion first looks smart but leaves you
 * too weak for the dragon. (Winning order: skeleton, gem, potion, troll, dragon.)
 */
(function () {
  'use strict';
  var PK = window.PK;

  var LEDGE = { x1: 20, x2: 220, y: 880 };
  var HERO_HOME = { x: 125, y: 880 };
  var TX = 248, TW = 268, TOWER_BOTTOM = 880;
  var HERO_SCALE = 0.56;

  var LEVELS = [
    { power: 10, roomH: 168, hook: 'Only fight weaker monsters!', rooms: [
      { k: 'bat', v: 14 }, { k: 'slime', v: 6 }, { k: 'golem', v: 25 }
    ], plan: ['slime', 'bat', 'golem'] },
    { power: 55, roomH: 132, hook: 'Choose the order wisely!', rooms: [
      { k: 'potion', v: 2 }, { k: 'skeleton', v: 40 }, { k: 'troll', v: 120 }, { k: 'gem', v: 20 }, { k: 'dragon', v: 300 }
    ], plan: ['skeleton', 'gem', 'potion', 'troll', 'dragon'] }
  ];

  var level, rooms, hero, state, stateT, fails, idleT, target, levelPower, towerIn, sparks;

  function isItem(k) { return k === 'gem' || k === 'potion'; }
  function roomRect(i) {
    var h = LEVELS[level].roomH;
    return { x: TX, y: TOWER_BOTTOM - (i + 1) * h, w: TW, h: h, floor: TOWER_BOTTOM - i * h };
  }

  // ---------- flow ----------
  function startLevel(n, keepPower) {
    level = n;
    var L = LEVELS[n];
    rooms = L.rooms.map(function (r, i) { return { k: r.k, v: r.v, i: i, alive: true, fade: 0, hit: 0 }; });
    levelPower = keepPower != null ? keepPower : L.power;
    hero.power = levelPower; hero.shown = levelPower;
    hero.x = HERO_HOME.x; hero.y = HERO_HOME.y; hero.mood = 'idle'; hero.room = -1; hero.face = 1;
    state = 'intro'; stateT = 0; idleT = 0; towerIn = 0; target = null;
    PK.setHook(L.hook);
  }

  function init() {
    if (fails == null) fails = 0;
    hero = { power: 10, shown: 10, x: HERO_HOME.x, y: HERO_HOME.y, mood: 'idle', t: 0, room: -1, face: 1 };
    sparks = [];
    startLevel(0);
  }

  function hint() {
    var plan = LEVELS[level].plan;
    for (var p = 0; p < plan.length; p++) {
      for (var i = 0; i < rooms.length; i++) {
        if (rooms[i].alive && rooms[i].k === plan[p]) {
          var rr = roomRect(i);
          PK.showHand(rr.x + rr.w - 70, rr.floor - rr.h * 0.45, 'tap');
          return;
        }
      }
    }
  }

  function onDown(x, y) {
    if (state !== 'idle') return;
    for (var i = 0; i < rooms.length; i++) {
      var r = rooms[i], rr = roomRect(i);
      if (!r.alive) continue;
      if (x >= rr.x - 10 && x <= rr.x + rr.w + 10 && y >= rr.y && y <= rr.floor + 10) {
        target = r; state = 'jump'; stateT = 0; idleT = 0;
        hero.from = { x: hero.x, y: hero.y };
        hero.to = { x: rr.x + 58, y: rr.floor - 8 };
        PK.hideHand(); PK.sfx.whoosh();
        PK.track('interaction', { level: level + 1, pick: r.k });
        return;
      }
    }
  }

  function resolve() {
    var r = target, before = hero.power;
    if (r.k === 'gem') hero.power += r.v;
    else if (r.k === 'potion') hero.power *= r.v;
    else if (hero.power > r.v) hero.power += r.v;
    else return false;
    r.alive = false;
    PK.floatText(r.k === 'potion' ? 'x' + r.v + '!' : '+' + (hero.power - before), hero.x + 60, hero.y - 90, r.k === 'potion' ? '#ff8fe0' : '#7dff8a', 44);
    PK.sfx.coin();
    for (var s = 0; s < 14; s++) sparks.push({ x: hero.x + 110, y: hero.y - 40, vx: PK.rand(-260, 120), vy: PK.rand(-320, 40), life: 0.6 });
    return true;
  }

  function update(dt) {
    stateT += dt; hero.t += dt; idleT += dt;
    hero.shown += (hero.power - hero.shown) * Math.min(1, dt * 8);
    if (Math.abs(hero.power - hero.shown) < 0.5) hero.shown = hero.power;
    towerIn = Math.min(1, towerIn + dt * 2.5);
    for (var i = 0; i < rooms.length; i++) {
      var r = rooms[i];
      if (!r.alive) r.fade = Math.min(1, r.fade + dt * 3);
      if (r.hit > 0) r.hit = Math.max(0, r.hit - dt);
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i]; s.life -= dt; s.vy += 800 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    if (state === 'intro') {
      if (towerIn >= 1) { state = 'idle'; idleT = 0; if (level === 0) hint(); }
    } else if (state === 'idle') {
      if (idleT > 4.5) { hint(); idleT = -100; }
    } else if (state === 'jump') {
      var k = Math.min(1, stateT / 0.5), e = PK.ease.inOut(k);
      hero.x = PK.lerp(hero.from.x, hero.to.x, e);
      hero.y = PK.lerp(hero.from.y, hero.to.y, e) - Math.sin(k * Math.PI) * 120;
      if (k >= 1) {
        state = isItem(target.k) ? 'collect' : 'fight'; stateT = 0;
        if (state === 'fight') PK.sfx.click();
      }
    } else if (state === 'collect') {
      if (stateT > 0.25) { resolve(); state = 'after'; stateT = 0; }
    } else if (state === 'fight') {
      if (Math.floor(stateT * 8) !== Math.floor((stateT - dt) * 8)) { PK.sfx.pop(Math.floor(stateT * 8)); target.hit = 0.12; PK.shake(3); }
      if (stateT > 0.7) {
        if (resolve()) { state = 'after'; stateT = 0; hero.mood = 'happy'; }
        else {
          state = 'lose'; stateT = 0; fails++; hero.mood = 'ko';
          PK.sfx.fail(); PK.shake(12); PK.setHook(level === 1 && hero.power >= 110 && hero.power < 300 && target.k === 'dragon' ? 'Not strong enough!' : 'Too strong!');
          PK.track('fail', { level: level + 1, against: target.k, power: hero.power, needed: target.v + 1 });
        }
      }
    } else if (state === 'after') {
      if (stateT > 0.55) {
        hero.mood = 'idle';
        var left = rooms.filter(function (rm) { return rm.alive && !isItem(rm.k); }).length;
        var bossDead = !rooms.some(function (rm) { return rm.alive && (rm.k === 'golem' || rm.k === 'dragon'); });
        if (bossDead || left === 0) {
          if (level === 0) {
            state = 'levelup'; stateT = 0; hero.mood = 'happy';
            PK.sfx.win(); PK.confetti(380, 300, 70); PK.setHook('Level 2!');
            PK.track('level_complete', { level: 1, power: hero.power });
          } else {
            state = 'win'; stateT = 0; hero.mood = 'happy';
            PK.sfx.win(); PK.confetti(380, 260, 140); PK.setHook('Victory! ' + hero.power + ' power!');
            PK.track('win', { power: hero.power, attempts: fails + 1 });
          }
        } else { state = 'idle'; idleT = 0; }
      }
    } else if (state === 'levelup') {
      if (stateT > 1.4) startLevel(1, hero.power);
    } else if (state === 'win') {
      if (Math.random() < dt * 3) PK.confetti(PK.rand(260, 500), 220, 16, 0.5);
      if (stateT > 1.9 && stateT - dt <= 1.9) PK.endCard({ win: true });
    } else if (state === 'lose') {
      if (stateT > 1.4 && stateT - dt <= 1.4) {
        if (fails >= 2) PK.endCard({ win: false, sub: 'So close! Can you reach the top?' });
        else PK.showRetry('Try again!', function () { startLevel(level, levelPower); });
      }
    }
  }

  // ---------- art ----------
  function badge(c, x, y, str, kind) {
    c.save();
    c.font = '900 30px ' + PK.FONT;
    var w = Math.max(56, c.measureText(str).width + 26);
    var fill = kind === 'hero' ? '#2fb84f' : kind === 'danger' ? '#e03131' : kind === 'item' ? '#f59f00' : '#4c6ef5';
    c.fillStyle = 'rgba(0,0,0,0.35)'; PK.rrect(c, x - w / 2, y - 20 + 4, w, 40, 20); c.fill();
    c.fillStyle = fill; PK.rrect(c, x - w / 2, y - 20, w, 40, 20); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 3; PK.rrect(c, x - w / 2, y - 20, w, 40, 20); c.stroke();
    c.restore();
    PK.text(str, x, y + 1, { size: 28, color: '#fff', stroke: 'rgba(0,0,0,.35)', strokeWidth: 4 });
  }

  function drawHero(c, x, feet, mood, t, sc, face) {
    c.save(); c.translate(x, feet); c.scale(sc * (face || 1), sc);
    var bob = mood === 'happy' ? -Math.abs(Math.sin(t * 9)) * 16 : Math.sin(t * 2.5) * 2;
    if (mood === 'ko') { c.rotate(-1.2); c.translate(40, 20); bob = 0; }
    var skin = '#f5c194', shirt = '#1fb5a3', pants = '#6d4c33';
    c.translate(0, bob);
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = pants; c.lineWidth = 16;
    c.beginPath(); c.moveTo(-14, -44); c.lineTo(-16, -6); c.moveTo(14, -44); c.lineTo(16, -6); c.stroke();
    c.fillStyle = '#3a2416'; PK.rrect(c, -30, -10, 26, 12, 6); c.fill(); PK.rrect(c, 4, -10, 26, 12, 6); c.fill();
    // sword arm
    c.strokeStyle = skin; c.lineWidth = 13;
    c.beginPath();
    if (mood === 'happy') { c.moveTo(-30, -96); c.lineTo(-54, -150); c.moveTo(30, -96); c.lineTo(54, -150); }
    else { c.moveTo(-30, -96); c.lineTo(-44, -60); c.moveTo(30, -96); c.lineTo(52, -80); }
    c.stroke();
    if (mood !== 'ko') {
      var sx = mood === 'happy' ? 54 : 52, sy = mood === 'happy' ? -150 : -80;
      c.save(); c.translate(sx, sy); c.rotate(mood === 'happy' ? -0.2 : -0.9);
      c.fillStyle = '#7a4f27'; PK.rrect(c, -5, -4, 10, 22, 4); c.fill();
      c.fillStyle = '#ffd23f'; PK.rrect(c, -14, -8, 28, 8, 4); c.fill();
      c.fillStyle = '#dfe6ee'; c.beginPath(); c.moveTo(-6, -8); c.lineTo(-6, -64); c.lineTo(0, -74); c.lineTo(6, -64); c.lineTo(6, -8); c.fill();
      c.fillStyle = '#ffffff'; c.fillRect(-2, -62, 3, 52);
      c.restore();
    }
    c.fillStyle = shirt; PK.rrect(c, -34, -110, 68, 70, 22); c.fill();
    c.fillStyle = '#7a5232'; c.fillRect(-34, -56, 68, 9);
    c.fillStyle = '#ffd23f'; c.fillRect(-6, -57, 12, 11);
    c.fillStyle = skin; c.beginPath(); c.arc(0, -142, 34, 0, 6.3); c.fill();
    c.fillStyle = '#c8945a';
    c.beginPath(); c.ellipse(0, -164, 50, 11, 0, 0, 6.3); c.fill();
    PK.rrect(c, -28, -198, 56, 36, 14); c.fill();
    c.fillStyle = '#7a4f27'; c.fillRect(-28, -174, 56, 7);
    c.strokeStyle = '#3a2416';
    if (mood === 'ko') {
      c.lineWidth = 4;
      [[-12, -142], [12, -142]].forEach(function (e) {
        c.beginPath(); c.moveTo(e[0] - 6, e[1] - 6); c.lineTo(e[0] + 6, e[1] + 6); c.moveTo(e[0] + 6, e[1] - 6); c.lineTo(e[0] - 6, e[1] + 6); c.stroke();
      });
      c.beginPath(); c.arc(0, -116, 8, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    } else if (mood === 'happy') {
      c.lineWidth = 4;
      c.beginPath(); c.arc(-12, -140, 6, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      c.beginPath(); c.arc(12, -140, 6, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      c.fillStyle = '#8a2b1f'; c.beginPath(); c.arc(0, -128, 12, 0, Math.PI); c.fill();
    } else {
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-12, -144, 8, 10, 0, 0, 6.3); c.ellipse(12, -144, 8, 10, 0, 0, 6.3); c.fill();
      c.fillStyle = '#2a1a10'; c.beginPath(); c.arc(-10, -144, 4.5, 0, 6.3); c.arc(14, -144, 4.5, 0, 6.3); c.fill();
      c.lineWidth = 3.5; c.beginPath(); c.arc(0, -126, 9, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      c.lineWidth = 3; c.beginPath(); c.moveTo(-20, -160); c.lineTo(-6, -158); c.moveTo(20, -160); c.lineTo(6, -158); c.stroke();
    }
    if (mood === 'ko') {
      for (var k = 0; k < 3; k++) {
        var a = t * 4 + k * 2.1;
        PK.text('★', Math.cos(a) * 30, -200 + Math.sin(a) * 10, { size: 22, color: '#ffd43b' });
      }
    }
    c.restore();
  }

  // monsters face left (toward the hero); origin = feet centre
  function drawThing(c, k, x, y, t, s, hit) {
    c.save(); c.translate(x + (hit ? PK.rand(-4, 4) : 0), y); c.scale(s, s);
    if (hit) c.globalAlpha *= 0.85;
    var b = Math.sin(t * 3);
    if (k === 'slime') {
      var sq = 1 + Math.sin(t * 5) * 0.06;
      c.scale(1 / sq, sq);
      c.fillStyle = '#2f9e44'; c.beginPath(); c.moveTo(-40, 0); c.quadraticCurveTo(-44, -56, 0, -58); c.quadraticCurveTo(44, -56, 40, 0); c.closePath(); c.fill();
      c.fillStyle = '#69db7c'; c.beginPath(); c.moveTo(-34, -4); c.quadraticCurveTo(-38, -50, 0, -52); c.quadraticCurveTo(38, -50, 34, -4); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-14, -30, 8, 0, 6.3); c.arc(8, -30, 8, 0, 6.3); c.fill();
      c.fillStyle = '#222'; c.beginPath(); c.arc(-16, -29, 4, 0, 6.3); c.arc(6, -29, 4, 0, 6.3); c.fill();
      c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(18, -44, 6, 3, -0.5, 0, 6.3); c.fill();
    } else if (k === 'bat') {
      c.translate(0, -62 + b * 8);
      var f = Math.sin(t * 14) * 0.5;
      c.fillStyle = '#5f3dc4';
      [-1, 1].forEach(function (d) {
        c.save(); c.scale(d, 1); c.rotate(f * 0.6);
        c.beginPath(); c.moveTo(10, -4); c.lineTo(52, -26); c.lineTo(46, -6); c.lineTo(58, 2); c.lineTo(40, 6); c.lineTo(44, 18); c.lineTo(12, 8); c.fill();
        c.restore();
      });
      c.fillStyle = '#7950f2'; c.beginPath(); c.arc(0, 0, 22, 0, 6.3); c.fill();
      c.beginPath(); c.moveTo(-16, -14); c.lineTo(-12, -34); c.lineTo(-4, -18); c.moveTo(16, -14); c.lineTo(12, -34); c.lineTo(4, -18); c.fill();
      c.fillStyle = '#ffe066'; c.beginPath(); c.arc(-8, -3, 5, 0, 6.3); c.arc(8, -3, 5, 0, 6.3); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-6, 10); c.lineTo(-3, 17); c.lineTo(0, 10); c.moveTo(0, 10); c.lineTo(3, 17); c.lineTo(6, 10); c.fill();
    } else if (k === 'golem') {
      c.fillStyle = '#495057'; PK.rrect(c, -30, -36, 22, 36, 8); c.fill(); PK.rrect(c, 8, -36, 22, 36, 8); c.fill();
      c.fillStyle = '#868e96'; PK.rrect(c, -40, -104, 80, 74, 18); c.fill();
      c.fillStyle = '#adb5bd'; PK.rrect(c, -26, -140, 52, 42, 14); c.fill();
      c.fillStyle = '#868e96'; PK.rrect(c, -62, -100 + b * 3, 24, 56, 10); c.fill(); PK.rrect(c, 38, -100 - b * 3, 24, 56, 10); c.fill();
      c.fillStyle = '#ff922b'; c.beginPath(); c.arc(-10, -122, 5, 0, 6.3); c.arc(10, -122, 5, 0, 6.3); c.fill();
      c.strokeStyle = '#5c636a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-20, -80); c.lineTo(-6, -66); c.lineTo(-14, -50); c.moveTo(18, -90); c.lineTo(8, -74); c.stroke();
    } else if (k === 'skeleton') {
      c.strokeStyle = '#f1f3f5'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-10, -44); c.lineTo(-14, -2); c.moveTo(10, -44); c.lineTo(14, -2);
      c.moveTo(0, -96); c.lineTo(0, -46); c.moveTo(-18, -84); c.lineTo(18, -84); c.moveTo(-15, -72); c.lineTo(15, -72); c.moveTo(-12, -60); c.lineTo(12, -60);
      c.moveTo(-18, -88); c.lineTo(-34, -56 + b * 4); c.moveTo(18, -88); c.lineTo(34, -60 - b * 4); c.stroke();
      c.fillStyle = '#f1f3f5'; c.beginPath(); c.arc(0, -118, 24, 0, 6.3); c.fill(); PK.rrect(c, -12, -102, 24, 14, 4); c.fill();
      c.fillStyle = '#212529'; c.beginPath(); c.arc(-9, -120, 6.5, 0, 6.3); c.arc(9, -120, 6.5, 0, 6.3); c.fill();
      c.fillStyle = '#ff6b6b'; c.beginPath(); c.arc(-9, -120, 2.5, 0, 6.3); c.arc(9, -120, 2.5, 0, 6.3); c.fill();
    } else if (k === 'troll') {
      c.fillStyle = '#5c7a2a'; PK.rrect(c, -34, -40, 26, 40, 10); c.fill(); PK.rrect(c, 8, -40, 26, 40, 10); c.fill();
      c.fillStyle = '#7c9a3a'; c.beginPath(); c.ellipse(0, -80, 52, 50, 0, 0, 6.3); c.fill();
      c.fillStyle = '#8d6e63'; c.fillRect(-52, -66, 104, 18);
      c.fillStyle = '#94b447'; c.beginPath(); c.arc(-4, -138, 28, 0, 6.3); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-20, -124); c.lineTo(-16, -138); c.lineTo(-12, -124); c.moveTo(6, -124); c.lineTo(10, -138); c.lineTo(14, -124); c.fill();
      c.fillStyle = '#212529'; c.beginPath(); c.arc(-14, -146, 4, 0, 6.3); c.arc(6, -146, 4, 0, 6.3); c.fill();
      c.save(); c.translate(-50, -90); c.rotate(-0.6 + b * 0.15);
      c.fillStyle = '#6d4c33'; PK.rrect(c, -8, -70, 18, 76, 8); c.fill(); c.beginPath(); c.arc(1, -70, 16, 0, 6.3); c.fill();
      c.restore();
    } else if (k === 'dragon') {
      var wf = Math.sin(t * 4) * 0.25;
      c.fillStyle = '#a61e4d';
      c.save(); c.translate(10, -96); c.rotate(-0.4 + wf);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(70, -70); c.lineTo(66, -20); c.lineTo(90, -30); c.lineTo(70, 10); c.closePath(); c.fill(); c.restore();
      c.fillStyle = '#e03131'; c.beginPath(); c.ellipse(16, -60, 46, 40, 0, 0, 6.3); c.fill();
      c.beginPath(); c.moveTo(56, -40); c.quadraticCurveTo(100, -30, 96, -2); c.lineTo(80, -14); c.quadraticCurveTo(80, -30, 50, -30); c.fill();
      c.fillStyle = '#ffa8a8'; c.beginPath(); c.ellipse(8, -50, 24, 26, 0, 0, 6.3); c.fill();
      c.fillStyle = '#c92a2a'; PK.rrect(c, -10, -24, 18, 24, 6); c.fill(); PK.rrect(c, 22, -24, 18, 24, 6); c.fill();
      c.fillStyle = '#e03131'; c.beginPath(); c.moveTo(-6, -84); c.quadraticCurveTo(-20, -96, -24, -104); c.lineTo(10, -92); c.fill();
      c.beginPath(); c.ellipse(-34, -104, 30, 22, -0.2, 0, 6.3); c.fill();
      c.beginPath(); c.ellipse(-60, -98, 16, 12, -0.1, 0, 6.3); c.fill();
      c.fillStyle = '#ffd43b'; c.beginPath(); c.moveTo(-28, -122); c.lineTo(-18, -142); c.lineTo(-16, -118); c.moveTo(-44, -122); c.lineTo(-40, -144); c.lineTo(-32, -120); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-40, -110, 7, 0, 6.3); c.fill();
      c.fillStyle = '#212529'; c.beginPath(); c.ellipse(-42, -110, 2.5, 5, 0, 0, 6.3); c.fill();
      var fl = (Math.sin(t * 2) + 1) / 2;
      if (fl > 0.6) {
        c.fillStyle = 'rgba(255,146,43,' + (fl - 0.6) * 2.2 + ')';
        c.beginPath(); c.moveTo(-74, -96); c.lineTo(-110, -112); c.lineTo(-104, -94); c.lineTo(-116, -84); c.closePath(); c.fill();
      }
    } else if (k === 'gem') {
      c.translate(0, -50 + b * 6);
      c.fillStyle = '#1c7ed6'; c.beginPath(); c.moveTo(0, -30); c.lineTo(26, -10); c.lineTo(0, 30); c.lineTo(-26, -10); c.closePath(); c.fill();
      c.fillStyle = '#74c0fc'; c.beginPath(); c.moveTo(0, -30); c.lineTo(12, -10); c.lineTo(0, 22); c.lineTo(-12, -10); c.closePath(); c.fill();
      c.fillStyle = '#e7f5ff'; c.beginPath(); c.moveTo(-26, -10); c.lineTo(26, -10); c.lineTo(20, -16); c.lineTo(-20, -16); c.fill();
      var tw = (Math.sin(t * 5) + 1) / 2;
      c.fillStyle = 'rgba(255,255,255,' + tw + ')'; c.beginPath(); c.arc(-14, -20, 3, 0, 6.3); c.fill();
    } else if (k === 'potion') {
      c.translate(0, -44 + b * 5);
      var g = c.createRadialGradient(0, 0, 4, 0, 0, 60);
      g.addColorStop(0, 'rgba(255,120,220,0.5)'); g.addColorStop(1, 'rgba(255,120,220,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 60, 0, 6.3); c.fill();
      c.fillStyle = 'rgba(230,240,255,0.9)'; c.beginPath(); c.arc(0, 6, 26, 0, 6.3); c.fill(); c.fillRect(-9, -32, 18, 20);
      c.fillStyle = '#e64980'; c.beginPath(); c.arc(0, 8, 21, 0.1 * Math.PI, 0.9 * Math.PI); c.closePath(); c.fill();
      c.beginPath(); c.arc(0, 6, 21, 0, Math.PI); c.fill(); c.fillRect(-21, 2, 42, 6);
      c.fillStyle = '#8d6e63'; PK.rrect(c, -11, -42, 22, 12, 4); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(-10, -2, 4, 8, 0.4, 0, 6.3); c.fill();
    }
    c.restore();
  }

  function drawBackground(c) {
    var v = PK.view, t = PK.time();
    var g = c.createLinearGradient(0, v.top, 0, v.bottom);
    g.addColorStop(0, '#3b2a6b'); g.addColorStop(0.55, '#a04f8a'); g.addColorStop(1, '#f4a261');
    c.fillStyle = g; c.fillRect(v.left, v.top, v.right - v.left, v.bottom - v.top);
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (var i = 0; i < 26; i++) { var sx = (i * 137) % 600 - 30, sy = (i * 71) % 380 + v.top; c.globalAlpha = 0.3 + 0.5 * ((Math.sin(t * 2 + i) + 1) / 2); c.beginPath(); c.arc(sx, sy, 1.6, 0, 6.3); c.fill(); }
    c.globalAlpha = 1;
    c.fillStyle = '#ffe8a3'; c.beginPath(); c.arc(90, 200, 34, 0, 6.3); c.fill();
    c.fillStyle = '#5a3d7a';
    c.beginPath(); c.moveTo(v.left, 700); c.lineTo(60, 560); c.lineTo(160, 680); c.lineTo(250, 520); c.lineTo(380, 690); c.lineTo(470, 580); c.lineTo(v.right, 700); c.lineTo(v.right, v.bottom); c.lineTo(v.left, v.bottom); c.fill();
    c.fillStyle = '#3d2a57';
    c.beginPath(); c.moveTo(v.left, 800); c.quadraticCurveTo(150, 720, 300, 800); c.quadraticCurveTo(450, 760, v.right, 790); c.lineTo(v.right, v.bottom); c.lineTo(v.left, v.bottom); c.fill();
    // ledge
    c.fillStyle = '#6d4c33'; PK.rrect(c, LEDGE.x1, LEDGE.y, LEDGE.x2 - LEDGE.x1, 90, 14); c.fill();
    c.fillStyle = '#51cf66'; PK.rrect(c, LEDGE.x1 - 6, LEDGE.y - 6, LEDGE.x2 - LEDGE.x1 + 12, 18, 9); c.fill();
  }

  function drawTower(c) {
    var off = (1 - PK.ease.outCubic(towerIn)) * 420;
    var L = LEVELS[level], n = rooms.length, top = TOWER_BOTTOM - n * L.roomH;
    c.save(); c.translate(off, 0);
    // roof
    c.fillStyle = '#c92a2a';
    c.beginPath(); c.moveTo(TX - 22, top + 2); c.lineTo(TX + TW / 2, top - 86); c.lineTo(TX + TW + 22, top + 2); c.closePath(); c.fill();
    c.fillStyle = '#e03131';
    c.beginPath(); c.moveTo(TX - 8, top); c.lineTo(TX + TW / 2, top - 74); c.lineTo(TX + TW / 2, top); c.closePath(); c.fill();
    c.fillStyle = '#ffd43b'; c.fillRect(TX + TW / 2 - 2, top - 120, 4, 36);
    c.beginPath(); c.moveTo(TX + TW / 2 + 2, top - 120); c.lineTo(TX + TW / 2 + 30, top - 110); c.lineTo(TX + TW / 2 + 2, top - 100); c.fill();
    // walls
    c.fillStyle = '#8d7b68'; PK.rrect(c, TX - 12, top, TW + 24, n * L.roomH + 16, 10); c.fill();
    for (var i = 0; i < n; i++) {
      var rr = roomRect(i), r = rooms[i];
      var dangerous = r.alive && !isItem(r.k) && r.v >= hero.power;
      c.fillStyle = '#3b2f2a'; PK.rrect(c, rr.x + 6, rr.y + 8, rr.w - 12, rr.h - 14, 12); c.fill();
      var lg = c.createLinearGradient(0, rr.y, 0, rr.floor);
      lg.addColorStop(0, dangerous ? 'rgba(255,80,80,0.10)' : 'rgba(255,220,150,0.16)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = lg; PK.rrect(c, rr.x + 6, rr.y + 8, rr.w - 12, rr.h - 14, 12); c.fill();
      c.fillStyle = '#6b5a4a'; c.fillRect(rr.x - 12, rr.floor - 8, rr.w + 24, 10);
      // torch
      var fl = Math.sin(t() * 16 + i) * 2;
      c.fillStyle = '#ffa94d'; c.beginPath(); c.ellipse(rr.x + 24, rr.y + 34, 5, 9 + fl, 0, 0, 6.3); c.fill();
    }
    for (i = 0; i < n; i++) {
      var room = rooms[i], rc = roomRect(i);
      if (room.fade >= 1) continue;
      var ex = rc.x + rc.w - 100, ey = rc.floor - 8;
      var scale = (L.roomH < 150 ? 0.64 : 0.82) * (1 - room.fade * 0.6);
      c.save(); c.globalAlpha = 1 - room.fade;
      drawThing(c, room.k, ex, ey, PK.time() + i, scale, room.hit > 0);
      c.restore();
      if (room.alive) {
        var label = room.k === 'potion' ? 'x' + room.v : room.k === 'gem' ? '+' + room.v : String(room.v);
        var kind = isItem(room.k) ? 'item' : room.v >= hero.power ? 'danger' : 'enemy';
        badge(c, rc.x + rc.w - 44, rc.y + 34, label, kind);
      }
    }
    c.restore();
  }
  function t() { return PK.time(); }

  function draw(c) {
    drawBackground(c);
    drawTower(c);
    drawHero(c, hero.x, hero.y, hero.mood, hero.t, HERO_SCALE, hero.face);
    if (state !== 'lose') badge(c, hero.x, hero.y - 128, String(Math.round(hero.shown)), 'hero');
    for (var i = 0; i < sparks.length; i++) {
      var s = sparks[i]; c.fillStyle = 'rgba(255,230,120,' + s.life / 0.6 + ')';
      c.beginPath(); c.arc(s.x, s.y, 5, 0, 6.3); c.fill();
    }
    if (state === 'fight') {
      var k = (Math.sin(stateT * 40) + 1) / 2;
      PK.text('⚔', hero.x + 70, hero.y - 70, { size: 44 + k * 10, color: '#fff', stroke: 'rgba(0,0,0,.4)' });
    }
    if (state === 'levelup' || (state === 'intro' && level === 1)) {
      var a = state === 'levelup' ? Math.min(1, stateT * 3) : 1 - towerIn;
      PK.text(state === 'levelup' ? 'LEVEL 2' : 'LEVEL 2', 270, 470, { size: 72, color: '#ffe066', stroke: '#7a3d00', strokeWidth: 10, alpha: a });
    }
  }

  function drawIcon(c, s) {
    var g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#5b3c9e'); g.addColorStop(1, '#f08c6b');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    var k = s / 240; c.save(); c.scale(k, k);
    drawThing(c, 'dragon', 170, 220, 1.2, 0.75, false);
    drawHero(c, 74, 226, 'happy', 0.05, 0.62, 1);
    c.restore();
    c.save(); c.scale(k, k);
    c.fillStyle = '#2fb84f'; PK.rrect(c, 34, 30, 80, 40, 20); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 3; PK.rrect(c, 34, 30, 80, 40, 20); c.stroke();
    c.font = '900 28px ' + PK.FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('650', 74, 51);
    c.restore();
  }

  window.__climb = {
    state: function () { return state; }, power: function () { return hero.power; }, level: function () { return level; },
    room: function (key) { for (var i = 0; i < rooms.length; i++) if (rooms[i].k === key && rooms[i].alive) { var r = roomRect(i); return { x: r.x + r.w / 2, y: r.floor - r.h / 2 }; } return null; }
  };
  PK.run({ init: init, update: update, draw: draw, onDown: onDown, drawIcon: drawIcon });
})();
