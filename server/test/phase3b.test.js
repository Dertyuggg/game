// Two passive bots: zombies must attack, players go down, match ends, rematch returns to lobby.
import { io } from 'socket.io-client';
import assert from 'node:assert';
const URL = process.env.URL || 'http://localhost:3001';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const emit = (s, e, p) => new Promise(r => s.emit(e, p, r));
const conn = () => new Promise(r => { const s = io(URL, { transports: ['websocket'] }); s.on('connect', () => r(s)); });
const T0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s]`, ...a);

const a = await conn(), b = await conn();
const c = await emit(a, 'room:create', { name: 'Alice' });
await emit(b, 'room:join', { code: c.room.code, name: 'Bob' });
await emit(a, 'room:ready', { ready: true }); await emit(b, 'room:ready', { ready: true });
let dmg = 0, downs = [], ended = null, snap = null, roomState = null;
a.on('player:damage', () => dmg++); a.on('player:down', d => { downs.push(d.name); log('down:', d.name); });
a.on('match:end', d => { ended = d; }); a.on('match:snapshot', s => { snap = s; }); a.on('room:state', s => { roomState = s; });
await emit(a, 'match:start', {});
setInterval(() => { a.emit('player:input', { x: -1.5, y: 0, z: 5.5, yaw: 0, pitch: 0 }); b.emit('player:input', { x: 1.5, y: 0, z: 5.5, yaw: 0, pitch: 0 }); }, 100);
for (let i = 0; i < 1500 && !ended; i++) await sleep(100);
assert(ended, 'match should end once both players are down');
log('match ended', JSON.stringify(ended));
assert(dmg >= 6, 'zombies dealt damage'); assert.equal(downs.length, 2); assert.equal(ended.round, 1);
// zombies reached the players: check a snapshot saw one in melee range at some point is implied by damage events
let r = await emit(a, 'match:rematch', {}); assert(r.ok, 'rematch accepted'); await sleep(300);
assert.equal(roomState.status, 'lobby'); assert(roomState.players.every(p => !p.ready));
log('back in lobby after rematch');
console.log('\nPHASE 3B SERVER TEST PASSED'); process.exit(0);
