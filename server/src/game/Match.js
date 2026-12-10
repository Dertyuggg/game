import { GAME, ZOMBIE_TYPES, ROUND_LINES } from './GameConfig.js';
import { WEAPONS } from './WeaponDefs.js';
import { SPAWNS, ZOMBIE_SPAWNS, PLATES, ZOMBIE_BOXES, BULLET_BOXES, BOUNDS, BUY_RANGE } from './MapData.js';
import { Zombie, STATE_CODE } from './Zombie.js';
import { rayBox, raySphere } from './Physics.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, min, max, def) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : def);
const r2 = v => Math.round(v * 100) / 100;
const vec3 = (a, lim) => (Array.isArray(a) && a.length === 3 && a.every(n => typeof n === 'number' && Number.isFinite(n))
  ? a.map(n => clamp(n, -lim, lim)) : null);

export class Match {
  constructor(room, emit) {
    this.room = room; this.emit = emit;
    this.players = new Map(); this.zombies = [];
    this.zombieBoxes = ZOMBIE_BOXES;
    this.nextZid = 1;
    room.players.forEach((rp, i) => {
      const sp = SPAWNS[i % SPAWNS.length];
      this.players.set(rp.id, {
        id: rp.id, name: rp.name, index: i,
        x: sp.x, y: 0, z: sp.z, yaw: sp.yaw, pitch: 0,
        hp: GAME.playerHp, maxHp: GAME.playerHp, pts: GAME.startPoints, state: 'alive',
        lastHit: -99, protectUntil: 0,
        slots: [{ id: 'pistol', mag: WEAPONS.pistol.magSize, reserve: -1 }, null], cur: 0,
        reloading: false, reloadEnd: 0, lastShot: -99, lastSeq: 0, lastInput: 0,
        stats: { kills: 0, headshots: 0, shots: 0, hits: 0 },
      });
    });
    this.t = 0; this.elapsed = 0; this.tickN = 0;
    this.round = 0; this.phase = 'countdown'; this.phaseT = GAME.countdown;
    this.quota = 0; this.spawned = 0; this.killedRound = 0; this.spawnT = 0; this.totalKills = 0;
    this.results = null;
    this.last = performance.now();
    this.interval = setInterval(() => this.tick(), 1000 / GAME.tickHz);
  }

  stop() { clearInterval(this.interval); this.interval = null; }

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
    this.last = now; this.t += dt; this.elapsed += dt; this.tickN++;
    if (this.phase === 'ended') return;

