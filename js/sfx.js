/* Marsh Shot - all sounds are synthesised with Web Audio (no audio files). */
(function (root) {
  'use strict';
  var ctx = null, master = null, noiseBuf = null;

  function ensure() {
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      var len = ctx.sampleRate * 1.5; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function noise(t, dur, f0, f1, q, vol, type) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.Q.value = q || 0.7;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    var g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  function tone(t, dur, f0, f1, vol, type) {
    var o = ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }

  var api = {
    unlock: function () { ensure(); },
    shot: function () { // shotgun boom: crack + body + tail
      if (!ensure()) return; var t = ctx.currentTime;
      noise(t, 0.05, 9000, 3000, 0.5, 1.0, 'highpass');
      noise(t, 0.35, 2600, 120, 0.9, 1.0);
      tone(t, 0.25, 140, 40, 0.9, 'sine');
      noise(t + 0.04, 0.9, 900, 80, 0.5, 0.35);       // room echo
    },
    pump: function () { // break-open clack
      if (!ensure()) return; var t = ctx.currentTime;
      noise(t, 0.04, 3000, 1500, 4, 0.6, 'bandpass'); noise(t + 0.09, 0.05, 2200, 1200, 4, 0.5, 'bandpass');
    },
    empty: function () { if (!ensure()) return; var t = ctx.currentTime; noise(t, 0.03, 4000, 2500, 6, 0.4, 'bandpass'); },
    quack: function (pitch) {
      if (!ensure()) return; var t = ctx.currentTime, p = pitch || 1;
      for (var k = 0; k < 2; k++) {
        var tt = t + k * 0.16, o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(420 * p, tt); o.frequency.linearRampToValueAtTime(300 * p, tt + 0.12);
        var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100 * p; f.Q.value = 3;
        var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.35, tt + 0.015); g.gain.exponentialRampToValueAtTime(0.001, tt + 0.13);
        o.connect(f); f.connect(g); g.connect(master); o.start(tt); o.stop(tt + 0.15);
      }
    },
    hit: function () { if (!ensure()) return; var t = ctx.currentTime; tone(t, 0.12, 220, 90, 0.5, 'triangle'); noise(t, 0.2, 3000, 600, 1, 0.4); },
    splash: function () { if (!ensure()) return; var t = ctx.currentTime; noise(t, 0.6, 2500, 300, 0.8, 0.5); noise(t + 0.05, 0.4, 5000, 1500, 0.5, 0.2, 'highpass'); },
    chime: function (up) { // hit confirmation on the phone
      if (!ensure()) return; var t = ctx.currentTime; tone(t, 0.18, up ? 880 : 660, up ? 1320 : 990, 0.25, 'triangle');
    },
    miss: function () { if (!ensure()) return; var t = ctx.currentTime; tone(t, 0.22, 300, 180, 0.18, 'triangle'); },
    fanfare: function (good) {
      if (!ensure()) return; var t = ctx.currentTime;
      var notes = good ? [523, 659, 784, 1047] : [440, 392, 349, 262];
      notes.forEach(function (f, i) { tone(t + i * 0.13, 0.3, f, f, 0.22, 'triangle'); tone(t + i * 0.13, 0.3, f * 2, f * 2, 0.05, 'sine'); });
    },
    escape: function () { if (!ensure()) return; var t = ctx.currentTime; tone(t, 0.35, 500, 900, 0.12, 'sine'); }
  };
  root.Sfx = api;
})(this);
