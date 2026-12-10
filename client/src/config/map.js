// Shared open-battlefield geometry & coordinates. Mirrors server/src/game/MapData.js.
// Coordinate system: 300x300 playable plain (x, z in [-145, 145]), generator at (0, 0).

export const MAP_SIZE = 300;
export const BOUNDS = { x: 144, z: 144 };

export const GENERATOR = {
  x: 0,
  y: 0,
  z: 0,
  minX: -1.7,
  maxX: 1.7,
  minY: 0,
  maxY: 2.7,
  minZ: -1.2,
  maxZ: 1.2,
  attackRadius: 2.75,
  repairRange: 4.8,
};

// Four walkable houses spread across the 4 quadrants of the open plain (each holds one weapon station)
export const HOUSES = [
  {
    id: 'house-west',
    name: 'West Farmhouse',
    x: -56, z: 22, w: 8.4, d: 7.2, h: 3.3, t: 0.3,
    doors: ['E', 'S'],
    windows: ['N'],
    wallColor: 0x6b5c4a, roofColor: 0x4b382c,
  },
  {
    id: 'house-south',
    name: 'Roadside House',
    x: 24, z: 54, w: 8.4, d: 7.2, h: 3.3, t: 0.3,
    doors: ['N', 'W'],
    windows: ['S'],
    wallColor: 0x636769, roofColor: 0x3b4046,
  },
  {
    id: 'house-east',
    name: 'Maintenance House',
    x: 58, z: -6, w: 8.4, d: 7.2, h: 3.3, t: 0.3,
    doors: ['W', 'S'],
    windows: ['N'],
    wallColor: 0x5c645a, roofColor: 0x5d3d2c,
  },
  {
    id: 'house-north',
    name: 'North Cabin',
    x: -28, z: -56, w: 8.4, d: 7.2, h: 3.3, t: 0.3,
    doors: ['S', 'E'],
    windows: ['W'],
    wallColor: 0x5f4d3b, roofColor: 0x383d36,
  },
];

const smoothstep = (e0, e1, x) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// Deterministic terrain elevation shared identically between client and server.
export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  let flatBlend = smoothstep(22, 42, r);
  // Keep the south road corridor relatively flat
  const roadFlatten = z > 14 ? 1 - 0.85 * (1 - smoothstep(4, 14, Math.abs(x))) : 1;
  // Flatten ground cleanly under each house so interiors sit level at y = 0
  for (const h of HOUSES) {
    const hd = Math.hypot(x - h.x, z - h.z);
    if (hd < 15) flatBlend *= smoothstep(6.5, 15, hd);
  }
  const rolling =
    (Math.sin(x * 0.032) * Math.cos(z * 0.029) * 1.15 +
      Math.sin((x + z) * 0.055) * 0.45 +
      Math.cos((x - z * 0.7) * 0.042) * 0.35) *
    flatBlend *
    roadFlatten;

  // Gentle rise into surrounding dusk hills outside the playable plain
  const edgeDist = Math.max(Math.abs(x) - 146, Math.abs(z) - 146, 0);
  const rim =
    edgeDist > 0
      ? Math.min(18, edgeDist * 0.28 + Math.sin(x * 0.09 + z * 0.07) * 1.6 * smoothstep(0, 12, edgeDist))
      : 0;
  return rolling + rim;
}

const box = (x0, y0, z0, x1, y1, z1) => ({ minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1 });

// Player spawns near the central concrete pad facing outward
export const SPAWNS = [
  { x: -4.5, z: 5.5, yaw: 0 },
  { x: 4.5, z: 5.5, yaw: 0 },
];

// Spread gun stations inside the 4 separate houses across the map
export const PLATES = [
  { id: 'plate-smg',     weapon: 'smg',     x: -59.85, y: 1.6, z: 22.0,  nx: 1,  nz: 0 },  // West Farmhouse
  { id: 'plate-shotgun', weapon: 'shotgun', x: 27.85,  y: 1.6, z: 54.0,  nx: -1, nz: 0 },  // Roadside House
  { id: 'plate-ar',      weapon: 'ar',      x: 61.85,  y: 1.6, z: -6.0,  nx: -1, nz: 0 },  // Maintenance House
  { id: 'plate-sniper',  weapon: 'sniper',  x: -28.0,  y: 1.6, z: -59.25, nx: 0, nz: 1 },  // North Cabin
];
export const PLATE_RANGE = 3.6;

