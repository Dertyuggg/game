import * as THREE from 'three';
import { PLATES } from '../config/map.js';
import { WEAPONS } from '../config/weapons.js';

// Emergency Entrance. All dimensions in metres. Tuning knobs: light intensities near the bottom.
export const ARENA = { R: 8, H: 4, T: 0.4 };

function noiseTexture(hex, variance, repeat) {
  const size = 64, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  const r = (hex >> 16) & 255, gr = (hex >> 8) & 255, b = hex & 255;
  for (let i = 0; i < size * size; i++) {
    const v = 1 + (Math.random() - 0.5) * variance;
    img.data[i * 4] = Math.min(255, r * v); img.data[i * 4 + 1] = Math.min(255, gr * v);
    img.data[i * 4 + 2] = Math.min(255, b * v); img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}


// Chalk-white gun silhouettes for the wall plates (drawn once on a canvas)
const OUTLINES = {
  smg: [[[30,100],[300,100],[300,128],[190,128],[190,150],[30,150]], [[205,128],[238,128],[238,225],[205,225]], [[300,108],[385,108],[385,120],[300,120]], [[30,106],[-5,150],[30,150]], [[120,150],[150,150],[142,200],[112,200]]],
  ar: [[[60,100],[330,100],[330,132],[60,132]], [[330,108],[470,108],[470,122],[330,122]], [[240,132],[285,132],[300,212],[255,212]], [[10,95],[60,95],[60,150],[10,170]], [[140,132],[170,132],[160,190],[132,190]], [[220,80],[262,80],[262,100],[220,100]]],
  shotgun: [[[90,105],[480,105],[480,120],[90,120]], [[90,128],[430,128],[430,140],[90,140]], [[270,116],[350,116],[350,150],[270,150]], [[30,105],[90,105],[90,152],[30,185],[10,185],[10,140]], [[110,120],[140,120],[132,185],[102,185]]],
  sniper: [[[100,110],[330,110],[330,135],[100,135]], [[330,118],[490,118],[490,128],[330,128]], [[160,82],[290,82],[290,104],[160,104]], [[165,104],[180,104],[180,110],[165,110]], [[40,108],[100,108],[100,150],[60,175],[20,175]], [[210,135],[240,135],[232,190],[202,190]]],
};
function plateTexture(weaponId) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 320);
  g.strokeStyle = '#d6e4ff'; g.lineWidth = 4; g.lineJoin = 'round'; g.shadowColor = '#6fa8ff'; g.shadowBlur = 10;
  g.save(); g.translate(0, 10);
  for (const poly of OUTLINES[weaponId] || []) { g.beginPath(); poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); }
  g.restore();
  g.shadowBlur = 0; g.fillStyle = '#e8e6e1'; g.textAlign = 'center';
  g.font = 'bold 38px "Arial Narrow", Arial, sans-serif'; g.fillText(WEAPONS[weaponId].name.toUpperCase(), 256, 268);
  g.fillStyle = '#e0a458'; g.font = 'bold 30px Arial, sans-serif'; g.fillText(`${WEAPONS[weaponId].price}`, 256, 304);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function signTexture(lines) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#c9c6bd'; g.textAlign = 'center';
  g.font = 'bold 54px "Arial Narrow", Arial, sans-serif'; g.fillText(lines[0], 256, 58);
  g.fillStyle = '#c9772f'; g.font = 'bold 34px Arial, sans-serif'; g.fillText(lines[1], 256, 106);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function stripeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#b5892a';
  for (let i = -64; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 16, 64); g.lineTo(i + 80, 0); g.lineTo(i + 64, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1.5); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildArena() {
  const { R, H, T } = ARENA;
  const group = new THREE.Group();
  const colliders = [];      // AABBs the player collides with
  const raycastMeshes = [];  // static meshes bullets can hit

  const mats = {
    floor: new THREE.MeshLambertMaterial({ map: noiseTexture(0x55544f, 0.35, 8) }),
    wall: new THREE.MeshLambertMaterial({ map: noiseTexture(0x6a6862, 0.25, 3) }),
    ceil: new THREE.MeshLambertMaterial({ color: 0x55575a }),
    rust: new THREE.MeshLambertMaterial({ color: 0x6a4630 }),
    wood: new THREE.MeshLambertMaterial({ color: 0x7a5530 }),
    metal: new THREE.MeshLambertMaterial({ color: 0x4a4f57 }),
    crate: new THREE.MeshLambertMaterial({ color: 0x5c4a35 }),
    night: new THREE.MeshBasicMaterial({ color: 0x141d30 }),
    red: new THREE.MeshBasicMaterial({ color: 0xa3322f }),
  };
  const fixtureMats = {
    warm: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    cold: new THREE.MeshBasicMaterial({ color: 0x7fa0d8 }),
  };

  function box(x0, y0, z0, x1, y1, z1, mat, collide = true, shoot = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    group.add(mesh);
    if (shoot) raycastMeshes.push(mesh);
    if (collide) colliders.push({ minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1 });
    return mesh;
  }

  // Shell
  box(-R - T, -0.2, -R - T, R + T, 0, R + T, mats.floor, false);
  box(-R - T, H, -R - T, R + T, H + 0.2, R + T, mats.ceil, false);
  box(-R - T, 0, R, R + T, H, R + T, mats.wall);          // south
  box(-R - T, 0, -R, -R, H, R, mats.wall);                // west
  // East wall with the locked exit door
  box(R, 0, -R, R + T, H, -1, mats.wall);
  box(R, 0, 1, R + T, H, R, mats.wall);
  box(R, 2.6, -1, R + T, H, 1, mats.wall);
  box(R, 0, -1, R + T, 2.6, 1, mats.rust);                // door
  box(R - 0.08, 2.75, -0.15, R, 2.95, 0.15, mats.red, false, false); // locked light

  // North wall with two windows (x 3..5 either side of centre)
  const windows = [];
  const gaps = [[-5, -3], [3, 5]];
  box(-R - T, 0, -R - T, -5, H, -R, mats.wall);
  box(-3, 0, -R - T, 3, H, -R, mats.wall);
  box(5, 0, -R - T, R + T, H, -R, mats.wall);
  gaps.forEach(([x0, x1], i) => {
    box(x0, 0, -R - T, x1, 1.0, -R, mats.wall);           // sill
    box(x0, 2.6, -R - T, x1, H, -R, mats.wall);           // lintel
    colliders.push({ minX: x0, maxX: x1, minY: 0, maxY: H, minZ: -R - T, maxZ: -R }); // opening is blocked
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 1.6), mats.night);
    backdrop.position.set((x0 + x1) / 2, 1.8, -R - T + 0.02); group.add(backdrop);
    const boards = [];
    [1.3, 1.75, 2.2].forEach((y, k) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.06), mats.wood);
      b.position.set((x0 + x1) / 2, y, -R + 0.08);
      b.rotation.z = (k - 1) * 0.04;
      group.add(b); raycastMeshes.push(b); boards.push(b);
    });
    windows.push({ id: `window-${i + 1}`, x: (x0 + x1) / 2, z: -R, boards });
  });

  // Cover and set dressing
  box(-6.6, 0, 3.0, -5.4, 0.9, 4.2, mats.crate);
  box(5.0, 0, 4.0, 6.0, 0.9, 5.0, mats.crate);
  box(-7.6, 0, -3.0, -6.4, 0.9, 2.0, mats.metal);         // lab bench
  box(-0.4, 0, -0.4, 0.4, H, 0.4, mats.wall);             // pillar
  [[6.8, -6.5], [6.3, -5.7]].forEach(([x, z]) => {        // barrels
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.0, 8), mats.rust);
    barrel.position.set(x, 0.5, z); group.add(barrel); raycastMeshes.push(barrel);
    colliders.push({ minX: x - 0.4, maxX: x + 0.4, minY: 0, maxY: 1.0, minZ: z - 0.4, maxZ: z + 0.4 });
  });

  // Lights: index 0 is always on; Low quality shows 1, Medium 2, High 3.
  const hemi = new THREE.HemisphereLight(0x8aa0c0, 0x2a2622, 2.2);
  group.add(hemi);
  const lightDefs = [
    { x: 0, z: 3, color: 0xffb066, intensity: 48, fixture: fixtureMats.warm, flicker: true },
    { x: 0, z: -3.5, color: 0x6f90d0, intensity: 35, fixture: fixtureMats.cold, flicker: false },
    { x: -5.5, z: -5.5, color: 0xffa050, intensity: 45, fixture: fixtureMats.warm, flicker: true },
  ];
  const lights = lightDefs.map(d => {
    const l = new THREE.PointLight(d.color, d.intensity, 0, 2);
    l.position.set(d.x, 3.4, d.z); group.add(l);
    box(d.x - 0.6, 3.85, d.z - 0.2, d.x + 0.6, 4.0, d.z + 0.2, d.fixture, false, false);
    return { light: l, base: d.intensity, flicker: d.flicker };
  });


  // ---- Atmosphere ----
  // Ceiling pipes
  const pipeMat = mats.rust;
  [-5.5, 5.5].forEach(z => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2 * R, 6), pipeMat);
    pipe.rotation.z = Math.PI / 2; pipe.position.set(0, 3.7, z); group.add(pipe);
  });
  // Hazard stripes by the locked door, blue neon strip, glowing monitor
  const stripes = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), new THREE.MeshLambertMaterial({ map: stripeTexture() }));
  stripes.rotation.x = -Math.PI / 2; stripes.position.set(R - 1.3, 0.012, 0); group.add(stripes);
  box(-R, 3.45, -R + 0.02, R, 3.52, -R + 0.08, new THREE.MeshBasicMaterial({ color: 0x3a6fe0 }), false, false);
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x5fa8ff });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.34), screenMat);
  screen.rotation.y = Math.PI / 2; screen.position.set(-R + 0.07, 1.35, -0.5); group.add(screen);
  box(-R, 1.1, -0.82, -R + 0.05, 1.6, -0.18, mats.metal, false, false);
  const alarmMat = new THREE.MeshBasicMaterial({ color: 0xa3322f });
  box(R - 0.14, 3.05, -0.2, R, 3.3, 0.2, alarmMat, false, false);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: signTexture(['PROJECT LUNA', 'EMERGENCY ENTRANCE']), transparent: true }));
  sign.rotation.y = Math.PI / 2; sign.position.set(-R + 0.06, 2.6, -5.2); group.add(sign);

  // ---- Wall weapon plates: dark panel + glowing outline of the gun ----
  const plateMats = [];
  PLATES.forEach(pl => {
    const yaw = Math.atan2(pl.nx, pl.nz);
    const holder = new THREE.Group(); holder.position.set(pl.x, pl.y, pl.z); holder.rotation.y = yaw; group.add(holder);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 0.06), new THREE.MeshLambertMaterial({ color: 0x15181d }));
    panel.position.z = -0.03; holder.add(panel);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.25, 0.04), mats.metal); frame.position.z = -0.06; holder.add(frame);
    const art = new THREE.MeshBasicMaterial({ map: plateTexture(pl.weapon), transparent: true, depthWrite: false, fog: false });
    plateMats.push(art);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), art); face.position.z = 0.02; holder.add(face);
  });

  // ---- Drifting dust (cheap points) ----
  const DUST = 60, dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 2 * (R - 0.5); dustPos[i * 3 + 1] = 0.3 + Math.random() * 3.4; dustPos[i * 3 + 2] = (Math.random() - 0.5) * 2 * (R - 0.5); }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xb8b2a4, size: 0.035, transparent: true, opacity: 0.5 }));
  group.add(dust);

  const spawns = [{ x: -1.5, z: 5.5, yaw: 0 }, { x: 1.5, z: 5.5, yaw: 0 }];

  function update(t) {
    const pulse = 0.78 + 0.22 * Math.sin(t * 2.2);
    plateMats.forEach((m, i) => { m.opacity = pulse * (i % 2 ? 0.95 : 1); });
    screenMat.color.setRGB(0.28 * (0.85 + 0.15 * Math.sin(t * 31)), 0.62, 1.0);
    const al = Math.max(0.15, Math.sin(t * 3.2)); alarmMat.color.setRGB(0.64 * al, 0.2 * al, 0.18 * al);
    const a = dustGeo.attributes.position;
    for (let i = 0; i < DUST; i++) { a.array[i * 3 + 1] += Math.sin(t * 0.7 + i) * 0.0008; a.array[i * 3] += Math.cos(t * 0.5 + i * 1.7) * 0.0006; }
    a.needsUpdate = true;
    for (const [i, l] of lights.entries()) {
      if (!l.flicker || !l.light.visible) continue;
      let f = 0.88 + 0.12 * Math.sin(t * 13 + i * 5);
      if (Math.sin(t * 37 + i) * Math.sin(t * 11.3) > 0.93) f *= 0.3; // occasional dropout
      l.light.intensity = l.base * f;
    }
  }

  return { group, colliders, raycastMeshes, spawns, windows, lights, update };
}
