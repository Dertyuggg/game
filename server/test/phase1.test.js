import { io } from 'socket.io-client';
import assert from 'node:assert';
const URL = process.env.URL || 'http://localhost:3001';
const emit = (s, e, p) => new Promise(r => s.emit(e, p, r));
const conn = () => new Promise(r => { const s = io(URL, { transports: ['websocket'] }); s.on('connect', () => r(s)); });

const a = await conn(), b = await conn(), c = await conn();
const created = await emit(a, 'room:create', { name: 'Host' });
assert(created.ok && /^[A-Z0-9]{5}$/.test(created.room.code)); console.log('create ok', created.room.code);
const bad = await emit(b, 'room:join', { code: 'ZZZZZ', name: 'X' });
assert(!bad.ok); console.log('bad code rejected');
const joined = await emit(b, 'room:join', { code: created.room.code.toLowerCase(), name: 'Guest' });
assert(joined.ok && joined.room.players.length === 2); console.log('join ok');
const full = await emit(c, 'room:join', { code: created.room.code, name: 'Third' });
assert(!full.ok && /full/.test(full.error)); console.log('third player rejected');
let early = await emit(a, 'match:start', {}); assert(!early.ok); console.log('start before ready rejected');
await emit(a, 'room:ready', { ready: true }); await emit(b, 'room:ready', { ready: true });
const guestStart = await emit(b, 'match:start', {}); assert(!guestStart.ok); console.log('non-host start rejected');
const started = new Promise(r => b.once('match:start', r));
const ok = await emit(a, 'match:start', {}); assert(ok.ok); await started; console.log('host start ok, both notified');
// reconnect
const a2 = await conn(); a.disconnect();
const re = await emit(a2, 'room:rejoin', { code: created.room.code, token: created.token });
assert(re.ok && re.playerId === created.playerId); console.log('reconnect with token ok');
console.log('ALL PHASE 1 SERVER TESTS PASSED'); process.exit(0);