// Perimeter sandbag / jersey barriers around the central pad (wide openings on N, S, E, W)
export const PAD_BARRIERS = [
  { x: -7.5, z: 11.2, w: 5.5, h: 1.15, d: 0.9 },
  { x: 7.5,  z: 11.2, w: 5.5, h: 1.15, d: 0.9 },
  { x: -7.5, z: -11.2, w: 5.5, h: 1.15, d: 0.9 },
  { x: 7.5,  z: -11.2, w: 5.5, h: 1.15, d: 0.9 },
  { x: -11.2, z: -7.5, w: 0.9, h: 1.15, d: 5.5 },
  { x: -11.2, z: 7.5,  w: 0.9, h: 1.15, d: 5.5 },
  { x: 11.2,  z: -7.5, w: 0.9, h: 1.15, d: 5.5 },
  { x: 11.2,  z: 7.5,  w: 0.9, h: 1.15, d: 5.5 },
];

// Scattered crates & barrels near central pad and East Maintenance House
export const CRATES = [
  { x: 54, z: 4, w: 1.6, h: 1.4, d: 1.6 },
  { x: 56, z: 4.5, w: 1.3, h: 1.1, d: 1.3 },
  { x: 54, z: -13, w: 1.8, h: 1.4, d: 1.5 },
  { x: -5.2, z: -4.2, w: 1.3, h: 1.0, d: 1.3 },
  { x: 5.4, z: 3.8, w: 1.2, h: 0.95, d: 1.2 },
];

export const BARRELS = [
  { x: 2.6, z: -2.2 },
  { x: 3.3, z: -1.7 },
  { x: 64.2, z: -4.5 },
  { x: 64.8, z: -3.5 },
  { x: 52.5, z: 6.2 },
];

// South Abandoned Road vehicles & road barriers
export const VEHICLES = [
  { x: -4.5, z: 48, w: 2.4, h: 1.6, d: 4.8, yaw: 0.25, color: 0x5c4738 },
  { x: 5.8,  z: 86, w: 2.6, h: 2.2, d: 5.8, yaw: -0.35, color: 0x435059 },
  { x: -34,  z: -42, w: 2.5, h: 1.7, d: 4.9, yaw: 1.1, color: 0x4f5547 },
];

export const ROAD_BARRIERS = [
  { x: -4.2, z: 31, w: 3.2, h: 1.05, d: 0.7 },
  { x: 4.5,  z: 64, w: 3.2, h: 1.05, d: 0.7 },
  { x: -2.8, z: 108, w: 3.6, h: 1.05, d: 0.7 },
];

// Playable-area trees (North tree line + sparse perimeter clusters)
export const TREES = [
  { x: -44, z: -64, s: 1.2 }, { x: -28, z: -74, s: 1.35 }, { x: -12, z: -68, s: 1.1 },
  { x: 6, z: -74, s: 1.3 }, { x: 22, z: -66, s: 1.15 }, { x: 38, z: -72, s: 1.25 },
  { x: -56, z: -86, s: 1.4 }, { x: -36, z: -92, s: 1.25 }, { x: -16, z: -88, s: 1.45 },
  { x: 8, z: -96, s: 1.2 }, { x: 30, z: -90, s: 1.35 }, { x: 52, z: -84, s: 1.25 },
  { x: -72, z: -108, s: 1.5 }, { x: -46, z: -116, s: 1.35 }, { x: -18, z: -114, s: 1.3 },
  { x: 14, z: -118, s: 1.4 }, { x: 44, z: -112, s: 1.5 }, { x: 74, z: -104, s: 1.3 },
  { x: -76, z: -38, s: 1.25 }, { x: -88, z: -12, s: 1.3 }, { x: -82, z: 34, s: 1.2 },
  { x: -64, z: 74, s: 1.35 }, { x: -94, z: 68, s: 1.4 },
  { x: 86, z: -48, s: 1.25 }, { x: 96, z: 38, s: 1.35 }, { x: 74, z: 76, s: 1.2 },
  { x: 44, z: 108, s: 1.3 }, { x: -38, z: 112, s: 1.35 },
];

// Scattered rock outcrops (playable area)
export const ROCKS = [
  { x: -36, z: 16, r: 2.1, h: 1.4 },
  { x: -58, z: -22, r: 2.5, h: 1.8 },
  { x: -72, z: 24, r: 1.9, h: 1.3 },
  { x: -48, z: 54, r: 2.2, h: 1.6 },
  { x: 34, z: -34, r: 2.0, h: 1.4 },
  { x: 46, z: 36, r: 2.4, h: 1.7 },
  { x: -16, z: -42, r: 1.8, h: 1.3 },
  { x: 24, z: -52, r: 2.1, h: 1.5 },
  { x: -96, z: -64, r: 2.8, h: 2.0 },
  { x: 94, z: -72, r: 2.6, h: 1.9 },
  { x: 88, z: 84, r: 2.7, h: 1.9 },
  { x: -86, z: 92, r: 2.5, h: 1.8 },
];

