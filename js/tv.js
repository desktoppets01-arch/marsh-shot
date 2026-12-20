/* Marsh Shot - TV page: the game itself. */
(function () {
  'use strict';
  var Art = window.Art, Aim = window.Aim, Sfx = window.Sfx, Net = window.MarshNet;
  var W = 1920, H = 1080, TAU = Math.PI * 2;
  var canvas = document.getElementById('tv'), g = canvas.getContext('2d');
  var K = 1;
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // ---------------------------------------------------------------- sizing
  function resize() {
    var vw = window.innerWidth, vh = window.innerHeight, dpr = window.devicePixelRatio || 1;
    var cssW = Math.min(vw, vh * 16 / 9), cssH = cssW * 9 / 16;
    canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
    K = Math.min(1, (cssW * dpr) / W);
    canvas.width = Math.round(W * K); canvas.height = Math.round(H * K);
  }
  window.addEventListener('resize', resize); resize();

  // ---------------------------------------------------------------- pre-rendered art
  var bg = mk(W, H); Art.drawBackground(bg.getContext('2d'), mk);
  var clouds = [[300, 150, 1.1, 3], [820, 95, 0.8, 7], [1560, 175, 1.25, 9], [1180, 300, 0.7, 13], [520, 360, 0.6, 17], [1780, 380, 0.55, 21]].map(function (c, i) {
    var cv = mk(760, 300), cg = cv.getContext('2d');
    Art.cloud(cg, 380, 160, c[2], c[3], i > 3 ? 'rgba(255,176,120,0.6)' : null);
    return { cv: cv, x: c[0], y: c[1], v: 4 + i * 1.6 };
  });
  var FRAMES = 12, SPR_W = 380, SPR_H = 340, OX = 190, OY = 180;
  var sprites = {};
  ['mallard', 'teal', 'golden'].forEach(function (k) {
    var list = [];
    for (var f = 0; f < FRAMES; f++) {
      var c = mk(SPR_W, SPR_H), cg = c.getContext('2d'); cg.translate(OX, OY); Art.drawDuck(cg, k, f / FRAMES); list.push(c);
    }
    var hc = mk(SPR_W, SPR_H), hg = hc.getContext('2d'); hg.translate(OX, OY); Art.drawDuck(hg, k, 0.25, { hit: true });
    sprites[k] = { fly: list, hit: hc };
  });
  var markers = mk(W, H); (function () { var m = markers.getContext('2d'); for (var i = 0; i < 4; i++) Aim.drawMarker(m, i); })();

  // ---------------------------------------------------------------- pairing
  var code = null;
  try { code = localStorage.getItem('ms_code'); } catch (e) {}
  if (!code || code.length !== 4) code = Net.makeCode();
  var base = location.href.split('#')[0].split('?')[0].replace(/index\.html$/, '');
  if (!/\/$/.test(base)) base += '/';
  var phoneUrl = base + 'phone.html#' + code;
  var qrCanvas = null;
  function buildQr() {
    var q = window.qrcode(0, 'M'); q.addData(phoneUrl); q.make();
    var n = q.getModuleCount(), cell = Math.floor(300 / (n + 8)), size = cell * (n + 8);
    qrCanvas = mk(size, size); var c = qrCanvas.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, size, size); c.fillStyle = '#1a1020';
    for (var r = 0; r < n; r++) for (var cc = 0; cc < n; cc++) if (q.isDark(r, cc)) c.fillRect((cc + 4) * cell, (r + 4) * cell, cell, cell);
  }
  var link = null, phoneSeen = 0, linkState = { p2p: false, relay: false };
  function startLink() {
    try { localStorage.setItem('ms_code', code); } catch (e) {}
    phoneUrl = base + 'phone.html#' + code; buildQr();
    link = new Net.Link('tv', code, {
      message: onMessage,
      status: function (s) { linkState = s; },
      codeTaken: function () { link.close(); code = Net.makeCode(); startLink(); }
    });
  }
  startLink();

  // ---------------------------------------------------------------- game state
  var S = {
    phase: 'lobby', round: 1, wave: 0, shells: 3, score: 0, best: 0, combo: 0,
    tally: [], ducks: [], parts: [], pops: [], ripples: [], impacts: [], banner: null,
    phaseT: 0, aim: null, aimT: 0, waveT: 0, paused: false
  };
  try { S.best = +localStorage.getItem('ms_best') || 0; } catch (e) {}
  var DUCKS_PER_ROUND = 10, PER_WAVE = 2;
  function needed(round) { return round <= 2 ? 6 : round <= 4 ? 7 : round <= 7 ? 8 : 9; }
  var SIGN = { x: 760, y: 380, w: 400, h: 200 };

  function setPhase(p) { S.phase = p; S.phaseT = 0; sendState(); }
  function sendState() {
    if (!link) return;
    link.send({ t: 'state', phase: S.phase, round: S.round, shells: S.shells, score: S.score, best: S.best,
      hits: S.tally.filter(function (x) { return x === 1; }).length, done: S.tally.length, need: needed(S.round) });
  }

  function newGame() {
    S.round = 1; S.score = 0; S.combo = 0; S.ducks = []; startRound();
  }
  function startRound() {
    S.wave = 0; S.tally = []; S.banner = { text: 'Round ' + S.round, sub: 'Hit ' + needed(S.round) + ' of ' + DUCKS_PER_ROUND + ' ducks', t: 0 };
    setPhase('intro');
  }
  function pickKind() {
    var r = Math.random(), goldP = 0.05 + Math.min(0.05, S.round * 0.005), tealP = Math.min(0.5, 0.25 + S.round * 0.04);
    return r < goldP ? 'golden' : r < goldP + tealP ? 'teal' : 'mallard';
  }
  function spawnWave() {
    S.wave++; S.shells = 3; S.waveT = 0;
    var n = Math.min(PER_WAVE, DUCKS_PER_ROUND - S.tally.length - countActive());
    for (var i = 0; i < n; i++) S.ducks.push(makeDuck(pickKind(), true, i));
    setPhase('wave');
    Sfx.quack(1);
  }
  function countActive() { return S.ducks.filter(function (d) { return d.live; }).length; }
  function makeDuck(kind, live, i) {
    var x = 360 + Math.random() * 1200, spd = Math.min(950, (300 + 45 * (S.round - 1)) * Art.DUCKS[kind].speed);
    var a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
    return { kind: kind, live: live, x: x + (i || 0) * 120, y: 800, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, spd: spd,
      head: a, target: a, turnIn: 0.4, state: 'fly', t: 0, flap: Math.random(), sc: 0.85 + Math.random() * 0.25,
      life: Math.max(4, 7 - 0.3 * (S.round - 1)) * (kind === 'golden' ? 0.75 : 1), hist: [], rot: 0 };
  }

  // ---------------------------------------------------------------- messages from the phone
  function onMessage(m) {
    phoneSeen = Date.now();
    if (S.phase === 'lobby') { setPhase('ready'); Sfx.fanfare(true); }
    if (m.t === 'hello' || m.t === 'ping') { link.send({ t: 'pong' }); if (m.t === 'hello') sendState(); return; }
    if (m.t === 'aim') { if (typeof m.x === 'number') { S.aim = { x: m.x, y: m.y }; S.aimT = performance.now(); } else S.aim = null; return; }
    if (m.t === 'start') { if (S.phase === 'ready' || S.phase === 'over') newGame(); return; }
    if (m.t === 'shot') onShot(m);
  }

  function onShot(m) {
    var has = typeof m.x === 'number' && typeof m.y === 'number' && isFinite(m.x) && isFinite(m.y);
    var x = has ? m.x : -9999, y = has ? m.y : -9999;
    if (S.phase === 'ready' || S.phase === 'over') {
      if (x > SIGN.x && x < SIGN.x + SIGN.w && y > SIGN.y && y < SIGN.y + SIGN.h) {
        S.impacts.push({ x: x, y: y, life: 1, hit: true });
        link.send({ t: 'result', hit: true, start: true }, true);
        newGame();
      } else {
        if (has) S.impacts.push({ x: x, y: y, life: 1, hit: false });
        link.send({ t: 'result', hit: false, hint: 'Aim at the wooden sign' }, true);
      }
      return;
    }
    if (S.phase !== 'wave') { link.send({ t: 'result', hit: false, wait: true }, true); return; }
    if (S.shells <= 0) { link.send({ t: 'result', empty: true }, true); return; }
    S.shells--;
    var best = null, bestD = 99;
    var now = performance.now();
    S.ducks.forEach(function (d) {
      if (!d.live || (d.state !== 'fly' && d.state !== 'escape')) return;
      // check the duck now, and where it was ~120 ms ago (network delay)
      var pts = [{ x: d.x, y: d.y }];
      for (var i = d.hist.length - 1; i >= 0; i--) { if (now - d.hist[i].t > 90) { pts.push(d.hist[i]); break; } }
      pts.forEach(function (p) {
        var dir = d.vx >= 0 ? 1 : -1, cx = p.x + dir * 12 * d.sc, cy = p.y - 4 * d.sc;
        var a = 100 * d.sc, b = 66 * d.sc, q = Math.pow((x - cx) / a, 2) + Math.pow((y - cy) / b, 2);
        if (q < 1 && q < bestD) { bestD = q; best = d; }
      });
    });
    if (has) S.impacts.push({ x: x, y: y, life: 1, hit: !!best });
    if (best) {
      S.combo++;
      var mult = Math.min(3, 1 + (S.combo - 1) * 0.5), pts = Math.round(Art.DUCKS[best.kind].points * mult);
      S.score += pts; best.state = 'hit'; best.t = 0; best.live = false; S.tally.push(1);
      S.pops.push({ x: best.x, y: best.y - 70, text: '+' + pts + (mult > 1 ? '  x' + mult : ''), life: 1.4, gold: best.kind === 'golden' });
      burst(best);
      Sfx.hit(); setTimeout(function () { Sfx.quack(1.4); }, 60);
      link.send({ t: 'result', hit: true, pts: pts, kind: best.kind, combo: S.combo, score: S.score, shells: S.shells }, true);
    } else {
      S.combo = 0;
      link.send({ t: 'result', hit: false, shells: S.shells, score: S.score }, true);
    }
    if (S.shells === 0) S.ducks.forEach(function (d) { if (d.live && d.state === 'fly') d.escapeIn = 0.7; });
    sendState();
  }

  function burst(d) {
    var col = { mallard: ['#f1ede4', '#8a8680', '#5a3020'], teal: ['#f1ede4', '#7f8489', '#c9a77d'], golden: ['#fff0b0', '#ffd45a', '#e6a01c'] }[d.kind];
    for (var i = 0; i < 18; i++) {
      var a = Math.random() * TAU, v = 120 + Math.random() * 380;
      S.parts.push({ x: d.x, y: d.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8, life: 1.6 + Math.random(), c: col[i % 3], s: 0.6 + Math.random() * 0.7 });
    }
  }

  // ---------------------------------------------------------------- update
  function steer(d, dt, box) {
    d.turnIn -= dt;
    if (d.turnIn <= 0) {
      d.turnIn = 0.5 + Math.random() * 0.9;
      d.target = -Math.PI / 2 + (Math.random() - 0.5) * 2.9;
      if (Math.random() < 0.3) d.target = Math.random() < 0.5 ? 0.25 : Math.PI - 0.25;
    }
    if (d.x < box[0]) d.target = (Math.random() - 0.5) * 0.8;
    if (d.x > box[2]) d.target = Math.PI + (Math.random() - 0.5) * 0.8;
    if (d.y < box[1]) d.target = Math.PI / 2 + (d.vx > 0 ? -0.6 : 0.6);
    if (d.y > box[3]) d.target = -Math.PI / 2 + (d.vx > 0 ? 0.5 : -0.5);
    var diff = Math.atan2(Math.sin(d.target - d.head), Math.cos(d.target - d.head));
    d.head += Math.max(-3.2 * dt, Math.min(3.2 * dt, diff));
    d.vx = Math.cos(d.head) * d.spd; d.vy = Math.sin(d.head) * d.spd;
  }

  function updateDuck(d, dt, now) {
    d.t += dt;
    if (d.state === 'fly') {
      d.flap += dt * (2.6 + d.spd / 260);
      if (d.t < 0.6) { d.vy = -Math.abs(d.vy) - 40; } // rising out of the rice
      else steer(d, dt, [160, 90, 1760, 600]);
      if (d.live && d.escapeIn != null) { d.escapeIn -= dt; if (d.escapeIn <= 0) toEscape(d); }
      if (d.live && d.t > d.life) toEscape(d);
      if (!d.live && d.t > 14) toEscape(d); // attract-mode ducks cycle
    } else if (d.state === 'escape') {
      d.flap += dt * 5;
      var diff = Math.atan2(Math.sin(d.target - d.head), Math.cos(d.target - d.head));
      d.head += Math.max(-4 * dt, Math.min(4 * dt, diff));
      d.vx = Math.cos(d.head) * d.spd * 1.35; d.vy = Math.sin(d.head) * d.spd * 1.35;
      if (d.y < -200) d.state = 'gone';
    } else if (d.state === 'hit') {
      d.vx *= 0.9; d.vy *= 0.9;
      if (d.t > 0.45) { d.state = 'fall'; d.t = 0; d.vx = d.vx * 0.3; d.vy = 0; d.splashY = 700 + Math.random() * 120; }
    } else if (d.state === 'fall') {
      d.vy += 1900 * dt; d.rot += dt * 5 * (d.vx >= 0 ? 1 : -1);
      if (d.y > d.splashY) { d.state = 'gone'; S.ripples.push({ x: d.x, y: d.splashY, life: 1 }); Sfx.splash(); }
    }
    d.x += d.vx * dt; d.y += d.vy * dt;
    d.hist.push({ t: now, x: d.x, y: d.y }); if (d.hist.length > 12) d.hist.shift();
  }
  function toEscape(d) {
    if (d.state !== 'fly') return;
    d.state = 'escape'; d.target = -Math.PI / 2 + (d.vx >= 0 ? 0.35 : -0.35);
    if (d.live) { d.live = false; S.tally.push(2); S.combo = 0; S.pops.push({ x: Math.max(200, Math.min(1720, d.x)), y: Math.max(140, d.y), text: 'Got away', life: 1.2, miss: true }); Sfx.escape(); sendState(); }
  }

  var attract = [];
  function update(dt) {
    var now = performance.now();
    S.phaseT += dt;
    // phone connection watchdog
    var phoneLive = Date.now() - phoneSeen < 9000;
    S.paused = !phoneLive && S.phase !== 'lobby';
    if (S.phase !== 'lobby' && Date.now() - phoneSeen > 60000) { setPhase('lobby'); S.ducks = []; }
    clouds.forEach(function (c) { c.x += c.v * dt; if (c.x > W + 400) c.x = -760; });

    if (S.phase === 'lobby' || S.phase === 'ready' || S.phase === 'over') {
      while (attract.length < 3) attract.push(makeDuck(pickKind(), false, 0));
      attract.forEach(function (d) { updateDuck(d, dt, now); });
      attract = attract.filter(function (d) { return d.state !== 'gone'; });
    } else attract = [];

    if (S.paused) return;
    if (S.phase === 'intro') { S.banner.t += dt; if (S.phaseT > 2.2) { S.banner = null; spawnWave(); } }
    if (S.phase === 'wave') {
      S.waveT += dt;
      var anyLive = S.ducks.some(function (d) { return d.live; });
      var busy = S.ducks.some(function (d) { return d.state === 'hit' || d.state === 'fall'; });
      if (!anyLive && !busy) {
        if (S.tally.length >= DUCKS_PER_ROUND) endRound();
        else if (S.phaseT > 0.3) { S.phase = 'gap'; S.phaseT = 0; }
      }
    }
    if (S.phase === 'gap' && S.phaseT > 1.0) spawnWave();
    if (S.phase === 'tally' && S.phaseT > 4) {
      if (S.passed) { S.round++; startRound(); } else { setPhase('over'); }
    }
    S.ducks.forEach(function (d) { updateDuck(d, dt, now); });
    S.ducks = S.ducks.filter(function (d) { return d.state !== 'gone' || d.live; });
    S.parts.forEach(function (p) { p.vy += 160 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt * 0.6; });
    S.parts = S.parts.filter(function (p) { return p.life > 0; });
  }
  function endRound() {
    var hits = S.tally.filter(function (x) { return x === 1; }).length;
    S.passed = hits >= needed(S.round);
    S.perfect = hits === DUCKS_PER_ROUND;
    if (S.perfect) S.score += 1000;
    if (S.score > S.best) { S.best = S.score; try { localStorage.setItem('ms_best', S.best); } catch (e) {} }
    Sfx.fanfare(S.passed);
    setPhase('tally');
  }

  // ---------------------------------------------------------------- draw
  var FONT = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
  function text(str, x, y, size, color, align, stroke) {
    g.font = size + 'px ' + FONT; g.textAlign = align || 'center'; g.textBaseline = 'middle';
    if (stroke) { g.lineJoin = 'round'; g.lineWidth = size * 0.16; g.strokeStyle = stroke; g.strokeText(str, x, y); }
    g.fillStyle = color; g.fillText(str, x, y);
  }
  function drawDuckObj(d) {
    var spr = sprites[d.kind], img = (d.state === 'hit' || d.state === 'fall') ? spr.hit : spr.fly[Math.floor(((d.flap % 1) + 1) % 1 * FRAMES)];
    var dir = d.vx >= 0 ? 1 : -1;
    var tilt = d.state === 'fall' ? d.rot : Math.max(-0.5, Math.min(0.5, (d.vy / (d.spd || 1)) * 0.45 * dir));
    g.save(); g.translate(d.x, d.y); g.rotate(tilt); g.scale(dir * d.sc, d.sc);
    g.drawImage(img, -OX, -OY);
    g.restore();
  }
  function hud() {
    Art.woodPanel(g, 300, 952, 1320, 108, 22);
    text('Round ' + S.round, 400, 1006, 40, '#ffe2a8', 'center');
    for (var i = 0; i < 3; i++) Art.shell(g, 530 + i * 40, 1000, 1, i >= S.shells || S.phase !== 'wave');
    // tally
    for (i = 0; i < DUCKS_PER_ROUND; i++) Art.duckIcon(g, 700 + i * 58, 1006, 1.1, S.tally[i] || 0);
    var nx = 700 + needed(S.round) * 58 - 29;
    g.fillStyle = '#ffd45a'; g.fillRect(nx - 2, 972, 4, 68);
    text(String(S.score).replace(/\B(?=(\d{3})+(?!\d))/g, ','), 1590, 1006, 46, '#fff4d6', 'right');
    if (S.combo >= 2) text('Combo x' + Math.min(3, 1 + (S.combo - 1) * 0.5), 1290, 986, 26, '#ffd45a', 'left');
  }
  function sign(label, sub) {
    var s = SIGN;
    g.fillStyle = '#2a1a10'; g.fillRect(s.x + s.w / 2 - 12, s.y + s.h, 24, 210);
    Art.woodPanel(g, s.x, s.y, s.w, s.h, 18);
    text(label, s.x + s.w / 2, s.y + 82, 56, '#ffe2a8', 'center', '#2a140a');
    text(sub, s.x + s.w / 2, s.y + 146, 28, '#f5cf96', 'center');
    // bullseye hint
    g.strokeStyle = 'rgba(255,212,90,0.6)'; g.lineWidth = 3; g.setLineDash([10, 10]);
    g.strokeRect(s.x - 14, s.y - 14, s.w + 28, s.h + 28); g.setLineDash([]);
  }
  function lobby() {
    var px = 560, py = 150, pw = 800, ph = 640;
    g.fillStyle = 'rgba(16,10,30,0.72)'; Art.roundRect(g, px, py, pw, ph, 30); g.fill();
    g.strokeStyle = 'rgba(255,214,150,0.5)'; g.lineWidth = 3; Art.roundRect(g, px + 8, py + 8, pw - 16, ph - 16, 24); g.stroke();
    text('Marsh Shot', W / 2, py + 82, 84, '#ffd88a', 'center', '#3a1a10');
    text('Scan with your phone camera', W / 2, py + 160, 32, '#f5e6d0');
    if (qrCanvas) { var q = 300; g.drawImage(qrCanvas, W / 2 - q / 2, py + 190, q, q); }
    text('or open the phone page and enter code', W / 2, py + 530, 28, '#d8c8b8');
    text(code, W / 2, py + 590, 70, '#7dff9a', 'center', '#0a2a14');
  }
  function draw(t) {
    g.setTransform(K, 0, 0, K, 0, 0);
    g.drawImage(bg, 0, 0);
    clouds.forEach(function (c) { g.drawImage(c.cv, c.x - 380, c.y - 160); });
    S.ripples.forEach(function (r) {
      g.strokeStyle = 'rgba(255,230,200,' + (r.life * 0.7).toFixed(2) + ')'; g.lineWidth = 3;
      for (var k = 0; k < 3; k++) { var rr = (1 - r.life) * 160 + k * 26; g.beginPath(); g.ellipse(r.x, r.y, rr, rr * 0.22, 0, 0, TAU); g.stroke(); }
      r.life -= 0.016;
    });
    S.ripples = S.ripples.filter(function (r) { return r.life > 0; });
    attract.forEach(drawDuckObj);
    S.ducks.forEach(function (d) { if (d.state !== 'gone') drawDuckObj(d); });
    S.parts.forEach(function (p) { g.globalAlpha = Math.min(1, p.life); Art.drawFeather(g, p.x, p.y, p.rot, p.s, p.c); });
    g.globalAlpha = 1;
    Art.drawForeground(g, t);

    if (S.phase === 'lobby') lobby();
    if (S.phase === 'ready') sign('Shoot here', 'to start the hunt');
    if (S.phase === 'over') {
      text('Game over', W / 2, 200, 96, '#ffd88a', 'center', '#3a1a10');
      text('Score ' + S.score.toLocaleString('en-US') + '    Best ' + S.best.toLocaleString('en-US'), W / 2, 300, 46, '#fff4d6', 'center', '#2a140a');
      sign('Play again', 'shoot the sign');
    }
    if (S.phase !== 'lobby') hud();
    if (S.banner) {
      var a = Math.min(1, S.banner.t * 3, (2.2 - S.banner.t) * 3);
      g.globalAlpha = Math.max(0, a);
      text(S.banner.text, W / 2, 380, 120, '#ffd88a', 'center', '#3a1a10');
      text(S.banner.sub, W / 2, 480, 44, '#fff4d6', 'center', '#2a140a');
      g.globalAlpha = 1;
    }
    if (S.phase === 'tally') {
      var hits = S.tally.filter(function (x) { return x === 1; }).length;
      text(S.passed ? (S.perfect ? 'Perfect round!' : 'Round cleared') : 'Not enough ducks', W / 2, 360, 100, S.passed ? '#ffd88a' : '#ff9a8a', 'center', '#3a1a10');
      text(hits + ' of ' + DUCKS_PER_ROUND + ' hit' + (S.perfect ? '   +1,000 bonus' : ''), W / 2, 470, 48, '#fff4d6', 'center', '#2a140a');
    }
    S.pops.forEach(function (p) {
      g.globalAlpha = Math.min(1, p.life * 1.5);
      text(p.text, p.x, p.y - (1.4 - p.life) * 60, p.gold ? 54 : 44, p.miss ? '#e8d8d0' : p.gold ? '#ffd45a' : '#ffffff', 'center', '#2a140a');
      p.life -= 0.016;
    });
    g.globalAlpha = 1;
    S.pops = S.pops.filter(function (p) { return p.life > 0; });
    S.impacts.forEach(function (im) {
      g.strokeStyle = im.hit ? 'rgba(255,212,90,' + im.life + ')' : 'rgba(255,255,255,' + (im.life * 0.8) + ')';
      g.lineWidth = 4; var r = 14 + (1 - im.life) * 40;
      g.beginPath(); g.arc(im.x, im.y, r, 0, TAU); g.stroke();
      if (!im.hit) { g.beginPath(); g.moveTo(im.x - 10, im.y - 10); g.lineTo(im.x + 10, im.y + 10); g.moveTo(im.x + 10, im.y - 10); g.lineTo(im.x - 10, im.y + 10); g.stroke(); }
      im.life -= 0.03;
    });
    S.impacts = S.impacts.filter(function (im) { return im.life > 0; });
    // where the phone is aiming
    if (S.aim && performance.now() - S.aimT < 350 && S.phase !== 'lobby') {
      g.strokeStyle = 'rgba(125,255,154,0.75)'; g.lineWidth = 3;
      g.beginPath(); g.arc(S.aim.x, S.aim.y, 22, 0, TAU); g.moveTo(S.aim.x - 34, S.aim.y); g.lineTo(S.aim.x - 12, S.aim.y);
      g.moveTo(S.aim.x + 12, S.aim.y); g.lineTo(S.aim.x + 34, S.aim.y); g.moveTo(S.aim.x, S.aim.y - 34); g.lineTo(S.aim.x, S.aim.y - 12);
      g.moveTo(S.aim.x, S.aim.y + 12); g.lineTo(S.aim.x, S.aim.y + 34); g.stroke();
    }
    if (S.paused) {
      g.fillStyle = 'rgba(10,6,20,0.6)'; g.fillRect(0, 0, W, H);
      text('Waiting for the phone…', W / 2, 460, 64, '#fff4d6', 'center', '#2a140a');
      text('Open the phone page again, code ' + code, W / 2, 550, 36, '#d8c8b8');
    }
    // top centre: best score and link status
    if (S.phase !== 'lobby') {
      text('Best ' + S.best.toLocaleString('en-US'), W / 2, 40, 30, 'rgba(255,240,220,0.85)', 'center', 'rgba(20,10,30,0.6)');
    }
    g.fillStyle = linkState.p2p ? '#7dff9a' : linkState.relay ? '#ffd45a' : '#ff6a5a';
    g.beginPath(); g.arc(W / 2 + 130, 40, 7, 0, TAU); g.fill();
    // corner markers stay on top of everything
    g.drawImage(markers, 0, 0);
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); draw(now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setInterval(sendState, 1500);

  // TV remote: OK turns on sound and full screen
  function wake() {
    Sfx.unlock();
    var el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(function () {});
    document.getElementById('hint').style.display = 'none';
  }
  window.addEventListener('keydown', wake);
  window.addEventListener('pointerdown', wake);
  if (document.fonts && document.fonts.load) document.fonts.load('40px "Lilita One"').catch(function () {});

  // test hook for automated checks
  window.__marsh = { S: S, onMessage: onMessage, get code() { return code; } };
})();
