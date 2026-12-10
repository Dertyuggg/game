import { resolveCircle } from './Physics.js';
import { GENERATOR } from './MapData.js';
import { GAME } from './GameConfig.js';

export const STATE_CODE = {
  chase: 0,
  attack: 1,
  dead: 2,
  move_gen: 3,
  attack_gen: 4,
};

export class Zombie {
  constructor(id, type, def, stats, x, z) {
    this.id = id;
    this.type = type;
    this.typeCode = def.code;
    this.maxHp = stats.hp;
    this.hp = stats.hp;
    this.speed = stats.speed;
    this.dmg = def.dmg;
    this.reach = def.reach;
    this.cooldownMax = def.cooldown;
    this.scale = def.scale;
    this.radius = def.radius;
    this.x = x;
    this.z = z;
    this.yaw = 0;

    // ~62% of zombies focus the generator unless a player gets close or peels them off
    this.preferGen = Math.random() < 0.62;
    this.targetMode = 'generator'; // 'generator' | 'player'
    this.target = null;
    this.aggroId = null;
    this.aggroUntil = 0;
    this.retarget = 0;

    this.state = 'move_gen';
    this.cooldown = 0.5;
    this.attackT = 0;
    this.didHit = false;
    this.attackDur = 0.8;
    this.hitAt = 0.4;
    this.sideT = 0;
    this.sideDir = 1;
    this.stuckT = 0;
    this.deadT = 0;
  }

  onHitBy(player, t) {
    if (!player || this.state === 'dead') return;
    const d = Math.hypot(player.x - this.x, player.z - this.z);
    if (d < 22 && (!this.preferGen || Math.random() < 0.55)) {
      this.aggroId = player.id;
      this.aggroUntil = t + 4.5;
      this.retarget = 0;
    }
  }

  selectTarget(m) {
    const genAlive = m.generator.hp > 0;
    const p = m.nearestTarget(this.x, this.z);
    if (this.aggroId && m.t < this.aggroUntil) {
      const ap = m.players.get(this.aggroId);
      if (ap && m.isTargetable(ap)) {
        this.targetMode = 'player';
        this.target = ap;
        return;
      }
    }
    if (!p) {
      this.targetMode = 'generator';
      this.target = null;
      return;
    }
    const pDist = Math.hypot(p.x - this.x, p.z - this.z);
    const gDist = Math.max(0, Math.hypot(this.x - GENERATOR.x, this.z - GENERATOR.z) - GENERATOR.attackRadius);

    if (!genAlive) {
      this.targetMode = 'player';
      this.target = p;
      return;
    }

    if (this.preferGen) {
      if (pDist < 8.5 && pDist < gDist + 2) {
        this.targetMode = 'player';
        this.target = p;
      } else {
        this.targetMode = 'generator';
        this.target = null;
      }
    } else {
      if (pDist < 28 || pDist < gDist + 10) {
        this.targetMode = 'player';
        this.target = p;
      } else {
        this.targetMode = 'generator';
        this.target = null;
      }
    }
  }

