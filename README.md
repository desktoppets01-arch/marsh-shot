# Marsh Shot

An original duck shooting game for a TV and a phone.

- **TV:** open `index.html` (this site's home page) in the TV's browser. It shows the marsh, the ducks and a pairing code with a QR code.
- **Phone:** scan the QR code, or open `phone.html` and type the code. Allow the camera, hold the phone sideways, point it at the TV and tap to shoot.

The phone finds the four black-and-white corner squares on the TV with its camera and works out exactly where its crosshair falls on the screen. Shots travel to the TV over a direct WebRTC link (PeerJS), with an MQTT relay as a fallback. Only a random room code, aim positions and game events are sent.

All artwork and sounds are drawn and synthesised in code. Third-party libraries in `js/vendor/`: js-aruco2 (BSD), PeerJS (MIT), MQTT.js (MIT), qrcode-generator (MIT); their licence files are included.
