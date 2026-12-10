// Host bot for browser tests: creates a room, writes its code to /tmp/code.txt, starts the match when the page is ready.
import { io } from 'socket.io-client';
import fs from 'node:fs';
const s = io('http://localhost:3001', { transports: ['websocket'] });
const emit = (e, p) => new Promise(r => s.emit(e, p, r));
s.on('connect', async () => {
  const c = await emit('room:create', { name: 'Bot' });
  fs.writeFileSync('/tmp/code.txt', c.room.code);
  let started = false, readied = false;
  s.on('room:state', async r => {
    if (r.players.length === 2 && !readied) { readied = true; await emit('room:ready', { ready: true }); }
    if (!started && r.players.length === 2 && r.players.every(p => p.ready)) {
      started = true; const res = await emit('match:start', {}); console.log('bot start result', JSON.stringify(res));
    }
  });
  setInterval(() => s.emit('player:input', { x: -1.5, y: 0, z: 5.5, yaw: 0, pitch: 0 }), 100);
});
setTimeout(() => process.exit(0), 150000);
