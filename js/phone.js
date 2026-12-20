/* Marsh Shot - phone page: camera aiming, gun overlay, firing. */
(function () {
  'use strict';
  var Art = window.Art, Sfx = window.Sfx, Net = window.MarshNet;
  var $ = function (id) { return document.getElementById(id); };
  var codeIn = $('code'), video = $('vid'), ov = $('ov'), g = ov.getContext('2d');
  var link = null, stream = null, wakeLock = null;
  var st = { phase: 'lobby', shells: 3, score: 0, round: 1 };
  var aim = null, aimT = 0, lockIds = [], lastAimSent = 0, lostSent = true;
  var kick = 0, flash = 0, lastShot = 0, toast = null;
  var tvHeard = 0;

  var fromHash = Net.cleanCode(location.hash.slice(1));
  var saved = ''; try { saved = localStorage.getItem('ms_phone_code') || ''; } catch (e) {}
  codeIn.value = fromHash || saved;

  function showErr(t) { var e = $('err'); e.textContent = t; e.style.display = t ? 'block' : 'none'; }

  $('go').addEventListener('click', start);
  codeIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') start(); });
  $('menu').addEventListener('click', function (e) {
    e.stopPropagation();
    stop(); $('game').style.display = 'none'; $('start').style.display = 'flex';
  });

  async function start() {
    var code = Net.cleanCode(codeIn.value);
    if (code.length !== 4) { showErr('Type the 4-letter code shown on the TV.'); codeIn.focus(); return; }
    showErr('');
    Sfx.unlock();
    try { localStorage.setItem('ms_phone_code', code); } catch (e) {}
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showErr('This browser can\'t use the camera here. Open this page in Safari or Chrome.'); return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      showErr('The camera didn\'t start. Allow camera access for this page in your browser settings, then try again.'); return;
    }
    video.srcObject = stream;
    try { await video.play(); } catch (e) {}
    $('start').style.display = 'none'; $('game').style.display = 'block';
    try { if (navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
    if (link) link.close();
    link = new Net.Link('phone', code, {
      message: onMessage,
      open: function () { link.send({ t: 'hello' }, true); },
      status: function () {}
    });
    resize();
  }
  function stop() {
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
    if (link) { link.close(); link = null; }
    try { if (wakeLock) wakeLock.release(); } catch (e) {}
  }
  setInterval(function () { if (link) link.send({ t: 'ping' }); }, 2000);
  document.addEventListener('visibilitychange', async function () {
    if (document.visibilityState === 'visible' && stream) { try { if (navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {} }
  });

  // ---------------------------------------------------------------- messages from the TV
  function onMessage(m) {
    tvHeard = Date.now();
    if (m.t === 'state') {
      st = m; $('round').textContent = 'Round ' + m.round;
      $('score').textContent = Number(m.score || 0).toLocaleString('en-US');
      var sh = $('shells').children;
      for (var i = 0; i < 3; i++) sh[i].className = (m.phase === 'wave' && i < m.shells) ? '' : 'off';
    } else if (m.t === 'result') {
      if (m.hit && m.start) showToast('Here they come!', '#ffd45a');
      else if (m.hit) { showToast((m.kind === 'golden' ? 'Golden duck! ' : 'Hit! ') + '+' + m.pts, '#ffd45a'); Sfx.chime(true); if (navigator.vibrate) navigator.vibrate([20, 40, 60]); }
      else if (m.empty) showToast('Out of shells', '#ffffff');
      else if (m.wait) showToast('Wait for the ducks', '#ffffff');
      else if (m.hint) showToast(m.hint, '#ffffff');
      else showToast('Miss', '#ff9a8a');
    }
  }
  function showToast(t, c) { toast = { t: t, c: c, life: 1.3 }; }

  // ---------------------------------------------------------------- detection in a worker
  var worker = null, busy = false, procMax = 1280, frameId = 0, pc = document.createElement('canvas'), pg = pc.getContext('2d', { willReadFrequently: true });
  var spare = null;
  try { worker = new Worker('js/detect-worker.js'); } catch (e) { worker = null; }
  if (worker) worker.onmessage = function (e) {
    busy = false; spare = e.data.buf;
    var r = e.data;
    // far from the TV the corner squares get small: look at the full camera picture when
    // fewer than 3 are found and the phone is quick enough; drop back when all 4 are easy
    if (r.ids.length < 3 && r.ms < 45) procMax = 1920;
    else if (r.ids.length === 4 && procMax > 1280 && r.ms > 35) procMax = 1280;
    else if (r.ms > 80) procMax = 960;
    lockIds = r.ids;
    if (r.aim) {
      // light smoothing to steady the crosshair, quick enough for fast swings
      if (aim && performance.now() - aimT < 200) { aim.x += (r.aim.x - aim.x) * 0.6; aim.y += (r.aim.y - aim.y) * 0.6; }
      else aim = { x: r.aim.x, y: r.aim.y };
      aimT = performance.now();
      if (link && performance.now() - lastAimSent > 66) { link.send({ t: 'aim', x: Math.round(aim.x), y: Math.round(aim.y) }); lastAimSent = performance.now(); lostSent = false; }
    } else if (!lostSent && link && performance.now() - aimT > 300) { link.send({ t: 'aim', x: null }); lostSent = true; }
  };
  function grab() {
    if (!worker || busy || !stream || video.readyState < 2 || !video.videoWidth) return;
    var vw = video.videoWidth, vh = video.videoHeight, k = Math.min(1, procMax / Math.max(vw, vh));
    var w = Math.round(vw * k), h = Math.round(vh * k);
    if (pc.width !== w || pc.height !== h) { pc.width = w; pc.height = h; }
    pg.drawImage(video, 0, 0, w, h);
    var data = pg.getImageData(0, 0, w, h);
    busy = true;
    worker.postMessage({ id: ++frameId, w: w, h: h, buf: data.data.buffer }, [data.data.buffer]);
  }

  // ---------------------------------------------------------------- fire
  function locked() { return aim && performance.now() - aimT < 250; }
  function fire(e) {
    if (e && e.target && e.target.id === 'menu') return;
    if ($('game').style.display !== 'block') return;
    var now = performance.now();
    if (now - lastShot < 380) return;      // gun cycle time
    lastShot = now;
    if (st.phase === 'wave' && st.shells <= 0) { Sfx.empty(); showToast('Out of shells', '#ffffff'); return; }
    Sfx.shot(); kick = 1; flash = 1;
    if (navigator.vibrate) navigator.vibrate(35);
    var shot = locked() ? { t: 'shot', x: Math.round(aim.x), y: Math.round(aim.y) } : { t: 'shot', x: null, y: null };
    if (!locked()) showToast('TV not in view', '#ffffff');
    if (link) link.send(shot, true);
  }
  $('game').addEventListener('pointerdown', fire);

  // ---------------------------------------------------------------- overlay
  var CW = 0, CH = 0, DPR = 1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    CW = window.innerWidth; CH = window.innerHeight;
    ov.width = Math.round(CW * DPR); ov.height = Math.round(CH * DPR);
  }
  window.addEventListener('resize', resize); resize();

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!stream) { requestAnimationFrame(frame); return; }
    grab();
    kick = Math.max(0, kick - dt * 5); flash = Math.max(0, flash - dt * 14);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, CW, CH);
    var lk = locked();
    Art.drawCrosshair(g, CW, CH, lk ? 'lock' : 'lost');
    var ease = kick * kick * (3 - 2 * kick);
    Art.drawGun(g, CW, CH, ease, flash);
    if (toast) {
      toast.life -= dt;
      var a = Math.max(0, Math.min(1, toast.life * 3));
      g.globalAlpha = a;
      var fs = Math.round(Math.min(CW, CH) * 0.085);
      g.font = fs + 'px "Lilita One", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = fs * 0.16; g.lineJoin = 'round'; g.strokeStyle = 'rgba(30,14,6,0.9)';
      var y = CH / 2 - Math.min(CW, CH) * 0.2 - (1.3 - toast.life) * 30;
      g.strokeText(toast.t, CW / 2, y); g.fillStyle = toast.c; g.fillText(toast.t, CW / 2, y);
      g.globalAlpha = 1;
      if (toast.life <= 0) toast = null;
    }
    // status line
    var linkOk = Date.now() - tvHeard < 6000;
    $('dot').style.background = linkOk ? '#7dff9a' : '#ff6a5a';
    var msg;
    if (!linkOk) msg = 'Connecting to the TV… check the code matches the TV';
    else if (!lk) msg = lockIds.length ? 'Almost there, keep the TV corners in view' : 'Point your phone at the TV';
    else if (st.phase === 'ready' || st.phase === 'over') msg = 'Shoot the wooden sign on the TV to start';
    else msg = 'Tap anywhere to shoot';
    var m = $('msg'); if (m.textContent !== msg) m.textContent = msg;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
