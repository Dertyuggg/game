// Unit + Socket.IO integration tests for Generator Defense, Wave Scaling, Reconnects, and Room Isolation.
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { GAME } from '../src/game/GameConfig.js';
import { Match } from '../src/game/Match.js';
import { Room } from '../src/rooms/Room.js';
import { BOUNDS, GENERATOR, HOUSES, PLATES, terrainHeight } from '../src/game/MapData.js';

const URL = process.env.URL || 'http://localhost:3001';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const emit = (s, e, p) => new Promise(r => s.emit(e, p, r));
const conn = () => new Promise(r => { const s = io(URL, { transports: ['websocket'] }); s.on('connect', () => r(s)); });

console.log('--- 1. Unit tests: Wave scaling, Generator states, Repair validation, Revive, Bounds ---');

// Wave counts per specification
assert.equal(GAME.waveCount(1), 6);
assert.equal(GAME.waveCount(2), 8);
assert.equal(GAME.waveCount(3), 10);
assert.equal(GAME.waveCount(4), 12);
assert.equal(GAME.waveCount(5), 15);
assert.equal(GAME.waveCount(6), 18);
assert.equal(GAME.waveCount(7), 21);

// Deterministic terrain height flat on central pad and houses, and bounded
assert.equal(terrainHeight(0, 0), 0);
assert.equal(terrainHeight(8, -8), 0);
assert.equal(HOUSES.length, 4, '4 houses on the battlefield');
for (const h of HOUSES) assert.equal(terrainHeight(h.x, h.z), 0, `House ${h.id} terrain is level`);
for (const pl of PLATES) {
  assert(Math.hypot(pl.x, pl.z) > 55, `Weapon ${pl.weapon} is spread away from generator`);
}
for (let i = 0; i < PLATES.length; i++) {
  for (let j = i + 1; j < PLATES.length; j++) {
    assert(Math.hypot(PLATES[i].x - PLATES[j].x, PLATES[i].z - PLATES[j].z) > 65, 'Weapons are spread far apart');
  }
}
assert(BOUNDS.x >= 140 && BOUNDS.z >= 140, 'Map footprint is ~300x300');

// Match + GeneratorManager unit test (headless)
{
  const room = new Room('TEST1');
  const p1 = room.addPlayer('s1', 'Host');
  const p2 = room.addPlayer('s2', 'Guest');
  const emitted = [];
  const match = new Match(room, (ev, data) => emitted.push({ ev, data }));
  match.stop(); // drive deterministically

  const gen = match.generator;
  const mp1 = match.players.get(p1.id);
  const mp2 = match.players.get(p2.id);
  assert.equal(gen.hp, 1000);
  assert.equal(gen.status, 'ONLINE');

  // Cannot repair when full HP
  assert.equal(gen.startRepair(mp1, match.t).ok, false);

  // Damage transitions ONLINE -> UNDER_ATTACK -> CRITICAL -> DESTROYED
  gen.damage(100, 1.0);
  assert.equal(gen.hp, 900);
  assert.equal(gen.status, 'UNDER_ATTACK');

  // Repair rejected when too far
  mp1.x = 20; mp1.z = 20;
  assert.equal(gen.startRepair(mp1, 2.0).ok, false);

  // Move within repairRange and repair
  mp1.x = 2.0; mp1.z = 2.0;
  assert.equal(gen.startRepair(mp1, 2.0).ok, true);
  // Second player cannot repair simultaneously
  mp2.x = -2.0; mp2.z = -2.0;
  assert.equal(gen.startRepair(mp2, 2.0).ok, false);

  // Shooting cancels repair
  match.onShoot(p1.id, { seq: 1, o: [mp1.x, 1.65, mp1.z], d: [0, 0, -1] });
  assert.equal(gen.repairBy, null);

  // Complete full 3s repair
  assert.equal(gen.startRepair(mp1, 3.0).ok, true);
  match.t = 6.2;
  gen.update(3.2, match.t);
  assert.equal(gen.hp, 1000, 'Clamped at maxHp');
  assert.equal(gen.repairsCompleted, 1);

  // Damage again, test shared cooldown blocks player 2
  gen.damage(800, 7.0);
  assert.equal(gen.hp, 200);
  assert.equal(gen.status, 'CRITICAL');
  assert.equal(gen.startRepair(mp2, 8.0).ok, false, 'Shared repair cooldown enforced');

  // Revive unit test
  mp2.state = 'down'; mp2.hp = 0;
  mp1.x = mp2.x + 1.0; mp1.z = mp2.z;
  assert.equal(match.startRevive(p1.id).ok, true);
  match.updateRevive(mp1, GAME.revive.duration + 0.1);
  assert.equal(mp2.state, 'alive');
  assert.equal(mp2.hp, GAME.revive.hpAfter);

  // Generator reaching 0 ends match in defeat
  gen.damage(500, 10.0);
  assert.equal(gen.hp, 0);
  assert.equal(gen.status, 'DESTROYED');
  assert.equal(match.phase, 'ended');
  assert.equal(match.results.reason, 'generator');
  console.log('Unit tests passed!');
}

