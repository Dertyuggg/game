// Plays a real match against the running server with two bot clients on the Open Plain.
import { io } from 'socket.io-client';
import assert from 'node:assert';
import { terrainHeight, PLATES } from '../src/game/MapData.js';

const URL = process.env.URL || 'http://localhost:3001';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const emit = (s, e, p) => new Promise(r => s.emit(e, p, r));
const conn = () => new Promise(r => { const s = io(URL, { transports: ['websocket'] }); s.on('connect', () => r(s)); });
const T0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s]`, ...a);

const a = await conn(), b = await conn();
const created = await emit(a, 'room:create', { name: 'Alice' });
const joined = await emit(b, 'room:join', { code: created.room.code, name: 'Bob' });
const idA = created.playerId;
await emit(a, 'room:ready', { ready: true }); await emit(b, 'room:ready', { ready: true });

const ev = { damage: 0, down: [], respawn: [], hits: 0, kills: 0, rounds: [], completes: [] };
let snap = null;
a.on('match:snapshot', s => { snap = s; });
a.on('round:start', d => { ev.rounds.push(d); log('round:start', d.round, 'zombies', d.count, d.line); });
a.on('round:complete', d => { ev.completes.push(d); log('round:complete', d.round); });
a.on('player:damage', () => ev.damage++);
a.on('player:down', d => { ev.down.push(d.name); log('player down', d.name); });
a.on('player:respawn', d => ev.respawn.push(d.id));
a.on('fx:hit', d => { if (d.by === idA) { ev.hits++; if (d.k) ev.kills++; } });
a.on('match:end', d => { log('match ended unexpectedly:', JSON.stringify(d)); });

assert((await emit(a, 'match:start', {})).ok);
log('match started');

const me = () => snap?.p.find(p => p.id === idA);
let seq = 1, pos = { x: -4.5, z: 5.5 };
const sendInput = (s, p) => s.emit('player:input', { x: p.x, y: terrainHeight(p.x, p.z), z: p.z, yaw: 0, pitch: 0 });
setInterval(() => { sendInput(a, pos); sendInput(b, { x: 4.5, z: 5.5 }); }, 100);

function shootAt(tx, ty, tz) {
  const py = terrainHeight(pos.x, pos.z);
  const o = [pos.x, py + 1.65, pos.z];
  let d = [tx - o[0], ty - o[1], tz - o[2]];
  const l = Math.hypot(...d);
  d = d.map(v => v / l);
  a.emit('weapon:shoot', { seq: seq++, o, d, ads: false });
}

let shooting = true;
setInterval(() => {
  if (!snap || !shooting) return;
  const w = me()?.w[me().cur];
  if (w && w[1] <= 1 && !w[3]) a.emit('weapon:reload', {});
  const targets = snap.z.filter(z => z[5] !== 2);
  if (!targets.length) return;
  targets.sort((p, q) => Math.hypot(p[2] - pos.x, p[3] - pos.z) - Math.hypot(q[2] - pos.x, q[3] - pos.z));
  const tz = targets[0];
  const dx = tz[2] - pos.x, dz = tz[3] - pos.z, d = Math.hypot(dx, dz);
  // Move within clear line of sight (~8m away from target, circling around generator if needed)
  if (d > 10) {
    pos.x += (dx / d) * 0.45;
    pos.z += (dz / d) * 0.45;
    if (Math.hypot(pos.x, pos.z) < 3.6) { pos.x += (-dz / d) * 1.2; pos.z += (dx / d) * 1.2; }
  }
  shootAt(tz[2], terrainHeight(tz[2], tz[3]) + 1.5, tz[3]);
}, 90);

async function waitFor(fn, ms, what) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (fn()) return; await sleep(100); }
  throw new Error('timeout waiting for ' + what);
}

await waitFor(() => ev.rounds.length >= 1, 10000, 'round 1 start');
assert.equal(ev.rounds[0].round, 1);
assert.equal(ev.rounds[0].count, 6);
await waitFor(() => snap.z.length > 0, 15000, 'zombies to spawn');
log('zombies spawned:', snap.z.length);
await waitFor(() => ev.completes.length >= 1, 90000, 'round 1 to complete');
shooting = false;
log('round 1 done. hits', ev.hits, 'kills', ev.kills, 'points', me().pts, 'genHp', snap.gen?.hp);
assert(ev.kills >= 6, 'killed all six zombies');
assert(me().pts >= 500 + 6 * 50, 'earned points');

// --- supply crate weapon buys ---
const ptsBefore = me().pts;
const farPlate = PLATES.find(pl => Math.hypot(pl.x - pos.x, pl.z - pos.z) > 6);
let r = await emit(a, 'world:wall-buy', { id: farPlate.id });
assert(!r.ok && /far/i.test(r.error), 'buying from across the pad is rejected');
log('far buy rejected:', r.error);

const smgPlate = PLATES.find(x => x.id === 'plate-smg');
// Walk to West Farmhouse east doorway (-50, 22), then inside to the SMG wall plate (-58.4, 22)
const walkTo = async (tx, tz) => {
  for (let step = 0; step < 120; step++) {
    const dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz);
    if (d < 0.8) break;
    pos.x += (dx / d) * Math.min(d, 0.9);
    pos.z += (dz / d) * Math.min(d, 0.9);
    await sleep(110);
  }
};
await walkTo(-50, 22);
await walkTo(smgPlate.x + 1.4, smgPlate.z);
await sleep(250);
r = await emit(a, 'world:wall-buy', { id: 'plate-smg' });
assert(r.ok && r.kind === 'weapon', 'bought SMG: ' + JSON.stringify(r));
await sleep(150);
assert.equal(me().pts, ptsBefore - 600);
assert.equal(me().w[1][0], 'smg');
assert.equal(me().cur, 1);
log('bought SMG, points', ptsBefore, '->', me().pts);

r = await emit(a, 'world:wall-buy', { id: 'plate-smg' });
assert(!r.ok && /full/i.test(r.error), 'ammo already full is rejected');
log('full ammo rejected:', r.error);

await sleep(1200);
for (let i = 0; i < 10; i++) { shootAt(pos.x, 8, pos.z); await sleep(90); }
await sleep(300);
const magAfter = me().w[1][1];
log('SMG mag after shooting', magAfter);
assert(magAfter < 32);

const pts2 = me().pts;
r = await emit(a, 'world:wall-buy', { id: 'plate-smg' });
assert(r.ok && r.kind === 'ammo', 'rebuy gives ammo');
await sleep(150);
assert.equal(me().pts, pts2 - 300);
assert.equal(me().w[1][1], 32);
assert.equal(me().w[1][2], 160);
log('rebuy refilled ammo for 300:', JSON.stringify(me().w[1]));

r = await emit(a, 'world:wall-buy', { id: 'plate-sniper' });
assert(!r.ok, 'sniper out of reach / too expensive');
log('sniper buy:', r.error);

await waitFor(() => ev.rounds.length >= 2, 20000, 'round 2 start');
assert.equal(ev.rounds[1].round, 2);
assert.equal(ev.rounds[1].count, 8);
log('round 2 started with', ev.rounds[1].count, 'zombies');

console.log('\nPHASE 3 OPEN BATTLEFIELD TEST PASSED');
process.exit(0);