  update(dt, m) {
    if (this.state === 'dead') {
      this.deadT += dt;
      return;
    }

    this.retarget -= dt;
    if (this.retarget <= 0 || (this.targetMode === 'player' && (!this.target || !m.isTargetable(this.target)))) {
      this.selectTarget(m);
      this.retarget = 0.45 + Math.random() * 0.35;
    }

    const gdx = GENERATOR.x - this.x;
    const gdz = GENERATOR.z - this.z;
    const gDistCenter = Math.hypot(gdx, gdz);

    // Handle active player attack animation
    if (this.state === 'attack') {
      this.attackT += dt;
      if (this.target) {
        const pdx = this.target.x - this.x;
        const pdz = this.target.z - this.z;
        const pdist = Math.hypot(pdx, pdz);
        this.yaw = Math.atan2(pdx, pdz);
        if (!this.didHit && this.attackT >= this.hitAt) {
          this.didHit = true;
          if (pdist <= this.reach + 0.45) m.damagePlayer(this.target, this.dmg, this);
        }
      }
      if (this.attackT >= this.attackDur) {
        this.state = 'chase';
        this.cooldown = this.cooldownMax;
      }
      return;
    }

    // Handle active generator attack animation
    if (this.state === 'attack_gen') {
      this.attackT += dt;
      this.yaw = Math.atan2(gdx, gdz);
      if (!this.didHit && this.attackT >= this.hitAt) {
        this.didHit = true;
        if (gDistCenter <= GENERATOR.attackRadius + 0.7 && m.generator.hp > 0) {
          const roundScale = 1 + Math.max(0, m.round - 1) * GAME.generator.dmgPerRoundScale;
          const mult = this.type === 'brute' ? 1.8 : 1.0;
          const dmg = Math.round(GAME.generator.baseAttackDmg * roundScale * mult);
          m.generator.damage(dmg, m.t, this);
        }
      }
      if (this.attackT >= this.attackDur) {
        this.state = 'move_gen';
        this.cooldown = GAME.generator.attackInterval;
      }
      return;
    }

    this.cooldown = Math.max(0, this.cooldown - dt);

    // Trigger attack if within reach of current target
    if (this.targetMode === 'player' && this.target) {
      const pdist = Math.hypot(this.target.x - this.x, this.target.z - this.z);
      if (pdist <= this.reach && this.cooldown <= 0) {
        this.state = 'attack';
        this.attackT = 0;
        this.didHit = false;
        return;
      }
    } else if (this.targetMode === 'generator' && m.generator.hp > 0) {
      if (gDistCenter <= GENERATOR.attackRadius + 0.35) {
        this.yaw = Math.atan2(gdx, gdz);
        if (this.cooldown <= 0) {
          this.state = 'attack_gen';
          this.attackT = 0;
          this.didHit = false;
        } else {
          this.state = 'move_gen';
        }
        return;
      }
    }

    // Compute desired destination point
    let tx, tz;
    if (this.targetMode === 'player' && this.target) {
      tx = this.target.x;
      tz = this.target.z;
    } else {
      // Spread around the generator perimeter ring based on approach angle
      const angle = Math.atan2(this.z - GENERATOR.z, this.x - GENERATOR.x);
      const r = GENERATOR.attackRadius - 0.15;
      tx = GENERATOR.x + Math.cos(angle) * r;
      tz = GENERATOR.z + Math.sin(angle) * r;
    }

    const dx = tx - this.x;
    const dz = tz - this.z;
    const dist = Math.hypot(dx, dz) || 1e-6;
    let mx = dx / dist;
    let mz = dz / dist;

    if (this.sideT > 0) {
      this.sideT -= dt;
      const a = this.sideDir * 1.05;
      const c = Math.cos(a), s = Math.sin(a);
      [mx, mz] = [mx * c - mz * s, mx * s + mz * c];
    }

    this.yaw = Math.atan2(mx, mz);

    if (this.targetMode === 'player' && this.target && Math.hypot(this.target.x - this.x, this.target.z - this.z) < 0.75) {
      this.state = 'chase';
      return;
    }

    const step = this.speed * dt;
    const pos = { x: this.x + mx * step, z: this.z + mz * step };

    // Separation from other live zombies
    for (const o of m.zombies) {
      if (o === this || o.state === 'dead') continue;
      const ox = pos.x - o.x;
      const oz = pos.z - o.z;
      const d = Math.hypot(ox, oz);
      if (d > 0 && d < 0.9) {
        const k = ((0.9 - d) / d) * 2.2 * dt;
        pos.x += ox * k;
        pos.z += oz * k;
      }
    }

    resolveCircle(pos, this.radius, m.zombieBoxes);
    const moved = Math.hypot(pos.x - this.x, pos.z - this.z);
    this.x = pos.x;
    this.z = pos.z;

    if (moved < step * 0.35 && dist > 1.2) {
      this.stuckT += dt;
      if (this.stuckT > 0.3) {
        this.sideT = 0.85;
        this.sideDir = Math.random() < 0.5 ? -1 : 1;
        this.stuckT = 0;
      }
    } else {
      this.stuckT = Math.max(0, this.stuckT - dt);
    }

    this.state = this.targetMode === 'generator' ? 'move_gen' : 'chase';
  }
}
