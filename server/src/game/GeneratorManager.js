import { GAME } from './GameConfig.js';
import { GENERATOR } from './MapData.js';

const r2 = v => Math.round(v * 100) / 100;

export class GeneratorManager {
  constructor(match) {
    this.match = match;
    const cfg = GAME.generator;
    this.maxHp = cfg.maxHp;
    this.hp = cfg.startHp;
    this.status = 'ONLINE';
    this.lastHitAt = -99;
    this.attackingCount = 0;

    this.repairBy = null;
    this.repairProg = 0;
    this.repairReadyAt = 0;
    this.repairsCompleted = 0;
    this.totalDamageTaken = 0;
  }

  computeStatus(t) {
    if (this.hp <= 0) return 'DESTROYED';
    if (this.hp <= this.maxHp * GAME.generator.criticalPct) return 'CRITICAL';
    if (this.attackingCount > 0 || t - this.lastHitAt <= GAME.generator.underAttackWindow) return 'UNDER_ATTACK';
    return 'ONLINE';
  }

  syncStatus(t, forceEmit = false) {
    const next = this.computeStatus(t);
    if (next !== this.status || forceEmit) {
      const prev = this.status;
      this.status = next;
      this.match.emit('generator:state', {
        status: next,
        prev,
        hp: Math.round(this.hp),
        maxHp: this.maxHp,
        cooldown: r2(Math.max(0, this.repairReadyAt - t)),
      });
    }
  }

  damage(amount, t, zombie) {
    if (this.hp <= 0 || this.match.phase === 'ended' || amount <= 0) return;
    this.hp = Math.max(0, this.hp - amount);
    this.totalDamageTaken += amount;
    this.lastHitAt = t;
    this.match.emit('generator:hit', {
      amt: amount,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      zid: zombie?.id ?? null,
    });
    this.syncStatus(t);
    if (this.hp <= 0) {
      this.repairBy = null;
      this.repairProg = 0;
      this.match.endMatch('generator');
    }
  }

  startRepair(player, t) {
    if (!player || player.state !== 'alive' || !this.match.isConnected(player)) {
      return { ok: false, error: 'Cannot repair right now.' };
    }
    if (this.match.phase === 'ended' || this.hp <= 0) {
      return { ok: false, error: 'Generator is destroyed.' };
    }
    if (this.hp >= this.maxHp) {
      return { ok: false, error: 'Generator is already at full health.' };
    }
    if (t < this.repairReadyAt) {
      const rem = Math.ceil(this.repairReadyAt - t);
      return { ok: false, error: `Repair on cooldown (${rem}s).` };
    }
    if (this.repairBy && this.repairBy !== player.id) {
      return { ok: false, error: 'Teammate is already repairing.' };
    }
    const d = Math.hypot(player.x - GENERATOR.x, player.z - GENERATOR.z);
    if (d > GAME.generator.repairRange) {
      return { ok: false, error: 'Move closer to the generator.' };
    }
    if (this.repairBy === player.id) return { ok: true };
    this.repairBy = player.id;
    this.repairProg = 0;
    player.reloading = false;
    return { ok: true };
  }

  cancelRepair(playerId) {
    if (this.repairBy === playerId) {
      this.repairBy = null;
      this.repairProg = 0;
    }
  }

  update(dt, t) {
    if (this.hp <= 0) return;
    this.attackingCount = this.match.zombies.reduce(
      (n, z) => n + (z.state === 'attack_gen' ? 1 : 0),
      0
    );

    if (this.repairBy) {
      const p = this.match.players.get(this.repairBy);
      const dist = p ? Math.hypot(p.x - GENERATOR.x, p.z - GENERATOR.z) : Infinity;
      if (!p || p.state !== 'alive' || !this.match.isConnected(p) || dist > GAME.generator.repairRange + 0.5 || this.hp >= this.maxHp) {
        this.cancelRepair(this.repairBy);
      } else {
        this.repairProg += dt;
        if (this.repairProg >= GAME.generator.repairDuration) {
          const before = this.hp;
          this.hp = Math.min(this.maxHp, this.hp + GAME.generator.repairAmount);
          const healed = Math.round(this.hp - before);
          this.repairReadyAt = t + GAME.generator.repairCooldown;
          this.repairBy = null;
          this.repairProg = 0;
          this.repairsCompleted++;
          p.pts += GAME.points.repair;
          p.stats.repairs = (p.stats.repairs || 0) + 1;
          this.match.emit('generator:repaired', {
            by: p.id,
            name: p.name,
            healed,
            hp: Math.round(this.hp),
            maxHp: this.maxHp,
          });
          this.syncStatus(t, true);
          return;
        }
      }
    }

    this.syncStatus(t);
  }

  toSnapshot(t) {
    return {
      hp: Math.round(this.hp),
      max: this.maxHp,
      st: this.status,
      rb: this.repairBy,
      rp: this.repairBy ? r2(Math.min(1, this.repairProg / GAME.generator.repairDuration)) : 0,
      cd: r2(Math.max(0, this.repairReadyAt - t)),
    };
  }
}
