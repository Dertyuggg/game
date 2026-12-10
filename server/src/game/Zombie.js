import { resolveCircle } from './Physics.js';

export const STATE_CODE = { chase: 0, attack: 1, dead: 2 };

export class Zombie {
  constructor(id, type, def, stats, x, z, gateX) {
    this.id = id; this.type = type; this.typeCode = def.code;
    this.maxHp = stats.hp; this.hp = stats.hp;
    this.speed = stats.speed; this.dmg = def.dmg; this.reach = def.reach;
    this.cooldownMax = def.cooldown; this.scale = def.scale; this.radius = def.radius;
    this.x = x; this.z = z; this.yaw = 0; this.gateX = gateX;
    this.state = 'chase'; this.target = null; this.retarget = 0;
    this.cooldown = 0.5; this.attackT = 0; this.didHit = false;
    this.attackDur = 0.8; this.hitAt = 0.4;
    this.sideT = 0; this.sideDir = 1; this.stuckT = 0; this.deadT = 0;
  }

  update(dt, m) {
    if (this.state === 'dead') { this.deadT += dt; return; }

    this.retarget -= dt;
    if (this.retarget <= 0 || !this.target || !m.isTargetable(this.target)) {
      this.target = m.nearestTarget(this.x, this.z);
      this.retarget = 0.4 + Math.random() * 0.3;
    }
    if (!this.target) return; // nobody to chase right now

    const inside = this.z >= -7.9;
    const pdx = this.target.x - this.x, pdz = this.target.z - this.z;
    const pdist = Math.hypot(pdx, pdz);

    if (this.state === 'attack') {
      this.attackT += dt;
      this.yaw = Math.atan2(pdx, pdz);
      if (!this.didHit && this.attackT >= this.hitAt) {
        this.didHit = true;
        if (pdist <= this.reach + 0.35) m.damagePlayer(this.target, this.dmg, this);
      }
      if (this.attackT >= this.attackDur) { this.state = 'chase'; this.cooldown = this.cooldownMax; }
      return;
    }

    this.cooldown = Math.max(0, this.cooldown - dt);
    if (inside && pdist <= this.reach && this.cooldown <= 0) {
      this.state = 'attack'; this.attackT = 0; this.didHit = false;
      return;
    }

    // Outside the building: head for the window gap first, then chase
    let tx = this.target.x, tz = this.target.z;
    if (!inside) { tx = this.gateX; tz = -6.8; }
    const dx = tx - this.x, dz = tz - this.z;
    const dist = Math.hypot(dx, dz) || 1e-6;
    let mx = dx / dist, mz = dz / dist;

    if (this.sideT > 0) { // sidestep when stuck behind an obstacle
      this.sideT -= dt;
      const a = this.sideDir * 0.9, c = Math.cos(a), s = Math.sin(a);
      [mx, mz] = [mx * c - mz * s, mx * s + mz * c];
    }
    this.yaw = Math.atan2(mx, mz);
    if (inside && pdist < 0.7) return; // already on top of the player

    const step = this.speed * dt;
    const pos = { x: this.x + mx * step, z: this.z + mz * step };
    // Keep zombies from stacking on each other
    for (const o of m.zombies) {
      if (o === this || o.state === 'dead') continue;
      const ox = pos.x - o.x, oz = pos.z - o.z, d = Math.hypot(ox, oz);
      if (d > 0 && d < 0.75) { const k = (0.75 - d) / d * 2 * dt; pos.x += ox * k; pos.z += oz * k; }
    }
    resolveCircle(pos, this.radius, m.zombieBoxes);
    const moved = Math.hypot(pos.x - this.x, pos.z - this.z);
    this.x = pos.x; this.z = pos.z;

    if (moved < step * 0.35 && dist > 1.2) {
      this.stuckT += dt;
      if (this.stuckT > 0.35) { this.sideT = 0.8; this.sideDir = Math.random() < 0.5 ? -1 : 1; this.stuckT = 0; }
    } else this.stuckT = Math.max(0, this.stuckT - dt);
    this.state = 'chase';
  }
}
