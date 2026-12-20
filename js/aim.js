/* Marsh Shot - shared aiming maths and marker layout.
   Works in the browser (window.Aim) and in Node (module.exports). */
(function (root) {
  'use strict';

  // Four 4x4 ArUco codes (ids 0-3 of the standard 4x4 dictionary).
  // Hamming distance between any two, in any rotation, is at least 7.
  var CODES = [[181, 50], [15, 154], [51, 45], [153, 70]];

  function codeBits(id) {
    var b = CODES[id], s = '';
    for (var i = 0; i < 2; i++) s += b[i].toString(2).padStart(8, '0');
    return s; // 16 chars, row major
  }

  // Layout of the corner markers on the TV, in a 1920x1080 design space.
  // Each marker: black square of 6 cells (border + 4x4 data), with a white
  // quiet zone of 1 cell around it.
  var W = 1920, H = 1080;
  var CELL = 34;              // px per cell in design space
  var BLACK = CELL * 6;       // 180 px
  var PLAQUE = CELL * 8;      // 240 px incl. white margin
  var INSET = 14;             // gap from screen edge to plaque

  function plaqueOrigin(id) {
    // 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left
    var x = (id === 1 || id === 2) ? W - INSET - PLAQUE : INSET;
    var y = (id === 2 || id === 3) ? H - INSET - PLAQUE : INSET;
    return { x: x, y: y };
  }

  // TV-space corners of the black square, clockwise from top-left,
  // matching the order js-aruco returns for an unrotated marker.
  function markerCorners(id) {
    var o = plaqueOrigin(id), x = o.x + CELL, y = o.y + CELL, s = BLACK;
    return [{ x: x, y: y }, { x: x + s, y: y }, { x: x + s, y: y + s }, { x: x, y: y + s }];
  }

  function drawMarker(ctx, id) {
    var o = plaqueOrigin(id), bits = codeBits(id);
    ctx.save();
    // plaque: soft wooden rim, then white quiet zone
    ctx.fillStyle = '#2a1a10';
    roundRect(ctx, o.x - 6, o.y - 6, PLAQUE + 12, PLAQUE + 12, 14); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(o.x, o.y, PLAQUE, PLAQUE);
    ctx.fillStyle = '#000000';
    ctx.fillRect(o.x + CELL, o.y + CELL, BLACK, BLACK);
    ctx.fillStyle = '#ffffff';
    for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
      if (bits[r * 4 + c] === '1') ctx.fillRect(o.x + CELL * (2 + c), o.y + CELL * (2 + r), CELL, CELL);
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---- homography (DLT with Hartley normalisation, least squares) ----
  function normalise(pts) {
    var n = pts.length, mx = 0, my = 0, d = 0, i;
    for (i = 0; i < n; i++) { mx += pts[i].x; my += pts[i].y; }
    mx /= n; my /= n;
    for (i = 0; i < n; i++) d += Math.hypot(pts[i].x - mx, pts[i].y - my);
    d = d / n || 1;
    var s = Math.SQRT2 / d;
    return { T: [s, 0, -s * mx, 0, s, -s * my, 0, 0, 1], p: pts.map(function (q) { return { x: (q.x - mx) * s, y: (q.y - my) * s }; }) };
  }

  function solve(A, b) { // Gaussian elimination with partial pivoting, A n x n
    var n = b.length, i, j, k;
    for (i = 0; i < n; i++) {
      var piv = i;
      for (k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[piv][i])) piv = k;
      if (Math.abs(A[piv][i]) < 1e-12) return null;
      var t = A[i]; A[i] = A[piv]; A[piv] = t; t = b[i]; b[i] = b[piv]; b[piv] = t;
      for (k = i + 1; k < n; k++) {
        var f = A[k][i] / A[i][i];
        for (j = i; j < n; j++) A[k][j] -= f * A[i][j];
        b[k] -= f * b[i];
      }
    }
    var x = new Array(n);
    for (i = n - 1; i >= 0; i--) {
      var s = b[i];
      for (j = i + 1; j < n; j++) s -= A[i][j] * x[j];
      x[i] = s / A[i][i];
    }
    return x;
  }

  function mul3(a, b) {
    var r = new Array(9);
    for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++)
      r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    return r;
  }
  function inv3(m) {
    var a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], h = m[7], k = m[8];
    var A = e * k - f * h, B = -(d * k - f * g), C = d * h - e * g;
    var det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-15) return null;
    return [A / det, -(b * k - c * h) / det, (b * f - c * e) / det,
      B / det, (a * k - c * g) / det, -(a * f - c * d) / det,
      C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
  }

  // src[i] -> dst[i], n >= 4. Returns 3x3 row-major array.
  function homography(src, dst) {
    if (src.length < 4) return null;
    var ns = normalise(src), nd = normalise(dst);
    var AtA = [], Atb = [], i, j, k;
    for (i = 0; i < 8; i++) { AtA.push([0, 0, 0, 0, 0, 0, 0, 0]); Atb.push(0); }
    for (k = 0; k < src.length; k++) {
      var x = ns.p[k].x, y = ns.p[k].y, u = nd.p[k].x, v = nd.p[k].y;
      var rows = [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]];
      for (var r = 0; r < 2; r++) {
        var row = rows[r];
        for (i = 0; i < 8; i++) {
          for (j = 0; j < 8; j++) AtA[i][j] += row[i] * row[j];
          Atb[i] += row[i] * row[8];
        }
      }
    }
    var h = solve(AtA, Atb);
    if (!h) return null;
    var Hn = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
    var Tdi = inv3(nd.T);
    if (!Tdi) return null;
    var Hm = mul3(mul3(Tdi, Hn), ns.T);
    var s = Hm[8];
    return Hm.map(function (v) { return v / s; });
  }

  function apply(Hm, x, y) {
    var w = Hm[6] * x + Hm[7] * y + Hm[8];
    return { x: (Hm[0] * x + Hm[1] * y + Hm[2]) / w, y: (Hm[3] * x + Hm[4] * y + Hm[5]) / w };
  }

  // Given js-aruco markers (with .id, .corners in camera px), return the
  // camera->TV homography (TV in design px) and how many markers were used.
  function solveFromMarkers(markers) {
    var src = [], dst = [], used = {};
    for (var i = 0; i < markers.length; i++) {
      var m = markers[i];
      if (m.id < 0 || m.id > 3 || used[m.id]) continue;
      used[m.id] = 1;
      var tv = markerCorners(m.id);
      for (var c = 0; c < 4; c++) { src.push(m.corners[c]); dst.push(tv[c]); }
    }
    var n = Object.keys(used).length;
    if (!n) return null;
    var Hm = homography(src, dst);
    if (!Hm) return null;
    // sanity: reprojection error
    var err = 0;
    for (i = 0; i < src.length; i++) { var p = apply(Hm, src[i].x, src[i].y); err += Math.hypot(p.x - dst[i].x, p.y - dst[i].y); }
    err /= src.length;
    return { H: Hm, count: n, err: err };
  }

  var api = {
    W: W, H: H, CODES: CODES, CELL: CELL, PLAQUE: PLAQUE, INSET: INSET,
    codeBits: codeBits, plaqueOrigin: plaqueOrigin, markerCorners: markerCorners,
    drawMarker: drawMarker, homography: homography, apply: apply, inv3: inv3,
    solveFromMarkers: solveFromMarkers, roundRect: roundRect
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Aim = api;
})(this);
