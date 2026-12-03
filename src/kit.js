/*
 * Playable Kit — shared runtime for HTML5 playable ads.
 * Inlined into every game at build time, so each game ships as ONE html file.
 *
 * Gives each game: a 540x960 logical canvas that scales to any screen,
 * pointer input, a game loop, MRAID / Meta / Google CTA handling,
 * tutorial hand, confetti, floating text, simple synth SFX, retry +
 * end card UI, and event tracking (console + postMessage to parent).
 */
(function () {
  'use strict';

  var CFG = window.PLAYABLE_CONFIG || {};
  var W = 540, H = 960;
  var FONT = '"Trebuchet MS", "Arial Rounded MT Bold", system-ui, sans-serif';
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var stage = document.getElementById('stage');
  var view = { scale: 1, offX: 0, offY: 0, dpr: 1, left: 0, top: 0, right: W, bottom: H };

  var game = null, paused = false, last = 0, time = 0, booted = false, ended = false, interacted = false;
  var shakeAmt = 0;

  // ---------- math helpers ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
  var ease = {
    outBack: function (t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    inOut: function (t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  };

  // ---------- drawing helpers ----------
  function rrect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function text(str, x, y, o) {
    o = o || {};
    ctx.save();
    ctx.font = (o.weight || '900') + ' ' + (o.size || 32) + 'px ' + FONT;
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = o.baseline || 'middle';
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = o.strokeWidth || 6; ctx.strokeStyle = o.stroke; ctx.strokeText(str, x, y); }
    ctx.fillStyle = o.color || '#fff';
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  // ---------- layout ----------
  function resize() {
    var vw = window.innerWidth || W, vh = window.innerHeight || H;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.scale = Math.min(vw / W, vh / H);
    view.offX = (vw - W * view.scale) / 2;
    view.offY = (vh - H * view.scale) / 2;
    canvas.width = Math.round(vw * view.dpr);
    canvas.height = Math.round(vh * view.dpr);
    canvas.style.width = vw + 'px';
    canvas.style.height = vh + 'px';
    view.left = -view.offX / view.scale;
    view.top = -view.offY / view.scale;
    view.right = W + view.offX / view.scale;
    view.bottom = H + view.offY / view.scale;
    stage.style.transform = 'translate(' + view.offX + 'px,' + view.offY + 'px) scale(' + view.scale + ')';
  }

  // ---------- tracking ----------
  function track(ev, data) {
    var payload = { source: 'playable', game: CFG.slug, event: ev, data: data || null, t: Math.round(time * 100) / 100 };
    try { console.log('[playable]', ev, data || ''); } catch (e) {}
    try { if (window.parent && window.parent !== window) window.parent.postMessage(payload, '*'); } catch (e) {}
  }

  // ---------- audio (generated, no files) ----------
  var actx = null, muted = false;
  function unlockAudio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') actx.resume();
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!actx || muted) return;
    try {
      var t0 = actx.currentTime + (delay || 0);
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  var sfx = {
    click: function () { tone(660, 0.07, 'triangle', 0.12); },
    pop: function (i) { tone(520 + (i || 0) * 70, 0.1, 'sine', 0.14, 900 + (i || 0) * 70); },
    whoosh: function () { tone(300, 0.25, 'sawtooth', 0.05, 900); },
    splash: function () { tone(200, 0.3, 'triangle', 0.08, 90); },
    sizzle: function () { tone(1200, 0.18, 'square', 0.03, 300); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.14, null, i * 0.11); }); },
    fail: function () { [392, 330, 262].forEach(function (f, i) { tone(f, 0.3, 'sawtooth', 0.07, f * 0.9, i * 0.16); }); },
    coin: function () { tone(988, 0.06, 'square', 0.05); tone(1318, 0.12, 'square', 0.05, null, 0.06); }
  };

  // ---------- CTA / store ----------
  function storeUrl() {
    var ua = navigator.userAgent || '';
    if (/android/i.test(ua)) return CFG.androidUrl || CFG.fallbackUrl;
    if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && 'ontouchend' in document)) return CFG.iosUrl || CFG.fallbackUrl;
    return CFG.fallbackUrl || CFG.iosUrl || CFG.androidUrl;
  }
  function openStore(source) {
    track('cta_click', { source: source || 'unknown' });
    var url = storeUrl();
    try { if (window.mraid && typeof window.mraid.open === 'function') { window.mraid.open(url); return; } } catch (e) {}
    try { if (window.FbPlayableAd && window.FbPlayableAd.onCTAClick) { window.FbPlayableAd.onCTAClick(); return; } } catch (e) {}
    try { if (window.ExitApi && window.ExitApi.exit) { window.ExitApi.exit(); return; } } catch (e) {}
    try { window.open(url, '_blank'); } catch (e) { location.href = url; }
  }

  // ---------- tutorial hand ----------
  var hand = { visible: false, mode: 'tap', x: 0, y: 0, tx: 0, ty: 0, t: 0 };
  function showHand(x, y, mode, tx, ty) {
    hand.visible = true; hand.mode = mode || 'tap'; hand.x = x; hand.y = y;
    hand.tx = tx == null ? x : tx; hand.ty = ty == null ? y : ty; hand.t = 0;
  }
  function hideHand() { hand.visible = false; }
  function drawHandShape(c, x, y, s) {
    c.save(); c.translate(x, y); c.rotate(-0.4); c.scale(s, s);
    var parts = [[-9, 0, 18, 54, 9], [6, 32, 16, 26, 8], [18, 36, 15, 24, 7], [29, 40, 13, 22, 6], [-12, 42, 54, 46, 16], [-24, 50, 20, 30, 10]];
    c.fillStyle = '#2a2a2a';
    parts.forEach(function (p) { rrect(c, p[0] - 3.5, p[1] - 3.5, p[2] + 7, p[3] + 7, p[4] + 3.5); c.fill(); });
    c.fillStyle = '#fff';
    parts.forEach(function (p) { rrect(c, p[0], p[1], p[2], p[3], p[4]); c.fill(); });
    c.fillStyle = '#3d8bff'; rrect(c, -8, 84, 48, 16, 5); c.fill();
    c.restore();
  }
  function drawHand(c, dt) {
    if (!hand.visible) return;
    hand.t += dt;
    var x = hand.x, y = hand.y, s = 1, ring = -1, alpha = 1;
    if (hand.mode === 'tap') {
      var p = (hand.t % 1.2) / 1.2;
      s = p < 0.3 ? 1 : p < 0.45 ? 0.86 : 1;
      if (p >= 0.3 && p < 0.8) ring = (p - 0.3) / 0.5;
      y += p < 0.3 ? (0.3 - p) * 40 : 0;
    } else {
      var q = (hand.t % 1.6) / 1.6;
      if (q < 0.15) { s = 1 - q; }
      else if (q < 0.75) { var k = ease.inOut((q - 0.15) / 0.6); x = lerp(hand.x, hand.tx, k); y = lerp(hand.y, hand.ty, k); s = 0.86; }
      else { x = hand.tx; y = hand.ty; alpha = 1 - (q - 0.75) / 0.25; }
    }
    c.save();
    c.globalAlpha = alpha;
    if (ring >= 0) {
      c.strokeStyle = 'rgba(255,255,255,' + (1 - ring) + ')';
      c.lineWidth = 5; c.beginPath(); c.arc(hand.x, hand.y, 12 + ring * 34, 0, Math.PI * 2); c.stroke();
    }
    drawHandShape(c, x, y, s);
    c.restore();
  }

  // ---------- fx: confetti + floating text ----------
  var fx = [];
  var COLORS = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff9f1c'];
  function confetti(x, y, n, spread) {
    n = n || 80; spread = spread || 1;
    for (var i = 0; i < n; i++) {
      var a = rand(-Math.PI, 0), sp = rand(300, 900) * spread;
      fx.push({ k: 'c', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rand(0, 6), vr: rand(-10, 10),
        w: rand(8, 14), h: rand(5, 9), col: COLORS[i % COLORS.length], life: rand(1.6, 2.6) });
    }
  }
  function floatText(str, x, y, color, size) {
    fx.push({ k: 't', s: str, x: x, y: y, col: color || '#fff', size: size || 34, life: 1.1, max: 1.1 });
  }
  function updateFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) {
      var p = fx[i];
      p.life -= dt;
      if (p.life <= 0) { fx.splice(i, 1); continue; }
      if (p.k === 'c') { p.vy += 900 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; }
      else { p.y -= 60 * dt; }
    }
    if (shakeAmt > 0) shakeAmt = Math.max(0, shakeAmt - dt * 40);
  }
  function drawFx(c) {
    for (var i = 0; i < fx.length; i++) {
      var p = fx[i];
      if (p.k === 'c') {
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.globalAlpha = Math.min(1, p.life);
        c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
      } else {
        var t = 1 - p.life / p.max;
        text(p.s, p.x, p.y, { size: p.size * (t < 0.15 ? 0.6 + t * 2.7 : 1), color: p.col, stroke: 'rgba(0,0,0,.45)', alpha: Math.min(1, p.life * 2) });
      }
    }
  }

  // ---------- DOM UI ----------
  var hookEl = document.getElementById('hook');
  var miniCta = document.getElementById('mini-cta');
  var retryEl = document.getElementById('retry');
  var endEl = document.getElementById('endcard');
  var retryCb = null;

  function setHook(str) {
    hookEl.textContent = str || '';
    hookEl.classList.remove('pop'); void hookEl.offsetWidth; hookEl.classList.add('pop');
  }
  function showRetry(title, cb) {
    retryEl.querySelector('.retry-title').textContent = title || 'Oh no!';
    retryEl.classList.remove('hidden');
    retryCb = cb;
  }
  function hideRetry() { retryEl.classList.add('hidden'); retryCb = null; }

  function endCard(opts) {
    if (ended) return;
    ended = true; opts = opts || {};
    hideHand(); hideRetry();
    endEl.querySelector('.ec-title').textContent = CFG.title || 'Play now';
    endEl.querySelector('.ec-sub').textContent = opts.sub || CFG.endSub || '';
    endEl.querySelector('.ec-cta').textContent = CFG.cta || 'Play Free';
    endEl.querySelector('.ec-replay').classList.toggle('hidden', CFG.allowReplay === false);
    var ic = document.getElementById('ec-icon');
    var icx = ic.getContext('2d');
    icx.clearRect(0, 0, 240, 240);
    if (game && game.drawIcon) { try { game.drawIcon(icx, 240); } catch (e) {} }
    endEl.classList.remove('hidden');
    miniCta.classList.add('hidden');
    track('end_card', { win: !!opts.win });
  }

  function hideEndCard() { endEl.classList.add('hidden'); miniCta.classList.remove('hidden'); ended = false; }

  // ---------- input ----------
  function toLogical(e) { return { x: (e.clientX - view.offX) / view.scale, y: (e.clientY - view.offY) / view.scale }; }
  function bindInput() {
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      unlockAudio();
      if (!interacted) { interacted = true; track('first_interaction'); }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      var p = toLogical(e);
      if (!ended && game && game.onDown) game.onDown(p.x, p.y);
    });
    canvas.addEventListener('pointermove', function (e) {
      var p = toLogical(e);
      if (!ended && game && game.onMove) game.onMove(p.x, p.y);
    });
    canvas.addEventListener('pointerup', function (e) {
      var p = toLogical(e);
      if (!ended && game && game.onUp) game.onUp(p.x, p.y);
    });
    miniCta.addEventListener('click', function (e) { e.stopPropagation(); openStore('mini_cta'); });
    endEl.addEventListener('click', function () { openStore('end_card'); });
    endEl.querySelector('.ec-replay').addEventListener('click', function (e) {
      e.stopPropagation(); hideEndCard(); time = 0; track('replay'); if (game && game.init) game.init();
    });
    retryEl.querySelector('.retry-btn').addEventListener('click', function (e) {
      e.stopPropagation(); unlockAudio(); var cb = retryCb; hideRetry(); track('retry'); if (cb) cb();
    });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () { paused = document.hidden; last = 0; });
  }

  // ---------- loop ----------
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = Math.min((ts - last) / 1000, 1 / 20);
    last = ts;
    if (paused || !game) return;
    time += dt;
    if (!ended && CFG.maxSeconds && time > CFG.maxSeconds) endCard({ sub: CFG.endSub });
    if (game.update) game.update(dt);
    updateFx(dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = CFG.bg || '#1b1b2f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    var sx = shakeAmt ? rand(-shakeAmt, shakeAmt) : 0, sy = shakeAmt ? rand(-shakeAmt, shakeAmt) : 0;
    var k = view.dpr * view.scale;
    ctx.setTransform(k, 0, 0, k, view.dpr * view.offX + sx * k, view.dpr * view.offY + sy * k);
    game.draw(ctx);
    drawFx(ctx);
    drawHand(ctx, dt);
  }

  // ---------- MRAID-aware boot ----------
  function whenReady(cb) {
    var m = window.mraid;
    if (!m) { cb(); return; }
    function onViewable(v) { paused = !v; last = 0; if (v && !booted) { booted = true; cb(); } }
    function ready() {
      try { m.addEventListener('viewableChange', onViewable); if (m.isViewable()) onViewable(true); }
      catch (e) { booted = true; cb(); }
    }
    try { if (m.getState() === 'loading') m.addEventListener('ready', ready); else ready(); }
    catch (e) { cb(); }
  }

  function run(g) {
    game = g;
    resize();
    bindInput();
    miniCta.textContent = CFG.miniCta || 'Install';
    setHook(CFG.hook || '');
    whenReady(function () {
      track('start');
      if (game.init) game.init();
      requestAnimationFrame(frame);
    });
  }

  window.PK = {
    W: W, H: H, ctx: ctx, view: view, cfg: CFG, FONT: FONT,
    time: function () { return time; },
    isEnded: function () { return ended; },
    run: run, track: track, sfx: sfx, openStore: openStore,
    showHand: showHand, hideHand: hideHand, drawHandShape: drawHandShape,
    confetti: confetti, floatText: floatText,
    shake: function (a) { shakeAmt = Math.max(shakeAmt, a); },
    setHook: setHook, showRetry: showRetry, hideRetry: hideRetry, endCard: endCard,
    clamp: clamp, lerp: lerp, rand: rand, randInt: randInt, ease: ease, rrect: rrect, text: text
  };
})();
