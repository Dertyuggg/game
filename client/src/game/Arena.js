import * as THREE from 'three';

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

  const spawns = [{ x: -1.5, z: 5.5, yaw: 0 }, { x: 1.5, z: 5.5, yaw: 0 }];

  function update(t) {
    for (const [i, l] of lights.entries()) {
      if (!l.flicker || !l.light.visible) continue;
      let f = 0.88 + 0.12 * Math.sin(t * 13 + i * 5);
      if (Math.sin(t * 37 + i) * Math.sin(t * 11.3) > 0.93) f *= 0.3; // occasional dropout
      l.light.intensity = l.base * f;
    }
  }

  return { group, colliders, raycastMeshes, spawns, windows, lights, update };
}
