/* Marsh Shot - link between the TV page and the phone page.
   Two routes run side by side and messages are de-duplicated:
   1. WebRTC data channel (PeerJS public broker) - fastest, phone talks to TV directly on the Wi-Fi.
   2. MQTT over secure websockets on a free public broker - fallback if WebRTC can't connect.
   Only a random room code, aim positions and game events are sent. */
(function (root) {
  'use strict';
  var PREFIX = 'marshshot-v1-';
  var BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];
  var ALPH = 'ACDEFHJKMNPRTUVWXY3479';

  function makeCode() { var s = ''; for (var i = 0; i < 4; i++) s += ALPH[Math.floor(Math.random() * ALPH.length)]; return s; }
  function cleanCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); }

  function Link(role, code, handlers) {
    this.role = role; this.code = code; this.h = handlers || {};
    this.peer = null; this.conn = null; this.mq = null; this.mqOk = false; this.p2pOk = false;
    this.seen = {}; this.seenList = []; this.n = 0; this.closed = false;
    this.lastHeard = 0;
    this._startPeer(); this._startMqtt();
  }
  Link.prototype._status = function () {
    if (this.h.status) this.h.status({ p2p: this.p2pOk, relay: this.mqOk, heard: this.lastHeard });
  };
  Link.prototype._deliver = function (msg) {
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    if (msg.i) {
      if (this.seen[msg.i]) return;
      this.seen[msg.i] = 1; this.seenList.push(msg.i);
      if (this.seenList.length > 400) delete this.seen[this.seenList.shift()];
    }
    this.lastHeard = Date.now();
    if (this.h.message) this.h.message(msg);
  };

  // ---------- WebRTC via PeerJS
  Link.prototype._startPeer = function () {
    var self = this;
    if (typeof root.Peer !== 'function') return;
    var myId = this.role === 'tv' ? PREFIX + this.code : PREFIX + this.code + '-p' + Math.random().toString(36).slice(2, 8);
    try { this.peer = new root.Peer(myId, { debug: 0 }); } catch (e) { return; }
    this.peer.on('open', function () {
      if (self.role === 'phone') self._connectToTv();
    });
    this.peer.on('connection', function (c) { // TV side: phone dialled in
      self._useConn(c);
    });
    this.peer.on('error', function (err) {
      var type = err && err.type;
      if (type === 'unavailable-id' && self.role === 'tv' && self.h.codeTaken) { self.h.codeTaken(); return; }
      if (type === 'peer-unavailable' && self.role === 'phone') { setTimeout(function () { if (!self.closed && !self.p2pOk) self._connectToTv(); }, 3000); }
      if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'disconnected') {
        setTimeout(function () { try { if (!self.closed && self.peer && self.peer.disconnected) self.peer.reconnect(); } catch (e) {} }, 4000);
      }
    });
    this.peer.on('disconnected', function () {
      setTimeout(function () { try { if (!self.closed && self.peer && self.peer.disconnected && !self.peer.destroyed) self.peer.reconnect(); } catch (e) {} }, 3000);
    });
  };
  Link.prototype._connectToTv = function () {
    if (!this.peer || this.peer.destroyed) return;
    var c = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
    this._useConn(c);
  };
  Link.prototype._useConn = function (c) {
    var self = this;
    c.on('open', function () {
      if (self.conn && self.conn !== c) { try { self.conn.close(); } catch (e) {} }
      self.conn = c; self.p2pOk = true; self._status();
      if (self.h.open) self.h.open('p2p');
    });
    c.on('data', function (d) { self._deliver(d); });
    c.on('close', function () {
      if (self.conn === c) { self.conn = null; self.p2pOk = false; self._status(); }
      if (self.role === 'phone' && !self.closed) setTimeout(function () { if (!self.p2pOk) self._connectToTv(); }, 2000);
    });
    c.on('error', function () {});
  };

  // ---------- MQTT relay
  Link.prototype._startMqtt = function (idx) {
    var self = this; idx = idx || 0;
    if (!root.mqtt || this.closed) return;
    var url = BROKERS[idx % BROKERS.length];
    var client;
    try {
      client = root.mqtt.connect(url, { clientId: 'ms' + Math.random().toString(36).slice(2, 12), clean: true, connectTimeout: 6000, reconnectPeriod: 0, keepalive: 30 });
    } catch (e) { return; }
    var gaveUp = false;
    var t = setTimeout(function () { if (!self.mqOk) { gaveUp = true; try { client.end(true); } catch (e) {} self._startMqtt(idx + 1); } }, 7000);
    client.on('connect', function () {
      if (gaveUp) return;
      clearTimeout(t); self.mq = client; self.mqOk = true; self._status();
      client.subscribe(self._topic(self.role), { qos: 0 });
      if (self.h.open) self.h.open('relay');
    });
    client.on('message', function (topic, payload) {
      try { self._deliver(JSON.parse(payload.toString())); } catch (e) {}
    });
    client.on('close', function () {
      if (self.mq === client) { self.mq = null; self.mqOk = false; self._status(); }
      if (!gaveUp && !self.closed) { gaveUp = true; clearTimeout(t); setTimeout(function () { self._startMqtt(idx + 1); }, 2500); }
    });
    client.on('error', function () {});
  };
  Link.prototype._topic = function (toRole) { return 'marshshot/v1/' + this.code + '/' + toRole; };

  // important: send on every open route; otherwise use the fastest one
  Link.prototype.send = function (msg, important) {
    msg.i = this.role[0] + Date.now().toString(36) + (this.n++).toString(36);
    var sent = false;
    if (this.conn && this.p2pOk) { try { this.conn.send(msg); sent = true; } catch (e) {} }
    if ((!sent || important) && this.mq && this.mqOk) {
      try { this.mq.publish(this._topic(this.role === 'tv' ? 'phone' : 'tv'), JSON.stringify(msg), { qos: 0 }); sent = true; } catch (e) {}
    }
    return sent;
  };
  Link.prototype.close = function () {
    this.closed = true;
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    try { if (this.mq) this.mq.end(true); } catch (e) {}
  };

  root.MarshNet = { Link: Link, makeCode: makeCode, cleanCode: cleanCode };
})(this);
