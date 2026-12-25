# Monza Karting — multiplayer prototype

## Files
- `game.html` — original Monza Karting game with a third online mode and room lobby.
- `server.js` — Node.js + Socket.IO room server (4 players per room).
- `package.json` — server dependencies.

## Run locally
1. Install Node.js 18 or newer.
2. In this folder run `npm install`.
3. Run `npm start`.
4. Open `http://localhost:3000` in a browser.
5. For a second local test, open the same address in another browser/device on the same Wi-Fi using the host computer's LAN IP and port 3000.

## Internet deployment
Deploy this folder to a Node.js host that supports persistent WebSocket connections (for example Render, Railway, Fly.io, or a VPS). Use the generated HTTPS URL to open the game. The HTML and Socket.IO client are served from the same origin.

## Prototype notes
- Rooms use four-digit invite codes and allow up to four players.
- The room creator is host and can start once at least two players are present.
- Player positions are broadcast over Socket.IO.
- This is an early prototype: physics are client-side, and server-side anti-cheat, reconnect/resume, authoritative collision handling, matchmaking, and persistent accounts are not implemented yet.
- Keep the original HTML backup; this package does not overwrite it.
