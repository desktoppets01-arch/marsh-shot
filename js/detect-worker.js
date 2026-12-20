/* Marsh Shot - runs marker detection off the main thread on the phone. */
importScripts('vendor/cv.js', 'vendor/aruco.js', 'duckdict.js', 'aim.js');
var detector = new AR.Detector({ dictionaryName: 'DUCK4', maxHammingDistance: 3 });
onmessage = function (e) {
  var m = e.data, t0 = Date.now();
  var markers = detector.detectImage(m.w, m.h, new Uint8ClampedArray(m.buf));
  var sol = Aim.solveFromMarkers(markers), aim = null;
  if (sol) {
    var p = Aim.apply(sol.H, m.w / 2, m.h / 2);
    // err is the corner fit error in TV pixels (of 1920); reject wild fits
    if (sol.err < 25 && isFinite(p.x) && isFinite(p.y) && p.x > -400 && p.x < 2320 && p.y > -400 && p.y < 1480) aim = { x: p.x, y: p.y };
  }
  postMessage({ id: m.id, ms: Date.now() - t0, ids: markers.map(function (k) { return k.id; }), aim: aim, buf: m.buf }, [m.buf]);
};
