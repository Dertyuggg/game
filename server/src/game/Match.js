import { GAME, ZOMBIE_TYPES, ROUND_LINES } from './GameConfig.js';
import { WEAPONS } from './WeaponDefs.js';
import { SPAWNS, ZOMBIE_SPAWNS, PLATES, ZOMBIE_BOXES, BULLET_BOXES, BOUNDS, BUY_RANGE, terrainHeight } from './MapData.js';
import { Zombie, STATE_CODE } from './Zombie.js';
import { GeneratorManager } from './GeneratorManager.js';
import { rayBox, raySphere, resolveCircle } from './Physics.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, min, max, def) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : def);
const r2 = v => Math.round(v * 100) / 100;
const vec3 = (a, lim) => (Array.isArray(a) && a.length === 3 && a.every(n => typeof n === 'number' && Number.isFinite(n))
  ? a.map(n => clamp(n, -lim, lim)) : null);

export class Match {
  constructor(room, emit) {
    this.room = room;
    this.emit = emit;
    this.players = new Map();
    this.zombies = [];
    this.zombieBoxes = ZOMBIE_BOXES;
    this.nextZid = 1;
    this.lastSpawnIdx = -1;

    room.players.forEach((rp, i) => {
      const sp = SPAWNS[i % SPAWNS.length];
      this.players.set(rp.id, {
        id: rp.id, name: rp.name, index: i,
        x: sp.x, y: terrainHeight(sp.x, sp.z), z: sp.z, yaw: sp.yaw, pitch: 0,
        hp: GAME.playerHp, maxHp: GAME.playerHp, pts: GAME.startPoints, state: 'alive',
        lastHit: -99, protectUntil: 0,
        slots: [{ id: 'pistol', mag: WEAPONS.pistol.magSize, reserve: -1 }, null], cur: 0,
        reloading: false, reloadEnd: 0, lastShot: -99, lastSeq: 0, lastInput: 0,
        reviveTarget: null, reviveProg: 0,
        stats: { kills: 0, headshots: 0, shots: 0, hits: 0, repairs: 0, revives: 0 },
      });
    });

    this.t = 0;
    this.elapsed = 0;
    this.tickN = 0;
    this.round = 0;
    this.phase = 'countdown';
    this.phaseT = GAME.countdown;
    this.quota = 0;
    this.spawned = 0;
    this.killedRound = 0;
    this.spawnT = 0;
    this.totalKills = 0;
    this.results = null;
    this.generator = new GeneratorManager(this);

    this.last = performance.now();
    this.interval = setInterval(() => this.tick(), 1000 / GAME.tickHz);
  }

  stop() {
    clearInterval(this.interval);
    this.interval = null;
  }

  removePlayer(playerId) {
    this.generator.cancelRepair(playerId);
    for (const p of this.players.values()) {
      if (p.reviveTarget === playerId) { p.reviveTarget = null; p.reviveProg = 0; }
    }
    this.players.delete(playerId);
    if (this.players.size === 0) {
      this.stop();
      return;
    }
    this.checkEnd();
  }

  /* ---------- helpers ---------- */
  isConnected(p) { return this.room.players.find(x => x.id === p.id)?.connected !== false; }
  isTargetable(p) { return p.state === 'alive' && this.isConnected(p); }

  nearestTarget(x, z) {
    let best = null, bd = Infinity;
    for (const p of this.players.values()) {
      if (!this.isTargetable(p)) continue;
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  aliveZombies() { return this.zombies.reduce((n, z) => n + (z.state === 'dead' ? 0 : 1), 0); }

  /* ---------- main loop ---------- */
  tick() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    this.elapsed += dt;
    this.tickN++;
    if (this.phase === 'ended') return;

    if (this.phase === 'countdown' || this.phase === 'intermission') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) this.startRound();
    } else if (this.phase === 'active') {
      this.spawnT -= dt;
      if (this.spawned < this.quota && this.spawnT <= 0 && this.aliveZombies() < GAME.maxAlive(this.round)) {
        this.spawnZombie();
        this.spawnT = GAME.spawnInterval(this.round);
      }
      if (this.spawned >= this.quota && this.aliveZombies() === 0) this.completeRound();
    }

    for (const p of this.players.values()) {
      if (p.reloading && this.t >= p.reloadEnd) this.finishReload(p);
      if (p.state === 'alive' && p.hp < p.maxHp && this.t - p.lastHit > GAME.regenDelay) {
        p.hp = Math.min(p.maxHp, p.hp + GAME.regenRate * dt);
      }
      this.updateRevive(p, dt);
    }