// Build exact AABB wall boxes for a house: solid walls, doorways (2.6m wide), and window openings (sill + lintel)
export function getHouseBoxes(h) {
  const hw = h.w / 2, hd = h.d / 2, t = h.t, H = h.h;
  const x0 = h.x - hw, x1 = h.x + hw, z0 = h.z - hd, z1 = h.z + hd;
  const doorHalf = 1.3, winHalf = 1.1;
  const solid = [];
  const windowBlockers = []; // block movement through windows while allowing bullets through the gap

  const addWall = (side, axisMin, axisMax, fixedMin, fixedMax, horiz) => {
    const mid = (axisMin + axisMax) / 2;
    const isDoor = h.doors.includes(side);
    const isWin = h.windows.includes(side);
    const seg = (a, b, y0, y1, arr) => {
      if (b - a <= 0.05) return;
      arr.push(horiz ? box(a, y0, fixedMin, b, y1, fixedMax) : box(fixedMin, y0, a, fixedMax, y1, b));
    };
    if (isDoor) {
      seg(axisMin, mid - doorHalf, 0, H, solid);
      seg(mid + doorHalf, axisMax, 0, H, solid);
      seg(mid - doorHalf, mid + doorHalf, 2.55, H, solid); // lintel above doorway
    } else if (isWin) {
      seg(axisMin, mid - winHalf, 0, H, solid);
      seg(mid + winHalf, axisMax, 0, H, solid);
      seg(mid - winHalf, mid + winHalf, 0, 1.05, solid);    // window sill
      seg(mid - winHalf, mid + winHalf, 2.35, H, solid);    // window lintel
      seg(mid - winHalf, mid + winHalf, 0, H, windowBlockers);
    } else {
      seg(axisMin, axisMax, 0, H, solid);
    }
  };

  addWall('N', x0, x1, z0, z0 + t, true);
  addWall('S', x0, x1, z1 - t, z1, true);
  addWall('W', z0 + t, z1 - t, x0, x0 + t, false);
  addWall('E', z0 + t, z1 - t, x1 - t, x1, false);
  return { solid, windowBlockers };
}

export function buildColliders() {
  const list = [];
  list.push(box(GENERATOR.minX, 0, GENERATOR.minZ, GENERATOR.maxX, GENERATOR.maxY, GENERATOR.maxZ));

  for (const b of PAD_BARRIERS) {
    list.push(box(b.x - b.w / 2, 0, b.z - b.d / 2, b.x + b.w / 2, b.h, b.z + b.d / 2));
  }

  // Houses (walls + window movement blockers)
  for (const h of HOUSES) {
    const { solid, windowBlockers } = getHouseBoxes(h);
    list.push(...solid, ...windowBlockers);
  }

  for (const c of CRATES) {
    const cy = terrainHeight(c.x, c.z);
    list.push(box(c.x - c.w / 2, cy, c.z - c.d / 2, c.x + c.w / 2, cy + c.h, c.z + c.d / 2));
  }
  for (const br of BARRELS) {
    const by = terrainHeight(br.x, br.z);
    list.push(box(br.x - 0.42, by, br.z - 0.42, br.x + 0.42, by + 1.05, br.z + 0.42));
  }
  for (const v of VEHICLES) {
    const vy = terrainHeight(v.x, v.z);
    const hw = Math.max(v.w, v.d) * 0.45;
    list.push(box(v.x - hw, vy, v.z - hw, v.x + hw, vy + v.h, v.z + hw));
  }
  for (const rb of ROAD_BARRIERS) {
    const ry = terrainHeight(rb.x, rb.z);
    list.push(box(rb.x - rb.w / 2, ry, rb.z - rb.d / 2, rb.x + rb.w / 2, ry + rb.h, rb.z + rb.d / 2));
  }
  for (const t of TREES) {
    const ty = terrainHeight(t.x, t.z);
    const tr = 0.38 * t.s;
    list.push(box(t.x - tr, ty, t.z - tr, t.x + tr, ty + 3.8 * t.s, t.z + tr));
  }
  for (const r of ROCKS) {
    const ry = terrainHeight(r.x, r.z);
    const rr = r.r * 0.72;
    list.push(box(r.x - rr, ry, r.z - rr, r.x + rr, ry + r.h, r.z + rr));
  }

  const B = 145;
  list.push(box(-B - 6, -5, -B - 6, B + 6, 12, -B));
  list.push(box(-B - 6, -5, B, B + 6, 12, B + 6));
  list.push(box(-B - 6, -5, -B, -B, 12, B));
  list.push(box(B, -5, -B, B + 6, 12, B));
  return list;
}
