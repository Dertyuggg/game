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
  baseZombies: 6,
  zombiesPerRound: 3,
  points: { hit: 10, kill: 50, head: 20, round: 100 },
  maxAlive: r => Math.min(20, 8 + r),
  spawnInterval: r => Math.max(0.6, 2.0 - 0.15 * r),
  zombieHp: r => (r <= 9 ? 100 + 30 * (r - 1) : Math.round(340 * Math.pow(1.1, r - 9))),
  walkerSpeed: r => 1.4 + Math.min(1.3, r * 0.12),
  runnerSpeed: r => 3.0 + Math.min(1.3, r * 0.08),
  bruteSpeed: r => 1.1 + Math.min(0.8, r * 0.05),
};

export const ZOMBIE_TYPES = {
  walker: { code: 0, hp: 1.0, dmg: 30, reach: 1.1, cooldown: 1.1, scale: 1.0, radius: 0.38 },
  runner: { code: 1, hp: 0.7, dmg: 25, reach: 1.1, cooldown: 0.8, scale: 0.95, radius: 0.36 },
  brute:  { code: 2, hp: 4.0, dmg: 50, reach: 1.35, cooldown: 1.4, scale: 1.3, radius: 0.5 },
};

export const ROUND_LINES = [
  'HERE THEY COME.', 'STAY CLOSE.', 'KEEP MOVING.', "DON'T STOP SHOOTING.",
  "THEY'RE GETTING CLOSER.", 'WATCH EACH OTHER.', 'NO ONE GETS LEFT BEHIND.', 'HOLD THE LINE.',
];