console.log('--- 2. Socket integration: Room isolation, reconnect snapshot, malformed input ---');
{
  const r1a = await conn(), r1b = await conn();
  const r2a = await conn(), r2b = await conn();

  const c1 = await emit(r1a, 'room:create', { name: 'R1Host' });
  const j1 = await emit(r1b, 'room:join', { code: c1.room.code, name: 'R1Guest' });
  await emit(r1a, 'room:ready', { ready: true }); await emit(r1b, 'room:ready', { ready: true });

  const c2 = await emit(r2a, 'room:create', { name: 'R2Host' });
  await emit(r2b, 'room:join', { code: c2.room.code, name: 'R2Guest' });
  await emit(r2a, 'room:ready', { ready: true }); await emit(r2b, 'room:ready', { ready: true });

  let snap1 = null, snap2 = null;
  r1a.on('match:snapshot', s => { snap1 = s; });
  r2a.on('match:snapshot', s => { snap2 = s; });

  assert((await emit(r1a, 'match:start', {})).ok);
  assert((await emit(r2a, 'match:start', {})).ok);

  // Wait for snapshots in both rooms
  for (let i = 0; i < 40 && (!snap1 || !snap2); i++) await sleep(50);
  assert(snap1 && snap2, 'Both rooms produce snapshots');
  assert.equal(snap1.gen.hp, 1000);
  assert.equal(snap2.gen.hp, 1000);

  // Verify room isolation: player IDs in room 1 do not leak into room 2
  const ids1 = new Set(snap1.p.map(p => p.id));
  const ids2 = new Set(snap2.p.map(p => p.id));
  for (const id of ids1) assert(!ids2.has(id), 'No cross-room player leakage');

  // Malformed inputs & teleport attempts should not crash server or escape bounds
  r1a.emit('player:input', { x: 9999, y: NaN, z: -9999, yaw: 'bad' });
  r1a.emit('weapon:shoot', { seq: 'abc', o: 'bad', d: [0, 0, 0] });
  r1a.emit('generator:repair:start', { hack: 9999 });
  await sleep(150);
  const p1Snap = snap1.p.find(p => p.id === c1.playerId);
  assert(Math.abs(p1Snap.x) <= BOUNDS.x && Math.abs(p1Snap.z) <= BOUNDS.z, 'Player kept inside bounds');
  assert.equal(snap1.gen.hp, 1000, 'Client cannot arbitrarily modify generator HP');

  // Reconnect during active match: r1b disconnects and reconnects with token
  const r1bRe = await conn();
  let reSnap = null;
  r1bRe.on('match:snapshot', s => { reSnap = s; });
  r1b.disconnect();
  await sleep(200);
  const rej = await emit(r1bRe, 'room:rejoin', { code: c1.room.code, token: j1.token });
  assert(rej.ok && rej.room.status === 'in-match');
  for (let i = 0; i < 30 && !reSnap; i++) await sleep(50);
  assert(reSnap, 'Reconnecting player immediately receives world snapshot');
  assert.equal(reSnap.p.length, 2, 'No duplicate players created on reconnect');
  assert.equal(reSnap.gen.max, 1000);

  // Cleanly close sockets
  r1a.disconnect(); r1bRe.disconnect(); r2a.disconnect(); r2b.disconnect();
  console.log('Room isolation, validation, and reconnect tests passed!');
}

console.log('--- 3. Solo match start & duo match continues when one player leaves ---');
{
  // A. Solo match start
  const solo = await conn();
  const cs = await emit(solo, 'room:create', { name: 'SoloPlayer' });
  assert.equal(cs.room.canStart, false, 'Cannot start before ready');
  await emit(solo, 'room:ready', { ready: true });
  let soloSnap = null;
  solo.on('match:snapshot', s => { soloSnap = s; });
  const started = await emit(solo, 'match:start', {});
  assert(started.ok, 'Solo player can start match once ready');
  for (let i = 0; i < 30 && !soloSnap; i++) await sleep(50);
  assert(soloSnap && soloSnap.p.length === 1, 'Solo match produces snapshot with 1 player');
  solo.disconnect();

  // B. Duo match continues when one player (even the host) leaves mid-match
  const host = await conn(), guest = await conn();
  const c = await emit(host, 'room:create', { name: 'LeavingHost' });
  await emit(guest, 'room:join', { code: c.room.code, name: 'StayingGuest' });
  await emit(host, 'room:ready', { ready: true });
  await emit(guest, 'room:ready', { ready: true });
  assert((await emit(host, 'match:start', {})).ok);

  let guestEnded = null, guestRoom = null, guestSnap = null;
  guest.on('match:end', d => { guestEnded = d; });
  guest.on('room:state', r => { guestRoom = r; });
  guest.on('match:snapshot', s => { guestSnap = s; });
  for (let i = 0; i < 30 && !guestSnap; i++) await sleep(50);
  assert.equal(guestSnap.p.length, 2);

  // Host leaves the game explicitly
  guestSnap = null;
  await emit(host, 'room:leave', {});
  await sleep(300);
  assert.equal(guestEnded, null, 'Match must NOT end when one player leaves');
  assert.equal(guestRoom.status, 'in-match', 'Room remains in-match');
  assert.equal(guestRoom.players.length, 1);
  assert.equal(guestRoom.hostId, guestRoom.players[0].id, 'Host migrated to remaining player');
  for (let i = 0; i < 30 && !guestSnap; i++) await sleep(50);
  assert(guestSnap && guestSnap.p.length === 1, 'Match continues sending snapshots to remaining player');

  host.disconnect();
  guest.disconnect();
  console.log('Solo start and mid-match leave tests passed!');
}

console.log('\nALL GENERATOR DEFENSE & RELIABILITY TESTS PASSED');
process.exit(0);
