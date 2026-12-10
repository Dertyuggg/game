// Wall weapon plates. Positions mirror server/src/game/MapData.js.
// nx/nz is the direction the plate faces (into the room).
export const PLATES = [
  { id: 'plate-smg',     weapon: 'smg',     x: -2.5, y: 1.6, z: 7.95, nx: 0,  nz: -1 },
  { id: 'plate-shotgun', weapon: 'shotgun', x: 2.5,  y: 1.6, z: 7.95, nx: 0,  nz: -1 },
  { id: 'plate-ar',      weapon: 'ar',      x: 7.95, y: 1.6, z: -4.0, nx: -1, nz: 0 },
  { id: 'plate-sniper',  weapon: 'sniper',  x: 7.95, y: 1.6, z: 3.0,  nx: -1, nz: 0 },
];
export const PLATE_RANGE = 2.8;
