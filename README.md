# Our Little Arena: Phase 1

## Install
    cd server && npm install
    cd ../client && npm install

## Run (two terminals)
    cd server && npm run dev             # http://localhost:3001 (copy .env.example to .env if needed)
    cd client && npm run dev             # http://localhost:5173

## Test
1. Automated server test (server must be running): `cd server && npm test`
2. Manual: open http://localhost:5173 in two browser windows (one private).
   Window A: Create private room, copy the code. Window B: Join room, enter code.
   Both ready up, host presses Start match. Refresh a window: it rejoins automatically.

## Deploy
- Railway (server): root `server`, start `npm start`, env `CLIENT_ORIGIN=https://your-app.vercel.app`
- Vercel (client): root `client`, env `VITE_SERVER_URL=https://your-server.up.railway.app`

## Known limitations
- Starting a match shows a placeholder screen; the 3D world is Phase 2.
- Rooms live in server memory and are lost on server restart.
- Tested with scripted Socket.IO clients and a production build, not yet in two real browsers.
