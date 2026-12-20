/* Registers the four Marsh Shot corner markers as a js-aruco2 dictionary. */
(function (root) {
  var AR = root.AR || (typeof require !== 'undefined' ? require('./vendor/aruco.js').AR : null);
  AR.DICTIONARIES.DUCK4 = { nBits: 16, tau: null, codeList: [[181, 50], [15, 154], [51, 45], [153, 70]] };
})(this);