    for (const z of this.zombies) z.update(dt, this);
    this.zombies = this.zombies.filter(z => !(z.state === 'dead' && z.deadT > 1.5));

    this.generator.update(dt, this.t);
    if (this.phase === 'ended') return;

    if (this.tickN % Math.round(GAME.tickHz / GAME.snapshotHz) === 0) {
      this.emit('match:snapshot', this.snapshot());
    }
  }

  /* ---------- rounds ---------- */
  startRound() {
    this.round++;
    for (const p of this.players.values()) {
      if (p.state === 'down') this.respawn(p);
    }
    this.quota = GAME.waveCount(this.round);
    this.spawned = 0;
    this.killedRound = 0;
    this.spawnT = 0.8;
    this.phase = 'active';
    this.emit('round:start', {
      round: this.round,
      count: this.quota,
      line: ROUND_LINES[(this.round - 1) % ROUND_LINES.length],
    });
  }

  completeRound() {
    for (const p of this.players.values()) {
      if (p.state === 'alive') p.pts += GAME.points.round;
    }
    this.phase = 'intermission';
    this.phaseT = GAME.intermission;
    this.emit('round:complete', { round: this.round, bonus: GAME.points.round });
  }

  respawn(p) {
    const sp = SPAWNS[p.index % SPAWNS.length];
    const sy = terrainHeight(sp.x, sp.z);
    Object.assign(p, {
      x: sp.x, y: sy, z: sp.z, yaw: sp.yaw,
      hp: p.maxHp, state: 'alive', reloading: false, reviveTarget: null, reviveProg: 0,
    });
    p.protectUntil = this.t + GAME.respawnProtect;
    this.emit('player:respawn', { id: p.id, x: sp.x, y: sy, z: sp.z, yaw: sp.yaw });
  }

  pickSpawnZone() {
    const candidates = [];
    for (let i = 0; i < ZOMBIE_SPAWNS.length; i++) {
      if (i === this.lastSpawnIdx && ZOMBIE_SPAWNS.length > 1) continue;
      const sp = ZOMBIE_SPAWNS[i];
      let tooClose = false;
      for (const p of this.players.values()) {
        if (!this.isTargetable(p)) continue;
        if (Math.hypot(p.x - sp.x, p.z - sp.z) < 24) { tooClose = true; break; }
      }
      if (!tooClose) candidates.push(i);
    }
    const pool = candidates.length ? candidates : ZOMBIE_SPAWNS.map((_, i) => i);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.lastSpawnIdx = chosen;
    return ZOMBIE_SPAWNS[chosen];
  }

  spawnZombie() {
    const r = this.round;
    let type = 'walker';
    if (r >= 5 && Math.random() < Math.min(0.15, 0.03 * (r - 4))) type = 'brute';
    else if (r >= 3 && Math.random() < Math.min(0.5, 0.12 * (r - 2))) type = 'runner';
    const def = ZOMBIE_TYPES[type];
    const speed = type === 'runner' ? GAME.runnerSpeed(r) : type === 'brute' ? GAME.bruteSpeed(r) : GAME.walkerSpeed(r);
    const sp = this.pickSpawnZone();
    const pos = {
      x: clamp(sp.x + (Math.random() - 0.5) * 10, -BOUNDS.x + 2, BOUNDS.x - 2),
      z: clamp(sp.z + (Math.random() - 0.5) * 10, -BOUNDS.z + 2, BOUNDS.z - 2),
    };
    resolveCircle(pos, def.radius, this.zombieBoxes);
    const hp = Math.round(GAME.zombieHp(r) * def.hp);
    const z = new Zombie(this.nextZid++, type, def, { hp, speed }, pos.x, pos.z);
    this.zombies.push(z);
    this.spawned++;
  }

  checkEnd() {
    if (this.phase === 'ended') return;
    if (this.generator.hp <= 0) { this.endMatch('generator'); return; }
    if ([...this.players.values()].every(p => p.state === 'down')) this.endMatch('players');
  }

  endMatch(reason = 'players') {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.generator.repairBy = null;
    this.generator.repairProg = 0;
    for (const p of this.players.values()) { p.reviveTarget = null; p.reviveProg = 0; }
    this.results = {
      reason,
      round: this.round,
      time: Math.round(this.elapsed),
      kills: this.totalKills,
      generatorHp: Math.round(this.generator.hp),
      generatorMaxHp: this.generator.maxHp,
      repairsCompleted: this.generator.repairsCompleted,
      players: [...this.players.values()].map(p => ({
        id: p.id, name: p.name, kills: p.stats.kills, headshots: p.stats.headshots,
        repairs: p.stats.repairs || 0, revives: p.stats.revives || 0, points: p.pts,
        accuracy: p.stats.shots ? Math.round((p.stats.hits / p.stats.shots) * 100) : 0,
      })),
    };
    this.emit('match:end', this.results);
    this.emit('match:snapshot', this.snapshot());
    this.stop();
  }

  /* ---------- player damage & revive ---------- */
  damagePlayer(p, amount, zombie) {
    if (p.state !== 'alive' || this.t < p.protectUntil || !this.isConnected(p)) return;
    p.hp -= amount;
    p.lastHit = this.t;
    this.emit('player:damage', { id: p.id, amt: amount, fx: zombie ? r2(zombie.x) : 0, fz: zombie ? r2(zombie.z) : 0 });
    if (p.hp <= 0) {
      p.hp = 0;
      p.state = 'down';
      p.reloading = false;
      p.reviveTarget = null;
      p.reviveProg = 0;
      this.generator.cancelRepair(p.id);
      this.emit('player:down', { id: p.id, name: p.name });
      this.checkEnd();
    }
  }

  startRevive(id) {
    const p = this.players.get(id);
    if (!p || p.state !== 'alive' || !this.isConnected(p) || this.phase === 'ended') return { ok: false };
    if (this.generator.repairBy === id) return { ok: false };
    const mate = [...this.players.values()].find(x => x.id !== id && x.state === 'down' && this.isConnected(x));
    if (!mate) return { ok: false };
    if (Math.hypot(p.x - mate.x, p.z - mate.z) > GAME.revive.range) return { ok: false };
    if (p.reviveTarget !== mate.id) {
      p.reviveTarget = mate.id;
      p.reviveProg = 0;
      p.reloading = false;
    }
    return { ok: true };
  }

  cancelRevive(id) {
    const p = this.players.get(id);
    if (p) { p.reviveTarget = null; p.reviveProg = 0; }
  }

  updateRevive(p, dt) {
    if (!p.reviveTarget) return;
    const mate = this.players.get(p.reviveTarget);
    if (p.state !== 'alive' || !this.isConnected(p) || !mate || mate.state !== 'down' || !this.isConnected(mate) ||
        Math.hypot(p.x - mate.x, p.z - mate.z) > GAME.revive.range + 0.5) {
      p.reviveTarget = null;
      p.reviveProg = 0;
      return;
    }
    p.reviveProg += dt;
    if (p.reviveProg >= GAME.revive.duration) {
      mate.state = 'alive';
      mate.hp = GAME.revive.hpAfter;
      mate.protectUntil = this.t + GAME.respawnProtect;
      p.reviveTarget = null;
      p.reviveProg = 0;
      p.pts += GAME.points.revive;
      p.stats.revives = (p.stats.revives || 0) + 1;
      this.emit('player:revived', { id: mate.id, name: mate.name, by: p.id, byName: p.name });
    }
  }

  /* ---------- client messages ---------- */
  onInput(id, d) {
    const p = this.players.get(id);
    if (!p || p.state !== 'alive' || this.phase === 'ended') return;
    const nx = num(d.x, -BOUNDS.x - 1, BOUNDS.x + 1, p.x);
    const nz = num(d.z, -BOUNDS.z - 1, BOUNDS.z + 1, p.z);
    const minY = terrainHeight(nx, nz) - 0.5;
    const ny = num(d.y, minY, minY + 12, p.y);
    const dtIn = Math.max(0.05, this.t - p.lastInput);
    if (Math.hypot(nx - p.x, nz - p.z) > 13 * dtIn + 2.0 || Math.abs(nx) > BOUNDS.x + 0.4 || Math.abs(nz) > BOUNDS.z + 0.4) {
      this.emit('player:respawn', { id: p.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw, silent: true });
      p.lastInput = this.t;
      return;
    }
    p.x = nx;
    p.y = ny;
    p.z = nz;
    p.lastInput = this.t;
    p.yaw = num(d.yaw, -50, 50, p.yaw);
    p.pitch = num(d.pitch, -1.6, 1.6, p.pitch);
  }

  onShoot(id, d) {
    const p = this.players.get(id);
    if (!p || p.state !== 'alive' || p.reloading || this.phase === 'ended') return;
    // Shooting cancels any active repair or revive
    this.generator.cancelRepair(id);
    this.cancelRevive(id);

    const slot = p.slots[p.cur];
    if (!slot) return;
    const def = WEAPONS[slot.id];
    const seq = num(d.seq, 0, 1e9, 0);
    if (seq <= p.lastSeq) return;
    p.lastSeq = seq;
    if (slot.mag <= 0 || this.t - p.lastShot < (1 / def.fireRate) * 0.8) return;
    const o = vec3(d.o, 220), dir = vec3(d.d, 2);
    if (!o || !dir) return;
    if (Math.hypot(o[0] - p.x, o[1] - (p.y + 1.65), o[2] - p.z) > 2.8) return;
    const len = Math.hypot(dir[0], dir[1], dir[2]);
    if (len < 0.5) return;
    dir[0] /= len; dir[1] /= len; dir[2] /= len;

    p.lastShot = this.t;
    slot.mag--;
    p.stats.shots++;
    const spread = def.spread * (d.ads === true ? def.adsSpreadMultiplier : 1);
    const hits = new Map();
    let end = null;
    for (let i = 0; i < def.pellets; i++) {
      const pd = this.perturb(dir, spread);
      const res = this.castRay(o, pd, def.range);
      if (!end) end = res.point;
      if (!res.zombie) continue;
      const z = res.zombie;
      if (z.state === 'dead') continue;
      const dmg = def.damage * (res.head ? def.headshotMultiplier : 1);
      z.hp -= dmg;
      z.onHitBy(p, this.t);
      const h = hits.get(z.id) || { z, head: false, point: res.point };
      h.head = h.head || res.head;
      hits.set(z.id, h);
    }
    for (const { z, head, point } of hits.values()) {
      p.pts += GAME.points.hit;
      let killed = false;
      if (z.hp <= 0 && z.state !== 'dead') {
        killed = true;
        z.state = 'dead';
        z.deadT = 0;
        p.pts += GAME.points.kill + (head ? GAME.points.head : 0);
        p.stats.kills++;
        if (head) p.stats.headshots++;
        this.totalKills++;
        this.killedRound++;
      }
      this.emit('fx:hit', { by: p.id, z: z.id, h: head, k: killed, p: point });
    }
    if (hits.size) p.stats.hits++;
    this.emit('fx:shot', { by: p.id, o, e: end, w: slot.id });
  }

  perturb(dir, spread) {
    if (spread <= 0) return dir;
    const up = Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
    let rx = dir[1] * up[2] - dir[2] * up[1], ry = dir[2] * up[0] - dir[0] * up[2], rz = dir[0] * up[1] - dir[1] * up[0];
    const rl = Math.hypot(rx, ry, rz); rx /= rl; ry /= rl; rz /= rl;
    const ux = ry * dir[2] - rz * dir[1], uy = rz * dir[0] - rx * dir[2], uz = rx * dir[1] - ry * dir[0];
    const a = Math.random() * Math.PI * 2, k = spread * Math.sqrt(Math.random());
    const c = Math.cos(a) * k, s = Math.sin(a) * k;
    const nx = dir[0] + rx * c + ux * s, ny = dir[1] + ry * c + uy * s, nz = dir[2] + rz * c + uz * s;
    const l = Math.hypot(nx, ny, nz);
    return [nx / l, ny / l, nz / l];
  }

  castRay(o, d, range) {
    let best = range, hitZ = null, head = false;
    for (const b of BULLET_BOXES) {
      const t = rayBox(o[0], o[1], o[2], d[0], d[1], d[2], b, best);
      if (t !== null && t < best) best = t;
    }
    for (const z of this.zombies) {
      if (z.state === 'dead') continue;
      const s = z.scale;
      const zy = terrainHeight(z.x, z.z);
      const th = raySphere(o[0], o[1], o[2], d[0], d[1], d[2], z.x, zy + 1.55 * s, z.z, 0.24 * s, best);
      const tb = rayBox(o[0], o[1], o[2], d[0], d[1], d[2],
        { minX: z.x - 0.34 * s, maxX: z.x + 0.34 * s, minY: zy, maxY: zy + 1.42 * s, minZ: z.z - 0.34 * s, maxZ: z.z + 0.34 * s }, best);
      if (th !== null && (tb === null || th <= tb) && th < best) { best = th; hitZ = z; head = true; }
      else if (tb !== null && tb < best) { best = tb; hitZ = z; head = false; }
    }
    return { zombie: hitZ, head, point: [r2(o[0] + d[0] * best), r2(o[1] + d[1] * best), r2(o[2] + d[2] * best)] };
  }

  onReload(id) {
    const p = this.players.get(id);
    if (!p || p.state !== 'alive' || p.reloading) return;
    this.generator.cancelRepair(id);
    this.cancelRevive(id);
    const slot = p.slots[p.cur];
    if (!slot) return;
    const def = WEAPONS[slot.id];
    if (slot.mag >= def.magSize || slot.reserve === 0) return;
    p.reloading = true;
    p.reloadEnd = this.t + def.reloadTime;
  }

  finishReload(p) {
    p.reloading = false;
    const slot = p.slots[p.cur];
    if (!slot) return;
    const def = WEAPONS[slot.id];
    const need = def.magSize - slot.mag;
    const take = slot.reserve < 0 ? need : Math.min(need, slot.reserve);
    slot.mag += take;
    if (slot.reserve >= 0) slot.reserve -= take;
  }

  onSwitch(id, d) {
    const p = this.players.get(id);
    const i = num(d.slot, 0, 1, -1);
    if (!p || p.state !== 'alive' || (i !== 0 && i !== 1) || !p.slots[i] || i === p.cur) return;
    p.cur = i;
    p.reloading = false;
  }

  onBuy(id, d) {
    const p = this.players.get(id);
    if (!p || p.state !== 'alive' || this.phase === 'ended') return { ok: false, error: 'You cannot buy right now.' };
    const plate = PLATES.find(x => x.id === d.id);
    if (!plate) return { ok: false, error: 'Unknown item.' };
    if (Math.hypot(p.x - plate.x, p.z - plate.z) > BUY_RANGE) return { ok: false, error: 'Too far away.' };
    const def = WEAPONS[plate.weapon];
    const owned = p.slots.findIndex(s => s && s.id === def.id);
    if (owned >= 0) {
      const s = p.slots[owned];
      if (s.reserve >= def.reserveMax && s.mag >= def.magSize) return { ok: false, error: 'Ammo is already full.' };
      if (p.pts < def.ammoPrice) return { ok: false, error: 'Not enough points.' };
      p.pts -= def.ammoPrice;
      s.reserve = def.reserveMax;
      s.mag = def.magSize;
      if (owned === p.cur) p.reloading = false;
      return { ok: true, kind: 'ammo', weapon: def.id };
    }
    if (p.pts < def.price) return { ok: false, error: 'Not enough points.' };
    p.pts -= def.price;
    const slotIndex = p.slots[1] ? p.cur : 1;
    p.slots[slotIndex] = { id: def.id, mag: def.magSize, reserve: def.reserveMax };
    p.cur = slotIndex;
    p.reloading = false;
    return { ok: true, kind: 'weapon', weapon: def.id };
  }

  startRepair(id) {
    const p = this.players.get(id);
    this.cancelRevive(id);
    return this.generator.startRepair(p, this.t);
  }

  cancelRepair(id) {
    this.generator.cancelRepair(id);
  }

  /* ---------- snapshots ---------- */
  snapshot() {
    return {
      t: r2(this.t),
      r: this.round,
      ph: this.phase,
      pt: r2(Math.max(0, this.phaseT)),
      rem: Math.max(0, this.quota - this.killedRound),
      q: this.quota,
      gen: this.generator.toSnapshot(this.t),
      p: [...this.players.values()].map(p => ({
        id: p.id, x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw), pitch: r2(p.pitch),
        hp: Math.round(p.hp), mhp: p.maxHp, pts: p.pts, st: p.state, cur: p.cur, c: this.isConnected(p),
        rv: p.reviveTarget ? r2(Math.min(1, p.reviveProg / GAME.revive.duration)) : 0,
        w: p.slots.map((s, i) => (s ? [s.id, s.mag, s.reserve, p.reloading && i === p.cur ? 1 : 0] : null)),
      })),
      z: this.zombies.map(z => [
        z.id, z.typeCode, r2(z.x), r2(z.z), r2(z.yaw),
        STATE_CODE[z.state], Math.max(0, Math.round((z.hp / z.maxHp) * 100)),
      ]),
    };
  }
}
