// Mirrors client/src/game/Arena.js (Emergency Entrance). Keep both in sync.
const R = 8, H = 4, T = 0.4;
const box = (x0, y0, z0, x1, y1, z1) => ({ minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1 });

// Full-height walls and props: block zombies and bullets
export const SOLID = [
  box(-R - T, 0, R, R + T, H, R + T),                 // south wall
  box(-R - T, 0, -R, -R, H, R),                        // west wall
  box(R, 0, -R, R + T, H, -1), box(R, 0, 1, R + T, H, R), // east wall around the door
  box(R, 0, -1, R + T, 2.6, 1),                        // locked door
  box(-R - T, 0, -R - T, -5, H, -R), box(-3, 0, -R - T, 3, H, -R), box(5, 0, -R - T, R + T, H, -R), // north wall segments
  box(-6.6, 0, 3.0, -5.4, 0.9, 4.2), box(5.0, 0, 4.0, 6.0, 0.9, 5.0), // crates
  box(-7.6, 0, -3.0, -6.4, 0.9, 2.0),                  // lab bench
  box(-0.4, 0, -0.4, 0.4, H, 0.4),                     // pillar
  box(6.4, 0, -6.9, 7.2, 1.0, -6.1), box(5.9, 0, -6.1, 6.7, 1.0, -5.3), // barrels
];
// Window sills and lintels: bullets hit them, zombies climb through the gap between
export const WINDOW_PARTS = [
  box(-5, 0, -R - T, -3, 1.0, -R), box(-5, 2.6, -R - T, -3, H, -R),
  box(3, 0, -R - T, 5, 1.0, -R), box(3, 2.6, -R - T, 5, H, -R),
];
export const ZOMBIE_BOXES = SOLID;
export const BULLET_BOXES = [...SOLID, ...WINDOW_PARTS];

export const BOUNDS = { x: 7.7, z: 7.7 };
export const SPAWNS = [{ x: -1.5, z: 5.5, yaw: 0 }, { x: 1.5, z: 5.5, yaw: 0 }];
export const ZOMBIE_SPAWNS = [{ x: -4, z: -10.5, gateX: -4 }, { x: 4, z: -10.5, gateX: 4 }];

export const PLATES = [
  { id: 'plate-smg',     weapon: 'smg',     x: -2.5, y: 1.6, z: 7.95 },
  { id: 'plate-shotgun', weapon: 'shotgun', x: 2.5,  y: 1.6, z: 7.95 },
  { id: 'plate-ar',      weapon: 'ar',      x: 7.95, y: 1.6, z: -4.0 },
  { id: 'plate-sniper',  weapon: 'sniper',  x: 7.95, y: 1.6, z: 3.0 },
];
export const BUY_RANGE = 3.4;