    if (this.phase === 'countdown' || this.phase === 'intermission') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) this.startRound();
    } else if (this.phase === 'active') {
      this.spawnT -= dt;
      if (this.spawned < this.quota && this.spawnT <= 0 && this.aliveZombies() < GAME.maxAlive(this.round)) {
        this.spawnZombie(); this.spawnT = GAME.spawnInterval(this.round);
      }
      if (this.spawned >= this.quota && this.aliveZombies() === 0) this.completeRound();
    }

    for (const p of this.players.values()) {
      if (p.reloading && this.t >= p.reloadEnd) this.finishReload(p);
      if (p.state === 'alive' && p.hp < p.maxHp && this.t - p.lastHit > GAME.regenDelay) {
        p.hp = Math.min(p.maxHp, p.hp + GAME.regenRate * dt);
      }
    }
    for (const z of this.zombies) z.update(dt, this);
    this.zombies = this.zombies.filter(z => !(z.state === 'dead' && z.deadT > 1.5));

    if (this.tickN % Math.round(GAME.tickHz / GAME.snapshotHz) === 0) this.emit('match:snapshot', this.snapshot());
  }

  /* ---------- rounds ---------- */
  startRound() {
    this.round++;
    for (const p of this.players.values()) {
      if (p.state === 'down') this.respawn(p);
    }
    this.quota = Math.floor(GAME.baseZombies + (this.round - 1) * GAME.zombiesPerRound + Math.max(0, this.round - 5) * 1.5);
    this.spawned = 0; this.killedRound = 0; this.spawnT = 1.0; this.phase = 'active';
    this.emit('round:start', { round: this.round, count: this.quota, line: ROUND_LINES[(this.round - 1) % ROUND_LINES.length] });
  }

  completeRound() {
    for (const p of this.players.values()) if (p.state === 'alive') p.pts += GAME.points.round;
    this.phase = 'intermission'; this.phaseT = GAME.intermission;
    this.emit('round:complete', { round: this.round, bonus: GAME.points.round });
  }

  respawn(p) {
    const sp = SPAWNS[p.index % SPAWNS.length];
    Object.assign(p, { x: sp.x, y: 0, z: sp.z, yaw: sp.yaw, hp: p.maxHp, state: 'alive', reloading: false });
    p.protectUntil = this.t + GAME.respawnProtect;
    this.emit('player:respawn', { id: p.id, x: sp.x, y: 0, z: sp.z, yaw: sp.yaw });
  }

  spawnZombie() {
    const r = this.round;
    let type = 'walker';
    if (r >= 6 && Math.random() < Math.min(0.12, 0.02 * (r - 5))) type = 'brute';
    else if (r >= 3 && Math.random() < Math.min(0.55, 0.12 * (r - 2))) type = 'runner';
    const def = ZOMBIE_TYPES[type];
    const speed = type === 'runner' ? GAME.runnerSpeed(r) : type === 'brute' ? GAME.bruteSpeed(r) : GAME.walkerSpeed(r);
    const sp = ZOMBIE_SPAWNS[Math.floor(Math.random() * ZOMBIE_SPAWNS.length)];
    const hp = Math.round(GAME.zombieHp(r) * def.hp);
    const z = new Zombie(this.nextZid++, type, def, { hp, speed }, sp.x + (Math.random() - 0.5) * 0.6, sp.z - Math.random(), sp.gateX);
    this.zombies.push(z); this.spawned++;
  }

  checkEnd() {
    if (this.phase === 'ended') return;
    if ([...this.players.values()].every(p => p.state === 'down')) this.endMatch();
  }

  endMatch() {
    this.phase = 'ended';
    this.results = {
      round: this.round, time: Math.round(this.elapsed), kills: this.totalKills,
      players: [...this.players.values()].map(p => ({
        id: p.id, name: p.name, kills: p.stats.kills, headshots: p.stats.headshots, points: p.pts,
        accuracy: p.stats.shots ? Math.round((p.stats.hits / p.stats.shots) * 100) : 0,
      })),
    };
    this.emit('match:end', this.results);
    this.emit('match:snapshot', this.snapshot());
    this.stop();
  }

  /* ---------- player damage ---------- */
  damagePlayer(p, amount, zombie) {
    if (p.state !== 'alive' || this.t < p.protectUntil || !this.isConnected(p)) return;
    p.hp -= amount; p.lastHit = this.t;
    this.emit('player:damage', { id: p.id, amt: amount, fx: zombie ? r2(zombie.x) : 0, fz: zombie ? r2(zombie.z) : 0 });
    if (p.hp <= 0) {
      p.hp = 0; p.state = 'down'; p.reloading = false;
      this.emit('player:down', { id: p.id, name: p.name });
      this.checkEnd();
    }
  }

  /* ---------- client messages ---------- */
  onInput(id, d) {
    const p = this.players.get(id);
    if (!p || p.state !== 'alive' || this.phase === 'ended') return;
    const nx = num(d.x, -20, 20, p.x), nz = num(d.z, -20, 20, p.z), ny = num(d.y, -1, 6, p.y);
    const dtIn = Math.max(0.05, this.t - p.lastInput);
    if (Math.hypot(nx - p.x, nz - p.z) > 10 * dtIn + 1.5 || Math.abs(nx) > BOUNDS.x + 0.3 || Math.abs(nz) > BOUNDS.z + 0.3) {
      this.emit('player:respawn', { id: p.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw, silent: true }); // snap back
      p.lastInput = this.t; return;
    }
    p.x = nx; p.y = ny; p.z = nz; p.lastInput = this.t;
    p.yaw = num(d.yaw, -50, 50, p.yaw); p.pitch = num(d.pitch, -1.6, 1.6, p.pitch);
  }

  onShoot(id, d) {
    const p = this.players.get(id);
    if (!p || p.state !== 'alive' || p.reloading || this.phase === 'ended') return;
    const slot = p.slots[p.cur]; if (!slot) return;
    const def = WEAPONS[slot.id];
    const seq = num(d.seq, 0, 1e9, 0);
    if (seq <= p.lastSeq) return;
    p.lastSeq = seq;
    if (slot.mag <= 0 || this.t - p.lastShot < (1 / def.fireRate) * 0.8) return;
    const o = vec3(d.o, 60), dir = vec3(d.d, 2);
    if (!o || !dir) return;
    if (Math.hypot(o[0] - p.x, o[1] - (p.y + 1.65), o[2] - p.z) > 2.5) return; // origin must be at the player's eye
    const len = Math.hypot(dir[0], dir[1], dir[2]);
    if (len < 0.5) return;
    dir[0] /= len; dir[1] /= len; dir[2] /= len;

    p.lastShot = this.t; slot.mag--; p.stats.shots++;
    const spread = def.spread * (d.ads === true ? def.adsSpreadMultiplier : 1);
    const hits = new Map(); let end = null;
    for (let i = 0; i < def.pellets; i++) {
      const pd = this.perturb(dir, spread);
      const res = this.castRay(o, pd, def.range);
      if (!end) end = res.point;
      if (!res.zombie) continue;
      const z = res.zombie;
      if (z.state === 'dead') continue;
      const dmg = def.damage * (res.head ? def.headshotMultiplier : 1);
      z.hp -= dmg;
      const h = hits.get(z.id) || { z, head: false, point: res.point };
      h.head = h.head || res.head; hits.set(z.id, h);
    }
    for (const { z, head, point } of hits.values()) {
      p.pts += GAME.points.hit;
      let killed = false;
      if (z.hp <= 0 && z.state !== 'dead') {
        killed = true; z.state = 'dead'; z.deadT = 0;
        p.pts += GAME.points.kill + (head ? GAME.points.head : 0);
        p.stats.kills++; if (head) p.stats.headshots++;
        this.totalKills++; this.killedRound++;
      }
      this.emit('fx:hit', { by: p.id, z: z.id, h: head, k: killed, p: point });
    }
    if (hits.size) p.stats.hits++;
    this.emit('fx:shot', { by: p.id, o, e: end, w: slot.id });
  }

  perturb(dir, spread) {
    if (spread <= 0) return dir;
    // Build a vector perpendicular to dir, then add a random offset inside the spread cone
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
      const th = raySphere(o[0], o[1], o[2], d[0], d[1], d[2], z.x, 1.55 * s, z.z, 0.22 * s, best);
      const tb = rayBox(o[0], o[1], o[2], d[0], d[1], d[2],
        { minX: z.x - 0.32 * s, maxX: z.x + 0.32 * s, minY: 0, maxY: 1.4 * s, minZ: z.z - 0.32 * s, maxZ: z.z + 0.32 * s }, best);
      if (th !== null && (tb === null || th <= tb) && th < best) { best = th; hitZ = z; head = true; }
      else if (tb !== null && tb < best) { best = tb; hitZ = z; head = false; }
    }
    return { zombie: hitZ, head, point: [r2(o[0] + d[0] * best), r2(o[1] + d[1] * best), r2(o[2] + d[2] * best)] };
  }

  onReload(id) {
    const p = this.players.get(id);
    if (!p || p.state !== 'alive' || p.reloading) return;
    const slot = p.slots[p.cur]; if (!slot) return;
    const def = WEAPONS[slot.id];
    if (slot.mag >= def.magSize || (slot.reserve === 0)) return;
    p.reloading = true; p.reloadEnd = this.t + def.reloadTime;
  }
  finishReload(p) {
    p.reloading = false;
    const slot = p.slots[p.cur]; if (!slot) return;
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
    p.cur = i; p.reloading = false;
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
      p.pts -= def.ammoPrice; s.reserve = def.reserveMax; s.mag = def.magSize;
      if (owned === p.cur) p.reloading = false;
      return { ok: true, kind: 'ammo', weapon: def.id };
    }
    if (p.pts < def.price) return { ok: false, error: 'Not enough points.' };
    p.pts -= def.price;
    const slotIndex = p.slots[1] ? p.cur : 1;       // fill the empty slot, otherwise replace what you're holding
    p.slots[slotIndex] = { id: def.id, mag: def.magSize, reserve: def.reserveMax };
    p.cur = slotIndex; p.reloading = false;
    return { ok: true, kind: 'weapon', weapon: def.id };
  }

  /* ---------- snapshots ---------- */
  snapshot() {
    return {
      t: r2(this.t), r: this.round, ph: this.phase, pt: r2(Math.max(0, this.phaseT)),
      rem: Math.max(0, this.quota - this.killedRound), q: this.quota,
      p: [...this.players.values()].map(p => ({
        id: p.id, x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw), pitch: r2(p.pitch),
        hp: Math.round(p.hp), mhp: p.maxHp, pts: p.pts, st: p.state, cur: p.cur, c: this.isConnected(p),
        w: p.slots.map((s, i) => (s ? [s.id, s.mag, s.reserve, p.reloading && i === p.cur ? 1 : 0] : null)),
      })),
      z: this.zombies.map(z => [z.id, z.typeCode, r2(z.x), r2(z.z), r2(z.yaw), STATE_CODE[z.state], Math.max(0, Math.round((z.hp / z.maxHp) * 100))]),
    };
  }
}
