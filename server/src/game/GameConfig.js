// All balance numbers live here so they are easy to tune.
export const GAME = {
  tickHz: 30,
  snapshotHz: 15,
  countdown: 5,            // seconds before round 1
  intermission: 8,         // seconds between rounds
  startPoints: 500,
  playerHp: 100,
  regenDelay: 5,           // seconds without damage before health regenerates
  regenRate: 30,           // hp per second
  respawnProtect: 3,       // seconds of protection after respawning
  points: { hit: 10, kill: 50, head: 20, round: 100, repair: 75, revive: 50 },

  // Wave scaling (Spec 5.2: R1=6, R2=8, R3=10, R4=12, R5=15, R6+=+3/round)
  waveCount: r => {
    if (r <= 4) return 4 + r * 2;
    return 15 + (r - 5) * 3;
  },
  maxAlive: r => Math.min(24, 10 + r * 2),
  spawnInterval: r => Math.max(0.55, 1.9 - 0.14 * r),
  hpMultiplier: r => {
    const table = [1.0, 1.1, 1.2, 1.35, 1.5];
    return r <= 5 ? table[r - 1] : 1.5 + 0.15 * (r - 5);
  },
  speedMultiplier: r => {
    const table = [1.0, 1.0, 1.05, 1.05, 1.1];
    return r <= 5 ? table[r - 1] : Math.min(1.5, 1.1 + 0.04 * (r - 5));
  },
  zombieHp: r => Math.round(100 * GAME.hpMultiplier(r)),
  walkerSpeed: r => 3.2 * GAME.speedMultiplier(r),
  runnerSpeed: r => 5.3 * GAME.speedMultiplier(r),
  bruteSpeed: r => 2.5 * GAME.speedMultiplier(r),

  // Generator defense objective
  generator: {
    maxHp: 1000,
    startHp: 1000,
    criticalPct: 0.25,
    underAttackWindow: 4.0,
    repairAmount: 150,
    repairDuration: 3.0,
    repairCooldown: 20.0,
    repairRange: 4.8,
    baseAttackDmg: 10,
    attackInterval: 1.5,
    dmgPerRoundScale: 0.08,
  },

  // Co-op teammate revive
  revive: {
    duration: 3.0,
    range: 3.2,
    hpAfter: 60,
  },
};

export const ZOMBIE_TYPES = {
  walker: { code: 0, hp: 1.0, dmg: 25, reach: 1.35, cooldown: 1.1, scale: 1.0, radius: 0.42 },
  runner: { code: 1, hp: 0.75, dmg: 20, reach: 1.35, cooldown: 0.85, scale: 0.95, radius: 0.38 },
  brute:  { code: 2, hp: 3.6, dmg: 45, reach: 1.6, cooldown: 1.4, scale: 1.3, radius: 0.55 },
};

export const ROUND_LINES = [
  'HOLD THE GENERATOR.',
  'THEY ARE COMING FROM ALL SIDES.',
  'COVER THE APPROACHES.',
  'KEEP THE POWER ONLINE.',
  'WATCH YOUR FLANKS.',
  'REPAIR WHEN YOU HAVE COVER.',
  'STAY TOGETHER OUT THERE.',
  'DEFEND THE SITE.',
];
