/* Marsh Shot - all artwork is drawn in code here (no image files).
   Original design: a Malaysian paddy marsh at golden hour, limestone hills,
   coconut palms, and three kinds of ducks. Works in browser and Node. */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var W = 1920, H = 1080, HORIZON = 640;

  // ------------------------------------------------------------ sky + land
  function drawSky(g) {
    var sky = g.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, '#1d2550');
    sky.addColorStop(0.32, '#4a3f78');
    sky.addColorStop(0.58, '#b4587a');
    sky.addColorStop(0.8, '#f08a5d');
    sky.addColorStop(1, '#ffc977');
    g.fillStyle = sky; g.fillRect(0, 0, W, HORIZON + 4);

    // sun glow
    var sx = 1240, sy = HORIZON - 70;
    var glow = g.createRadialGradient(sx, sy, 10, sx, sy, 620);
    glow.addColorStop(0, 'rgba(255,240,190,0.95)');
    glow.addColorStop(0.12, 'rgba(255,214,140,0.65)');
    glow.addColorStop(0.4, 'rgba(255,150,100,0.18)');
    glow.addColorStop(1, 'rgba(255,120,90,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, HORIZON + 4);
    g.fillStyle = '#fff4d6';
    g.beginPath(); g.arc(sx, sy, 58, 0, TAU); g.fill();

    // a few high stars still visible
    var r = rng(11);
    for (var i = 0; i < 70; i++) {
      var y = r() * 220, a = (1 - y / 220) * 0.8 * r();
      g.fillStyle = 'rgba(255,248,230,' + a.toFixed(2) + ')';
      g.fillRect(r() * W, y, 2, 2);
    }
  }

  // soft layered cloud made of overlapping ellipses with a lit underside
  function cloud(g, x, y, s, seed, lit) {
    var r = rng(seed), puffs = [];
    for (var i = 0; i < 9; i++) puffs.push([x + (r() - 0.5) * 300 * s, y + (r() - 0.6) * 46 * s, (40 + r() * 70) * s]);
    g.save();
    puffs.forEach(function (p) {
      var gr = g.createLinearGradient(0, p[1] - p[2], 0, p[1] + p[2]);
      gr.addColorStop(0, 'rgba(110,80,140,0.55)');
      gr.addColorStop(0.6, lit || 'rgba(246,150,130,0.55)');
      gr.addColorStop(1, 'rgba(255,200,150,0.35)');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(p[0], p[1], p[2] * 1.7, p[2] * 0.62, 0, 0, TAU); g.fill();
    });
    g.restore();
  }
  function drawClouds(g, t) {
    var drift = (t || 0) * 6;
    [[300, 150, 1.1, 3], [820, 95, 0.8, 7], [1560, 175, 1.25, 9], [1180, 300, 0.7, 13], [520, 360, 0.6, 17], [1780, 380, 0.55, 21]]
      .forEach(function (c, i) {
        var x = ((c[0] + drift * (0.4 + i * 0.12)) % (W + 600)) - 300;
        cloud(g, x, c[1], c[2], c[3], i > 3 ? 'rgba(255,176,120,0.6)' : null);
      });
  }

  function ridge(g, y0, amp, seed, color, step, karst) {
    var r = rng(seed);
    g.fillStyle = color;
    g.beginPath(); g.moveTo(0, HORIZON + 2);
    var y = y0;
    for (var x = 0; x <= W + step; x += step) {
      y += (r() - 0.5) * amp; y = Math.max(y0 - amp * 2.2, Math.min(y0 + amp, y));
      if (karst && r() < 0.16) { // limestone tower: steep sides, rounded top
        var hw = 40 + r() * 70, hh = 90 + r() * 150;
        g.lineTo(x, y); g.bezierCurveTo(x + hw * 0.1, y - hh * 0.9, x + hw * 0.3, y - hh, x + hw * 0.55, y - hh);
        g.bezierCurveTo(x + hw * 0.85, y - hh, x + hw * 0.95, y - hh * 0.7, x + hw, y);
        x += hw;
      }
      g.lineTo(x, y);
    }
    g.lineTo(W, HORIZON + 2); g.closePath(); g.fill();
  }

  function palm(g, x, base, h, lean, seed, color) {
    var r = rng(seed), topX = x + lean, topY = base - h;
    g.strokeStyle = color; g.lineCap = 'round';
    g.lineWidth = Math.max(3, h * 0.035);
    g.beginPath(); g.moveTo(x, base); g.quadraticCurveTo(x + lean * 0.2, base - h * 0.6, topX, topY); g.stroke();
    g.fillStyle = color;
    var fronds = 9;
    for (var i = 0; i < fronds; i++) {
      var a = -Math.PI / 2 + (i / (fronds - 1) - 0.5) * 3.6 + (r() - 0.5) * 0.25;
      var L = h * (0.34 + r() * 0.12), droop = 0.55 + r() * 0.35;
      var ex = topX + Math.cos(a) * L, ey = topY + Math.sin(a) * L * 0.45 + L * droop * Math.abs(Math.cos(a));
      var cx = topX + Math.cos(a) * L * 0.5, cy = topY + Math.sin(a) * L * 0.6 - L * 0.12;
      g.lineWidth = Math.max(1.5, h * 0.012);
      g.beginPath(); g.moveTo(topX, topY); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
      // leaflets
      for (var k = 1; k < 12; k++) {
        var tt = k / 12, px = (1 - tt) * (1 - tt) * topX + 2 * (1 - tt) * tt * cx + tt * tt * ex,
          py = (1 - tt) * (1 - tt) * topY + 2 * (1 - tt) * tt * cy + tt * tt * ey;
        var ll = L * 0.16 * Math.sin(tt * Math.PI) + 3;
        g.lineWidth = Math.max(1, h * 0.006);
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + ll * 0.4, py + ll); g.moveTo(px, py); g.lineTo(px - ll * 0.4, py + ll); g.stroke();
      }
    }
    g.beginPath(); g.arc(topX, topY + 4, h * 0.025, 0, TAU); g.fill();
  }

  function drawLand(g) {
    // distant karst hills in haze
    ridge(g, HORIZON - 60, 18, 5, 'rgba(120,80,130,0.55)', 18, true);
    ridge(g, HORIZON - 26, 14, 8, 'rgba(92,56,104,0.8)', 14, true);
    // tree line with palms
    ridge(g, HORIZON - 6, 8, 23, '#3a2346', 10, false);
    var r = rng(31);
    for (var i = 0; i < 26; i++) {
      var x = r() * W, h = 70 + r() * 120;
      if (Math.abs(x - 1240) < 90) continue; // keep the sun clear
      palm(g, x, HORIZON + 4, h, (r() - 0.5) * 40, 40 + i, '#2e1b3a');
    }
    // kampung stilt house silhouette
    house(g, 360, HORIZON + 2, 1, '#2b1836');
    house(g, 1620, HORIZON + 2, 0.8, '#2b1836');
  }
  function house(g, x, base, s, c) {
    g.save(); g.translate(x, base); g.scale(s, s); g.fillStyle = c;
    g.fillRect(-60, -70, 120, 40);                 // walls
    g.beginPath(); g.moveTo(-78, -68); g.lineTo(0, -122); g.lineTo(78, -68); g.closePath(); g.fill(); // roof
    for (var i = -50; i <= 50; i += 25) g.fillRect(i - 3, -32, 6, 34); // stilts
    g.fillStyle = 'rgba(255,196,110,0.9)'; g.fillRect(-30, -60, 16, 18); g.fillRect(18, -60, 16, 18); // lit windows
    g.restore();
  }

  // water / paddy field
  function drawWater(g) {
    var wgr = g.createLinearGradient(0, HORIZON, 0, H);
    wgr.addColorStop(0, '#f2a86a'); wgr.addColorStop(0.12, '#b96b7a'); wgr.addColorStop(0.5, '#4d3a6a'); wgr.addColorStop(1, '#1f2240');
    g.fillStyle = wgr; g.fillRect(0, HORIZON, W, H - HORIZON);
    // sun reflection column
    var r = rng(77);
    for (var y = HORIZON + 4; y < H - 120; y += 5) {
      var k = (y - HORIZON) / (H - HORIZON), w = 40 + k * 260 * r();
      g.fillStyle = 'rgba(255,220,160,' + (0.55 * (1 - k)).toFixed(2) + ')';
      g.fillRect(1240 - w / 2 + (r() - 0.5) * 30 * k, y, w, 2);
    }
    // paddy bunds (field dikes) receding to the horizon
    g.strokeStyle = 'rgba(40,24,50,0.28)';
    for (var i = 0; i < 9; i++) {
      var yy = HORIZON + 18 + Math.pow(i / 9, 1.8) * 300;
      g.lineWidth = 2 + i * 0.9;
      g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(W * 0.3, yy - 6, W * 0.7, yy + 8, W, yy - 2); g.stroke();
    }
    // young rice tufts
    for (i = 0; i < 900; i++) {
      var ty = HORIZON + 20 + Math.pow(r(), 1.6) * 330, tk = (ty - HORIZON) / 330, tx = r() * W;
      var th = 4 + tk * 22;
      g.strokeStyle = 'rgba(' + (40 + tk * 30 | 0) + ',' + (60 + tk * 40 | 0) + ',' + (56 + tk * 10 | 0) + ',' + (0.45 + tk * 0.4).toFixed(2) + ')';
      g.lineWidth = 1 + tk * 1.6;
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx - th * 0.3, ty - th); g.moveTo(tx, ty); g.lineTo(tx + th * 0.25, ty - th * 0.9); g.moveTo(tx, ty); g.lineTo(tx, ty - th * 1.1); g.stroke();
    }
  }

  function drawBackground(g, makeCanvas) {
    drawSky(g); drawLand(g); drawWater(g);
    // mirrored hills and palms on the water
    if (makeCanvas) {
      var c = makeCanvas(W, 330), cg = c.getContext('2d');
      cg.translate(0, -(HORIZON - 330)); drawLand(cg);
      g.save(); g.globalAlpha = 0.28; g.translate(0, HORIZON * 2 + 2); g.scale(1, -1);
      g.drawImage(c, 0, HORIZON - 330); g.restore();
      // ripple breaks over the reflection
      var r = rng(5); g.fillStyle = 'rgba(255,190,140,0.10)';
      for (var i = 0; i < 160; i++) { var y = HORIZON + 4 + r() * 300; g.fillRect(r() * W, y, 30 + r() * 160, 1.5); }
    }
  }

  // foreground grass and cattails, swaying. Drawn every frame (cheap paths).
  var FG = null;
  function initForeground() {
    var r = rng(99), blades = [];
    for (var i = 0; i < 150; i++) {
      var x = r() * (W + 100) - 50, edge = Math.min(x, W - x);
      var h = 80 + r() * 180 + (edge < 420 ? (420 - edge) * 0.55 : 0);
      blades.push({ x: x, h: h, w: 6 + r() * 8, lean: (r() - 0.5) * 50, ph: r() * TAU, c: r(), cat: r() < 0.14 && h > 170 });
    }
    blades.sort(function (a, b) { return a.c - b.c; });
    FG = blades;
  }
  function drawForeground(g, t) {
    if (!FG) initForeground();
    var base = H + 10;
    // dark bank
    var bank = g.createLinearGradient(0, H - 150, 0, H);
    bank.addColorStop(0, 'rgba(18,16,28,0)'); bank.addColorStop(1, 'rgba(14,12,22,0.95)');
    g.fillStyle = bank; g.fillRect(0, H - 150, W, 150);
    for (var i = 0; i < FG.length; i++) {
      var b = FG[i], sway = Math.sin((t || 0) * 1.3 + b.ph) * 10 + b.lean;
      var tipX = b.x + sway, tipY = base - b.h;
      var shade = 18 + b.c * 34;
      g.fillStyle = 'rgb(' + (shade * 0.9 | 0) + ',' + (shade * 1.15 | 0) + ',' + (shade * 0.8 | 0) + ')';
      g.beginPath(); g.moveTo(b.x - b.w / 2, base);
      g.quadraticCurveTo(b.x + sway * 0.3 - b.w * 0.2, base - b.h * 0.55, tipX, tipY);
      g.quadraticCurveTo(b.x + sway * 0.3 + b.w * 0.2, base - b.h * 0.55, b.x + b.w / 2, base);
      g.fill();
      // rim light from the sunset
      g.strokeStyle = 'rgba(255,170,110,' + (0.18 + b.c * 0.25).toFixed(2) + ')'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(b.x + b.w * 0.3, base - 10); g.quadraticCurveTo(b.x + sway * 0.3 + b.w * 0.2, base - b.h * 0.55, tipX, tipY); g.stroke();
      if (b.cat) { // cattail head
        g.save(); g.translate(tipX, tipY + 30); g.rotate(sway * 0.004);
        var cg = g.createLinearGradient(-8, 0, 8, 0); cg.addColorStop(0, '#3b2416'); cg.addColorStop(0.5, '#7a4a2a'); cg.addColorStop(1, '#2c1a10');
        g.fillStyle = cg; g.beginPath(); g.ellipse(0, 0, 8, 30, 0, 0, TAU); g.fill();
        g.strokeStyle = '#2a2a1c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, -52); g.stroke();
        g.restore();
      }
    }
  }

  // ------------------------------------------------------------ ducks
  var DUCKS = {
    mallard: { head: ['#0f3d2c', '#1f7a4e', '#5fd08a'], ring: '#f4f1e8', breast: ['#5a2c1a', '#8a4a2a'], body: ['#8c8a86', '#c9c3b6'], back: '#5b4a3c', bill: '#e8b730', spec: '#3f5fd8', tail: '#2a2622', points: 100, speed: 1 },
    teal: { head: ['#4a2014', '#8a3a1e', '#c7643a'], ring: null, breast: ['#c9a77d', '#e4c9a0'], body: ['#7f8489', '#b7bcc0'], back: '#4f5458', bill: '#2b2b2e', spec: '#26a35a', tail: '#3a3530', points: 150, speed: 1.25, eyePatch: '#1f7a55' },
    golden: { head: ['#6e3d00', '#d68a00', '#ffd85a'], ring: '#fff6d0', breast: ['#a85f00', '#e6a01c'], body: ['#d9a52a', '#ffe08a'], back: '#9a6a12', bill: '#ff8a2a', spec: '#fff0b0', tail: '#7a4f0c', points: 500, speed: 1.7, glow: true }
  };

  function wingPath(g, len, phase, near, d) {
    // phase: -1 (down) .. 1 (up); wing drawn from the shoulder at (0,0) pointing back/up
    var up = phase, ang = 0.18 + up * 0.92;             // up=1: raised over the back, up=-1: swept down
    var fore = 0.42 + 0.58 * Math.abs(up);                 // wing points at the viewer mid-stroke
    g.save(); g.rotate(ang); g.scale(fore * (near ? 1 : 0.92), near ? 1 : 0.85);
    var wg = g.createLinearGradient(0, 0, -len, -len * 0.2);
    wg.addColorStop(0, near ? d.body[1] : d.body[0]);
    wg.addColorStop(0.55, near ? d.back : shadeHex(d.back, -20));
    wg.addColorStop(1, near ? '#3a3330' : '#2a2422');
    g.fillStyle = wg;
    g.beginPath(); g.moveTo(8, 6);
    g.bezierCurveTo(-len * 0.3, -len * 0.42, -len * 0.75, -len * 0.42, -len, -len * 0.18);
    // scalloped primaries
    var n = 7;
    for (var i = 0; i < n; i++) {
      var t0 = i / n, t1 = (i + 1) / n;
      var x0 = lerp(-len, -len * 0.25, t0), y0 = lerp(-len * 0.18, len * 0.1, t0);
      var x1 = lerp(-len, -len * 0.25, t1), y1 = lerp(-len * 0.18, len * 0.1, t1);
      g.quadraticCurveTo((x0 + x1) / 2 - 6, (y0 + y1) / 2 + 12, x1, y1);
    }
    g.quadraticCurveTo(0, len * 0.16, 8, 6);
    g.fill();
    // speculum (bright patch on the secondaries)
    if (near) {
      g.fillStyle = d.spec; g.globalAlpha = 0.9;
      g.beginPath(); g.moveTo(-len * 0.28, len * 0.03); g.lineTo(-len * 0.5, -len * 0.06); g.lineTo(-len * 0.52, len * 0.02); g.lineTo(-len * 0.3, len * 0.1); g.closePath(); g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
      for (i = 1; i < 6; i++) { var fx = -len * (0.35 + i * 0.1); g.beginPath(); g.moveTo(fx + 10, -len * 0.05); g.lineTo(fx, len * 0.04 - i * 2); g.stroke(); }
    }
    g.restore();
  }

  function shadeHex(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) + amt, gg = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
    r = Math.max(0, Math.min(255, r)); gg = Math.max(0, Math.min(255, gg)); b = Math.max(0, Math.min(255, b));
    return 'rgb(' + r + ',' + gg + ',' + b + ')';
  }

  // Draw a duck facing right, centred at origin, body length ~ 150 units.
  function drawDuck(g, kind, flap, opts) {
    var d = DUCKS[kind] || DUCKS.mallard; opts = opts || {};
    var phase = Math.sin(flap * TAU);
    g.save();
    if (d.glow) {
      var gl = g.createRadialGradient(0, 0, 10, 0, 0, 150);
      gl.addColorStop(0, 'rgba(255,230,120,0.45)'); gl.addColorStop(1, 'rgba(255,200,80,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 150, 0, TAU); g.fill();
    }
    // far wing
    g.save(); g.translate(-6, -16); wingPath(g, 120, phase, false, d); g.restore();
    // tail
    g.fillStyle = d.tail;
    g.beginPath(); g.moveTo(-58, -6); g.lineTo(-96, -16); g.lineTo(-92, 2); g.lineTo(-58, 10); g.closePath(); g.fill();
    g.fillStyle = '#f2efe8'; g.beginPath(); g.moveTo(-80, -10); g.lineTo(-96, -14); g.lineTo(-90, -4); g.closePath(); g.fill();
    // feet tucked
    g.fillStyle = '#f08a2a';
    g.beginPath(); g.ellipse(-40, 22, 12, 5, 0.3, 0, TAU); g.fill();
    // body
    var bg = g.createLinearGradient(0, -32, 0, 34);
    bg.addColorStop(0, d.back); bg.addColorStop(0.35, d.body[0]); bg.addColorStop(1, d.body[1]);
    g.fillStyle = bg;
    g.beginPath(); g.ellipse(-8, 0, 66, 30, -0.04, 0, TAU); g.fill();
    // fine flank barring
    g.strokeStyle = 'rgba(40,30,25,0.18)'; g.lineWidth = 1.2;
    for (var i = -50; i < 30; i += 7) { g.beginPath(); g.moveTo(i, -6); g.quadraticCurveTo(i + 4, 8, i + 1, 22); g.stroke(); }
    // breast
    var brg = g.createRadialGradient(40, 4, 4, 40, 4, 40);
    brg.addColorStop(0, d.breast[1]); brg.addColorStop(1, d.breast[0]);
    g.fillStyle = brg; g.beginPath(); g.ellipse(36, 4, 30, 26, 0.2, 0, TAU); g.fill();
    // neck + head
    g.save(); g.translate(58, -22);
    var hg = g.createRadialGradient(10, -10, 2, 6, -4, 34);
    hg.addColorStop(0, d.head[2]); hg.addColorStop(0.45, d.head[1]); hg.addColorStop(1, d.head[0]);
    g.fillStyle = hg;
    g.beginPath(); g.moveTo(-26, 26); g.quadraticCurveTo(-14, 0, -2, -14); g.quadraticCurveTo(8, -26, 22, -20);
    g.quadraticCurveTo(36, -12, 32, 2); g.quadraticCurveTo(26, 12, 10, 12); g.quadraticCurveTo(0, 20, -4, 30); g.closePath(); g.fill();
    if (d.eyePatch) { g.fillStyle = d.eyePatch; g.beginPath(); g.ellipse(14, -8, 14, 6, -0.3, 0, TAU); g.fill(); }
    if (d.ring) { g.strokeStyle = d.ring; g.lineWidth = 4; g.beginPath(); g.moveTo(-18, 20); g.quadraticCurveTo(-8, 22, 0, 18); g.stroke(); }
    // bill
    var blg = g.createLinearGradient(30, -4, 56, 6);
    blg.addColorStop(0, d.bill); blg.addColorStop(1, shadeHex(d.bill.length === 7 ? d.bill : '#e8b730', -40));
    g.fillStyle = blg;
    g.beginPath(); g.moveTo(28, -6); g.quadraticCurveTo(46, -8, 56, -1); g.quadraticCurveTo(58, 4, 50, 6); g.quadraticCurveTo(40, 6, 28, 4); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(53, 0, 1.8, 0, TAU); g.fill();
    // eye
    g.fillStyle = '#120c08'; g.beginPath(); g.arc(16, -8, 4.2, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(17.4, -9.4, 1.4, 0, TAU); g.fill();
    if (opts.hit) { // dizzy x eyes
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(12, -12); g.lineTo(20, -4); g.moveTo(20, -12); g.lineTo(12, -4); g.stroke();
    }
    g.restore();
    // near wing
    g.save(); g.translate(4, -12); wingPath(g, 128, phase, true, d); g.restore();
    g.restore();
  }

  // feather particle
  function drawFeather(g, x, y, rot, s, color) {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
    g.fillStyle = color;
    g.beginPath(); g.moveTo(0, -14); g.quadraticCurveTo(7, -4, 0, 14); g.quadraticCurveTo(-7, -4, 0, -14); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -14); g.lineTo(0, 16); g.stroke();
    g.restore();
  }

  // ------------------------------------------------------------ HUD pieces (TV)
  function woodPanel(g, x, y, w, h, r) {
    var wg = g.createLinearGradient(x, y, x, y + h);
    wg.addColorStop(0, '#6b4024'); wg.addColorStop(0.5, '#4a2a16'); wg.addColorStop(1, '#2e190c');
    g.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(g, x + 4, y + 6, w, h, r); g.fill();
    g.fillStyle = wg; roundRect(g, x, y, w, h, r); g.fill();
    g.save(); roundRect(g, x, y, w, h, r); g.clip();
    var rr = rng((x * 7 + y) | 0);
    g.strokeStyle = 'rgba(255,210,160,0.08)'; g.lineWidth = 2;
    for (var i = 0; i < 9; i++) { var yy = y + rr() * h; g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + w * 0.3, yy - 6, x + w * 0.6, yy + 6, x + w, yy); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(255,214,150,0.5)'; g.lineWidth = 2; roundRect(g, x + 4, y + 4, w - 8, h - 8, r - 3); g.stroke();
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function shell(g, x, y, s, spent) {
    g.save(); g.translate(x, y); g.scale(s, s);
    var body = g.createLinearGradient(-10, 0, 10, 0);
    body.addColorStop(0, spent ? '#3a2a2a' : '#8f1d1d'); body.addColorStop(0.45, spent ? '#5a4040' : '#e0443a'); body.addColorStop(1, spent ? '#2a1a1a' : '#6a1010');
    g.fillStyle = body; roundRect(g, -10, -30, 20, 44, 5); g.fill();
    var brass = g.createLinearGradient(-11, 0, 11, 0);
    brass.addColorStop(0, '#8a6a20'); brass.addColorStop(0.45, '#f4d77a'); brass.addColorStop(1, '#6a4e14');
    g.fillStyle = spent ? '#4a4030' : brass; g.fillRect(-11, 12, 22, 14);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-11, 22, 22, 3);
    g.restore();
  }
  function duckIcon(g, x, y, s, state) { // state: 0 pending, 1 hit, 2 missed
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = state === 1 ? '#ffd45a' : state === 2 ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.65)';
    g.beginPath(); g.ellipse(0, 4, 16, 9, 0, 0, TAU); g.fill();
    g.beginPath(); g.arc(13, -6, 7, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(18, -7); g.lineTo(27, -4); g.lineTo(18, -2); g.fill();
    g.beginPath(); g.moveTo(-14, 2); g.lineTo(-22, -4); g.lineTo(-18, 8); g.fill();
    g.restore();
  }

  // ------------------------------------------------------------ phone overlay: gloved hand + shotgun
  // Drawn for a landscape or portrait phone screen of size w x h, aiming at (cx, cy).
  function drawGun(g, w, h, kick, flash) {
    kick = kick || 0; flash = flash || 0;
    var s = Math.min(w, h) / 720;              // scale relative to a 720px short side
    var cx = w / 2, cy = h / 2;
    g.save();
    g.translate(kick * 34 * s, kick * 70 * s);  // recoil pushes the gun back and down
    var mx = cx + 34 * s, my = cy + 92 * s;     // muzzle: just under the crosshair
    var bx = mx + 760 * s, by = my + 520 * s;    // breech: off-screen bottom-right
    var ang = Math.atan2(by - my, bx - mx), len = Math.hypot(bx - mx, by - my);
    g.translate(mx, my); g.rotate(ang - kick * 0.1);
    var near = 170 * s, far = 30 * s;
    function bw(t) { return lerp(far, near, t); }

    if (flash > 0) {
      g.save(); g.globalCompositeOperation = 'lighter';
      var fr = 170 * s * flash;
      var fg = g.createRadialGradient(-14 * s, 0, 0, -14 * s, 0, fr);
      fg.addColorStop(0, 'rgba(255,255,235,1)'); fg.addColorStop(0.22, 'rgba(255,214,120,0.95)'); fg.addColorStop(0.6, 'rgba(255,120,40,0.35)'); fg.addColorStop(1, 'rgba(255,80,20,0)');
      g.fillStyle = fg; g.beginPath(); g.arc(-14 * s, 0, fr, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,242,205,0.9)';
      for (var k = 0; k < 7; k++) { var a = Math.PI + (k - 3) * 0.3; g.beginPath(); g.moveTo(-6 * s, 0); g.lineTo(Math.cos(a) * fr * 1.15, Math.sin(a) * fr * 0.75); g.lineTo(Math.cos(a + 0.09) * fr * 0.4, Math.sin(a + 0.09) * fr * 0.3); g.closePath(); g.fill(); }
      g.restore();
    }

    // two barrels side by side, blued steel with a sky reflection
    function barrel(y0a, y0b, y1a, y1b) {
      g.beginPath(); g.moveTo(0, y0a); g.lineTo(len, y1a); g.lineTo(len, y1b); g.lineTo(0, y0b); g.closePath();
    }
    barrel(-far, 0, -near, 0);
    var sg = g.createLinearGradient(0, -near * 0.5, 0, 0);
    g.fillStyle = steel(g, -near, 0); g.fill();
    barrel(0, far, 0, near);
    g.fillStyle = steel(g, 0, near); g.fill();
    function steel(g, a, b) {
      var gr = g.createLinearGradient(len * 0.6, a * 0.6, len * 0.6, b * 0.6);
      gr.addColorStop(0, '#07090c'); gr.addColorStop(0.28, '#2c343e'); gr.addColorStop(0.46, '#a8b6c6'); gr.addColorStop(0.55, '#5d6874'); gr.addColorStop(0.8, '#1a2027'); gr.addColorStop(1, '#050608');
      return gr;
    }
    // warm sunset glint along the top of each barrel
    g.strokeStyle = 'rgba(255,190,140,0.35)'; g.lineWidth = 3 * s;
    g.beginPath(); g.moveTo(4 * s, -far * 0.55); g.lineTo(len, -near * 0.55); g.moveTo(4 * s, far * 0.45); g.lineTo(len, near * 0.45); g.stroke();
    // muzzles
    g.fillStyle = '#1b2026';
    g.beginPath(); g.ellipse(0, -far / 2, 7 * s, far / 2, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(0, far / 2, 7 * s, far / 2, 0, 0, TAU); g.fill();
    g.fillStyle = '#030304';
    g.beginPath(); g.ellipse(0, -far / 2, 4.5 * s, far / 2.6, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(0, far / 2, 4.5 * s, far / 2.6, 0, 0, TAU); g.fill();
    // vent rib between the barrels + brass bead
    g.fillStyle = '#161b21';
    g.beginPath(); g.moveTo(2 * s, -3 * s); g.lineTo(len, -12 * s); g.lineTo(len, 12 * s); g.lineTo(2 * s, 3 * s); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(190,200,215,0.28)'; g.lineWidth = 1.2 * s;
    for (var i = 1; i < 34; i++) { var tt = i / 34, tx = tt * len, hw = lerp(3, 12, tt) * s; g.beginPath(); g.moveTo(tx, -hw); g.lineTo(tx, hw); g.stroke(); }
    var bead = g.createRadialGradient(5 * s, -2 * s, 0, 6 * s, 0, 7 * s);
    bead.addColorStop(0, '#fff6c8'); bead.addColorStop(0.5, '#dcae46'); bead.addColorStop(1, '#6a4a10');
    g.fillStyle = bead; g.beginPath(); g.arc(7 * s, 0, 6.5 * s, 0, TAU); g.fill();

    // walnut forend
    var f0 = 0.4 * len, f1 = 0.74 * len;
    g.beginPath();
    g.moveTo(f0, -bw(0.4) * 1.16); g.quadraticCurveTo((f0 + f1) / 2, -bw(0.57) * 1.24, f1, -bw(0.74) * 1.2);
    g.lineTo(f1, bw(0.74) * 1.2); g.quadraticCurveTo((f0 + f1) / 2, bw(0.57) * 1.24, f0, bw(0.4) * 1.16); g.closePath();
    var wd = g.createLinearGradient(0, -bw(0.6) * 1.2, 0, bw(0.6) * 1.2);
    wd.addColorStop(0, '#1e0d05'); wd.addColorStop(0.22, '#5e2e14'); wd.addColorStop(0.45, '#a05a2a'); wd.addColorStop(0.6, '#7a3c1a'); wd.addColorStop(1, '#170903');
    g.fillStyle = wd; g.fill();
    g.save(); g.clip();
    g.strokeStyle = 'rgba(30,12,4,0.32)'; g.lineWidth = 1.5 * s;
    for (i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(f0, i * 14 * s); g.bezierCurveTo(f0 + 80 * s, i * 15 * s + 12 * s, f1 - 80 * s, i * 16 * s - 10 * s, f1, i * 18 * s); g.stroke(); }
    g.strokeStyle = 'rgba(255,200,150,0.18)'; g.lineWidth = 2 * s;
    g.beginPath(); g.moveTo(f0, -bw(0.4) * 0.25); g.lineTo(f1, -bw(0.74) * 0.25); g.stroke();
    g.restore();
    // steel receiver at the breech end
    var r0 = 0.9 * len;
    g.beginPath(); g.moveTo(r0, -bw(0.9) * 1.12); g.lineTo(len + 30 * s, -near * 1.2); g.lineTo(len + 30 * s, near * 1.2); g.lineTo(r0, bw(0.9) * 1.12); g.closePath();
    var rg = g.createLinearGradient(0, -near, 0, near);
    rg.addColorStop(0, '#24272b'); rg.addColorStop(0.42, '#cdd2d8'); rg.addColorStop(0.56, '#858b92'); rg.addColorStop(1, '#141619');
    g.fillStyle = rg; g.fill();

    // left gloved hand wrapped round the forend
    var ht = 0.56, hx0 = ht * len, R = bw(ht) * 1.22;
    glove(g, hx0, R, s);
    g.restore();
  }

  // hand in the barrel frame: x along the gun toward the shooter, +y = lower side on screen
  function glove(g, x0, R, s) {
    var leather = function (y0, y1) {
      var lg = g.createLinearGradient(0, y0, 0, y1);
      lg.addColorStop(0, '#9a6a42'); lg.addColorStop(0.45, '#6b4426'); lg.addColorStop(1, '#2a180a');
      return lg;
    };
    // back of the hand + wrist, under the forend, running off-screen
    g.fillStyle = leather(R * 0.4, R * 3);
    g.beginPath();
    g.moveTo(x0 - R * 1.05, R * 0.62);
    g.bezierCurveTo(x0 - R * 1.3, R * 1.5, x0 - R * 0.6, R * 2.6, x0 + R * 0.2, R * 3.4);
    g.lineTo(x0 + R * 2.2, R * 3.4);
    g.bezierCurveTo(x0 + R * 1.6, R * 2.3, x0 + R * 1.2, R * 1.2, x0 + R * 0.95, R * 0.7);
    g.closePath(); g.fill();
    // knit cuff
    g.fillStyle = '#34402f';
    g.beginPath(); g.moveTo(x0 + R * 0.05, R * 2.9); g.lineTo(x0 + R * 1.85, R * 2.75); g.lineTo(x0 + R * 2.4, R * 3.6); g.lineTo(x0 + R * 0.1, R * 3.7); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 2.5 * s;
    for (var i = 0; i < 10; i++) { var t = i / 9; g.beginPath(); g.moveTo(x0 + R * (0.1 + t * 1.75), R * (2.9 - t * 0.15)); g.lineTo(x0 + R * (0.15 + t * 2.2), R * 3.7); g.stroke(); }
    // stitched seam on the back of the hand
    g.strokeStyle = 'rgba(235,205,165,0.4)'; g.setLineDash([5 * s, 5 * s]); g.lineWidth = 1.5 * s;
    g.beginPath(); g.moveTo(x0 - R * 0.6, R * 1.0); g.quadraticCurveTo(x0 + R * 0.1, R * 1.9, x0 + R * 0.7, R * 2.7); g.stroke(); g.setLineDash([]);

    // four fingers curling up over the forend; index finger nearest the muzzle
    for (i = 0; i < 4; i++) {
      var fx = x0 - R * 0.78 + i * R * 0.5, fw = R * (0.44 - i * 0.025), top = -R * (0.92 - i * 0.07);
      var fg = g.createLinearGradient(fx - fw / 2, 0, fx + fw / 2, 0);
      fg.addColorStop(0, '#2e1b0c'); fg.addColorStop(0.35, '#8e6040'); fg.addColorStop(0.6, '#a77450'); fg.addColorStop(1, '#2e1b0c');
      g.fillStyle = fg;
      g.beginPath();
      g.moveTo(fx - fw / 2, R * 0.95);
      g.bezierCurveTo(fx - fw * 0.62, R * 0.2, fx - fw * 0.55, top + fw * 0.4, fx - fw * 0.1, top);
      g.bezierCurveTo(fx + fw * 0.3, top - fw * 0.1, fx + fw * 0.55, top + fw * 0.3, fx + fw * 0.5, top + fw * 0.6);
      g.bezierCurveTo(fx + fw * 0.55, R * 0.2, fx + fw * 0.5, R * 0.6, fx + fw / 2, R * 0.95);
      g.closePath(); g.fill();
      // knuckle creases
      g.strokeStyle = 'rgba(20,10,4,0.55)'; g.lineWidth = 2 * s;
      [0.25, -0.35].forEach(function (k) { g.beginPath(); g.moveTo(fx - fw * 0.38, R * k); g.quadraticCurveTo(fx, R * k + 6 * s, fx + fw * 0.38, R * k); g.stroke(); });
      // fingertip sheen
      g.strokeStyle = 'rgba(255,220,180,0.32)'; g.lineWidth = 2.5 * s;
      g.beginPath(); g.moveTo(fx - fw * 0.1, top + fw * 0.15); g.quadraticCurveTo(fx + fw * 0.15, top + fw * 0.05, fx + fw * 0.3, top + fw * 0.35); g.stroke();
    }
    // thumb lying along the lower side toward the muzzle
    var tg = g.createLinearGradient(0, R * 0.55, 0, R * 1.2);
    tg.addColorStop(0, '#a77450'); tg.addColorStop(1, '#3a2412');
    g.fillStyle = tg;
    g.beginPath(); g.moveTo(x0 - R * 0.3, R * 1.25);
    g.bezierCurveTo(x0 - R * 0.9, R * 1.05, x0 - R * 1.5, R * 0.9, x0 - R * 1.75, R * 0.82);
    g.bezierCurveTo(x0 - R * 1.95, R * 0.75, x0 - R * 1.9, R * 0.55, x0 - R * 1.7, R * 0.56);
    g.bezierCurveTo(x0 - R * 1.3, R * 0.58, x0 - R * 0.8, R * 0.62, x0 - R * 0.2, R * 0.75);
    g.closePath(); g.fill();
  }

  function drawCrosshair(g, w, h, state) {
    // state: 'lock' (TV found), 'lost', 'hit', 'miss'
    var cx = w / 2, cy = h / 2, s = Math.min(w, h) / 720, c;
    c = state === 'lock' ? '#7dff9a' : state === 'hit' ? '#ffd45a' : state === 'lost' ? 'rgba(255,255,255,0.55)' : '#ff6a5a';
    g.save(); g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 6 * s;
    var r = 26 * s;
    function ring() { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.moveTo(cx - r - 14 * s, cy); g.lineTo(cx - r + 8 * s, cy); g.moveTo(cx + r - 8 * s, cy); g.lineTo(cx + r + 14 * s, cy); g.moveTo(cx, cy - r - 14 * s); g.lineTo(cx, cy - r + 8 * s); g.moveTo(cx, cy + r - 8 * s); g.lineTo(cx, cy + r + 14 * s); g.stroke(); }
    ring(); g.strokeStyle = c; g.lineWidth = 2.5 * s; ring();
    g.fillStyle = c; g.beginPath(); g.arc(cx, cy, 2.5 * s, 0, TAU); g.fill();
    g.restore();
  }

  var api = {
    W: W, H: H, HORIZON: HORIZON, DUCKS: DUCKS, rng: rng,
    drawBackground: drawBackground, drawClouds: drawClouds, cloud: cloud, drawForeground: drawForeground,
    drawDuck: drawDuck, drawFeather: drawFeather, woodPanel: woodPanel, roundRect: roundRect,
    shell: shell, duckIcon: duckIcon, drawGun: drawGun, drawCrosshair: drawCrosshair
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Art = api;
})(this);
