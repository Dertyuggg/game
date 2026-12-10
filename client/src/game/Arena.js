import * as THREE from 'three';
import {
  BOUNDS,
  GENERATOR,
  PLATES,
  SPAWNS,
  PAD_BARRIERS,
  HOUSES,
  getHouseBoxes,
  CRATES,
  BARRELS,
  VEHICLES,
  ROAD_BARRIERS,
  TREES,
  ROCKS,
  terrainHeight,
  buildColliders,
} from '../config/map.js';
import { WEAPONS } from '../config/weapons.js';

export const ARENA = { R: 145, H: 40, T: 1 };

function noiseTexture(hex, variance, repeat) {
  const size = 64, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  const r = (hex >> 16) & 255, gr = (hex >> 8) & 255, b = hex & 255;
  for (let i = 0; i < size * size; i++) {
    const v = 1 + (Math.random() - 0.5) * variance;
    img.data[i * 4] = Math.min(255, r * v);
    img.data[i * 4 + 1] = Math.min(255, gr * v);
    img.data[i * 4 + 2] = Math.min(255, b * v);
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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
  g.fillStyle = 'rgba(15, 20, 28, 0.85)';
  g.fillRect(8, 8, 496, 304);
  g.strokeStyle = '#d6e4ff'; g.lineWidth = 4; g.lineJoin = 'round'; g.shadowColor = '#6fa8ff'; g.shadowBlur = 10;
  g.save(); g.translate(0, 10);
  for (const poly of OUTLINES[weaponId] || []) {
    g.beginPath();
    poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
  }
  g.restore();
  g.shadowBlur = 0; g.fillStyle = '#e8e6e1'; g.textAlign = 'center';
  g.font = 'bold 38px "Arial Narrow", Arial, sans-serif'; g.fillText(WEAPONS[weaponId].name.toUpperCase(), 256, 268);
  g.fillStyle = '#e0a458'; g.font = 'bold 30px Arial, sans-serif'; g.fillText(`${WEAPONS[weaponId].price}`, 256, 304);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function stripeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#b5892a';
  for (let i = -64; i < 128; i += 32) {
    g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 16, 64); g.lineTo(i + 80, 0); g.lineTo(i + 64, 0); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 1); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSkyDome() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#2a3748');  // high overcast dusk sky
  grad.addColorStop(0.45, '#4c5e72'); // mid slate
  grad.addColorStop(0.72, '#7d7a74'); // warm late-afternoon horizon haze
  grad.addColorStop(1.0, '#4f5752');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(340, 18, 12),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
}

function makeGenBarCanvas() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  return c;
}

function drawGenBar(canvas, hp, maxHp, status) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 256, 48);
  g.fillStyle = 'rgba(12, 16, 22, 0.84)';
  g.fillRect(4, 4, 248, 40);
  g.strokeStyle = status === 'CRITICAL' ? '#e04f47' : status === 'UNDER_ATTACK' ? '#e0a458' : '#5fa8ff';
  g.lineWidth = 2;
  g.strokeRect(4, 4, 248, 40);
  const pct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  g.fillStyle = status === 'CRITICAL' || pct <= 0.25 ? '#c9453f' : status === 'UNDER_ATTACK' ? '#d98c36' : '#4f9a5a';
  g.fillRect(10, 24, Math.round(236 * pct), 14);
  g.fillStyle = '#e8e6e1';
  g.font = 'bold 14px sans-serif';
  g.textAlign = 'center';
  const label = status === 'DESTROYED' ? 'GENERATOR DESTROYED' : `GENERATOR ${Math.round(hp)}/${maxHp}`;
  g.fillText(label, 128, 19);
}

export function buildArena() {
  const group = new THREE.Group();
  const colliders = buildColliders();
  const raycastMeshes = [];

  const mats = {
    concrete: new THREE.MeshLambertMaterial({ map: noiseTexture(0x6e716d, 0.22, 6) }),
    road: new THREE.MeshLambertMaterial({ map: noiseTexture(0x3a3d40, 0.28, 8) }),
    sandbag: new THREE.MeshLambertMaterial({ color: 0x7b7159 }),
    rust: new THREE.MeshLambertMaterial({ color: 0x6a432d }),
    wood: new THREE.MeshLambertMaterial({ color: 0x6f5134 }),
    metal: new THREE.MeshLambertMaterial({ color: 0x454c54 }),
    darkMetal: new THREE.MeshLambertMaterial({ color: 0x2a2f35 }),
    crate: new THREE.MeshLambertMaterial({ color: 0x604e38 }),
    genBody: new THREE.MeshLambertMaterial({ color: 0x3b4d3e }),
    genAccent: new THREE.MeshLambertMaterial({ color: 0xc9772f }),
    cable: new THREE.MeshLambertMaterial({ color: 0x1d2024 }),
    rock: new THREE.MeshLambertMaterial({ color: 0x5c605c, flatShading: true }),
    trunk: new THREE.MeshLambertMaterial({ color: 0x4d3a2a }),
    foliage: new THREE.MeshLambertMaterial({ color: 0x394b36, flatShading: true }),
    fence: new THREE.MeshLambertMaterial({ color: 0x58493a }),
    grassTuft: new THREE.MeshLambertMaterial({ color: 0x576742 }),
    hazard: new THREE.MeshLambertMaterial({ map: stripeTexture() }),
  };

  // ---- Sky & Atmospheric Lighting ----
  const sky = makeSkyDome();
  group.add(sky);

  const hemi = new THREE.HemisphereLight(0x9fb5cc, 0x3d4436, 1.55);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(0xffd7ad, 1.35);
  sun.position.set(85, 68, -55);
  group.add(sun);

  // Generator point lights (controlled by graphics quality setting)
  const genLight = new THREE.PointLight(0x7fe0ff, 34, 28, 1.6);
  genLight.position.set(0, 3.2, 0);
  group.add(genLight);

  const beaconLight = new THREE.PointLight(0xffa642, 42, 36, 1.5);
  beaconLight.position.set(0, 11.6, 0);
  group.add(beaconLight);

  const perimeterLight = new THREE.PointLight(0xffb468, 28, 24, 1.6);
  perimeterLight.position.set(0, 3.2, 7.5);
  group.add(perimeterLight);

  const lights = [
    { light: genLight, base: 34, flicker: false },
    { light: beaconLight, base: 42, flicker: false },
    { light: perimeterLight, base: 28, flicker: true },
  ];

  // ---- Low-Poly Vertex-Colored Terrain (460x460m with distant horizon hills) ----
  const terrainGeo = new THREE.PlaneGeometry(460, 460, 115, 115);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cGrass = new THREE.Color(0x4e5c3d);
  const cDry = new THREE.Color(0x5e5c40);
  const cDirt = new THREE.Color(0x584d3b);
  const cHill = new THREE.Color(0x3a4635);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = terrainHeight(x, z);
    posAttr.setY(i, y);

    const r = Math.hypot(x, z);
    const n = 0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.06);
    tmpColor.copy(cGrass).lerp(cDry, n * 0.65);
    if (r < 24) tmpColor.lerp(cDirt, 1 - r / 24);
    if (y > 2.2) tmpColor.lerp(cHill, Math.min(1, (y - 2.2) / 8));
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  group.add(terrainMesh);
  raycastMeshes.push(terrainMesh);

  // ---- Center: Concrete Pad & Defensive Perimeter ----
  const pad = new THREE.Mesh(new THREE.BoxGeometry(19, 0.14, 19), mats.concrete);
  pad.position.set(0, 0.01, 0);
  group.add(pad);
  raycastMeshes.push(pad);

  // Hazard border strips around generator plinth
  const hz1 = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.2), mats.hazard);
  hz1.rotation.x = -Math.PI / 2;
  hz1.position.set(0, 0.085, 0);
  group.add(hz1);

  for (const b of PAD_BARRIERS) {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mats.sandbag);
    barrier.position.set(b.x, b.h / 2, b.z);
    group.add(barrier);
    raycastMeshes.push(barrier);
  }

  // ---- Central Generator Model & Beacon ----
  const genGroup = new THREE.Group();
  group.add(genGroup);

  const addGenPart = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    genGroup.add(m);
    raycastMeshes.push(m);
    return m;
  };

  // Plinth + main generator housing
  addGenPart(new THREE.BoxGeometry(3.5, 0.35, 2.5), mats.concrete, 0, 0.175, 0);
  const genHousing = addGenPart(new THREE.BoxGeometry(3.1, 1.85, 2.0), mats.genBody, 0, 1.25, 0);
  // Roof cowling & orange accent stripe
  addGenPart(new THREE.BoxGeometry(3.25, 0.22, 2.15), mats.darkMetal, 0, 2.28, 0);
  addGenPart(new THREE.BoxGeometry(3.14, 0.16, 2.04), mats.genAccent, 0, 1.85, 0);
  // Exhaust pipes
  addGenPart(new THREE.CylinderGeometry(0.11, 0.13, 1.25, 7), mats.rust, -1.0, 2.9, -0.55);
  addGenPart(new THREE.CylinderGeometry(0.11, 0.13, 1.25, 7), mats.rust, -0.55, 2.9, -0.55);
  // Side fuel tanks
  addGenPart(new THREE.CylinderGeometry(0.32, 0.32, 1.6, 8), mats.genAccent, 0.5, 0.7, 1.18, 0, 0, Math.PI / 2);
  addGenPart(new THREE.CylinderGeometry(0.32, 0.32, 1.6, 8), mats.rust, 0.5, 0.7, -1.18, 0, 0, Math.PI / 2);

  // Heavy power cables snaking onto the pad
  addGenPart(new THREE.BoxGeometry(0.14, 0.08, 6.2), mats.cable, -0.6, 0.08, 4.1, 0, 0.12, 0);
  addGenPart(new THREE.BoxGeometry(6.2, 0.08, 0.14), mats.cable, 4.1, 0.08, 0.5, 0, -0.08, 0);

  // Animated spinning rotor on the front (+Z) face
  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(-0.65, 1.2, 1.03);
  genGroup.add(rotorPivot);
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0xd9a74a });
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.08), bladeMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.08), bladeMat);
  rotorPivot.add(blade1, blade2);
  const rotorHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 8), mats.darkMetal);
  rotorHub.rotation.x = Math.PI / 2;
  rotorPivot.add(rotorHub);

  // Status indicator light panels (front + back)
  const statusMat = new THREE.MeshBasicMaterial({ color: 0x45e89a });
  const statusPanel1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.25, 0.06), statusMat);
  statusPanel1.position.set(0.85, 1.4, 1.01);
  const statusPanel2 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.25, 0.06), statusMat);
  statusPanel2.position.set(0.85, 1.4, -1.01);
  genGroup.add(statusPanel1, statusPanel2);

  // Tall beacon antenna mast (11.5m high so visible across the entire 300x300 battlefield)
  addGenPart(new THREE.CylinderGeometry(0.1, 0.18, 9.2, 6), mats.metal, 0.9, 6.9, 0);
  addGenPart(new THREE.BoxGeometry(1.1, 0.08, 0.08), mats.metal, 0.9, 9.5, 0);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x5ce8ff });
  const beaconBulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), beaconMat);
  beaconBulb.position.set(0.9, 11.65, 0);
  genGroup.add(beaconBulb);

  // World-space health bar sprite above generator
  const genBarCanvas = makeGenBarCanvas();
  drawGenBar(genBarCanvas, 1000, 1000, 'ONLINE');
  const genBarTex = new THREE.CanvasTexture(genBarCanvas);
  genBarTex.colorSpace = THREE.SRGBColorSpace;
  const genBarSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: genBarTex, transparent: true, depthTest: false }));
  genBarSprite.position.set(0, 4.1, 0);
  genBarSprite.scale.set(3.8, 0.72, 1);
  genBarSprite.renderOrder = 6;
  genGroup.add(genBarSprite);

  // Pooled smoke/spark particles rising from generator when damaged/critical
  const GEN_PARTICLES = 18;
  const genParticles = [];
  const smokeGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x33363b, transparent: true, opacity: 0.65 });
  const sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  const genSparkMat = new THREE.MeshBasicMaterial({ color: 0xffb84d });
  for (let i = 0; i < GEN_PARTICLES; i++) {
    const isSpark = i % 3 === 0;
    const m = new THREE.Mesh(isSpark ? sparkGeo : smokeGeo, isSpark ? genSparkMat : smokeMat);
    m.visible = false;
    genGroup.add(m);
    genParticles.push({ mesh: m, isSpark, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0 });
  }

  // ---- Wall Weapon Stations (spread across the 4 separate houses) ----
  const plateMats = [];
  PLATES.forEach(pl => {
    const yaw = Math.atan2(pl.nx, pl.nz);
    const holder = new THREE.Group();
    holder.position.set(pl.x, pl.y, pl.z);
    holder.rotation.y = yaw;
    group.add(holder);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 0.06), new THREE.MeshLambertMaterial({ color: 0x15181d }));
    panel.position.z = -0.03;
    holder.add(panel);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.25, 0.04), mats.metal);
    frame.position.z = -0.06;
    holder.add(frame);
    const art = new THREE.MeshBasicMaterial({ map: plateTexture(pl.weapon), transparent: true, depthWrite: false });
    plateMats.push(art);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), art);
    face.position.z = 0.02;
    holder.add(face);
  });

  // ---- South Abandoned Road ----
  const roadStrip = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.06, 128), mats.road);
  roadStrip.position.set(0, 0.02, 74);
  group.add(roadStrip);

  // Dashed road markings (instanced)
  const dashGeo = new THREE.BoxGeometry(0.28, 0.07, 3.2);
  const dashMat = new THREE.MeshLambertMaterial({ color: 0xb0984c });
  const dashCount = 14;
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashCount; i++) {
    const z = 18 + i * 8.5;
    dummy.position.set(0, terrainHeight(0, z) + 0.04, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  group.add(dashes);

  // Utility poles along the road
  for (const z of [26, 56, 88, 120]) {
    const px = 6.2;
    const py = terrainHeight(px, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 7.2, 6), mats.wood);
    pole.position.set(px, py + 3.6, z);
    group.add(pole);
    raycastMeshes.push(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.14), mats.wood);
    arm.position.set(px, py + 6.7, z);
    group.add(arm);
  }

  // Abandoned vehicles
  for (const v of VEHICLES) {
    const vy = terrainHeight(v.x, v.z);
    const vg = new THREE.Group();
    vg.position.set(v.x, vy, v.z);
    vg.rotation.y = v.yaw;
    group.add(vg);
    const bodyMat = new THREE.MeshLambertMaterial({ color: v.color });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(v.w, v.h * 0.55, v.d), bodyMat);
    chassis.position.y = v.h * 0.38;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(v.w * 0.88, v.h * 0.48, v.d * 0.48), bodyMat);
    cabin.position.set(0, v.h * 0.78, -v.d * 0.06);
    vg.add(chassis, cabin);
    raycastMeshes.push(chassis, cabin);
    for (const [wx, wz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 8), mats.cable);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx * v.w * 0.48, 0.36, wz * v.d * 0.32);
      vg.add(wheel);
    }
  }

  for (const rb of ROAD_BARRIERS) {
    const ry = terrainHeight(rb.x, rb.z);
    const m = new THREE.Mesh(new THREE.BoxGeometry(rb.w, rb.h, rb.d), mats.concrete);
    m.position.set(rb.x, ry + rb.h / 2, rb.z);
    group.add(m);
    raycastMeshes.push(m);
  }

  // ---- Four Walkable Houses across the Open Plain ----
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffc875 });
  const woodFloorMat = new THREE.MeshLambertMaterial({ color: 0x524234 });
  for (const h of HOUSES) {
    const wallMat = new THREE.MeshLambertMaterial({ color: h.wallColor });
    const roofMat = new THREE.MeshLambertMaterial({ color: h.roofColor });

    // Level floor slab
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(h.w, 0.08, h.d), woodFloorMat);
    floorMesh.position.set(h.x, 0.04, h.z);
    group.add(floorMesh);
    raycastMeshes.push(floorMesh);

    // Walls matching server colliders
    const { solid } = getHouseBoxes(h);
    for (const b of solid) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ), wallMat);
      m.position.set((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
      group.add(m);
      raycastMeshes.push(m);
    }

    // Low-poly pitched gable roof + ridge beam
    const roofSlope = 0.42;
    const halfSpan = (h.d + 0.9) / 2;
    const slopeLen = halfSpan / Math.cos(roofSlope);
    for (const dir of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.9, 0.16, slopeLen), roofMat);
      panel.position.set(h.x, h.h + Math.sin(roofSlope) * (halfSpan * 0.5) - 0.05, h.z + dir * halfSpan * 0.5);
      panel.rotation.x = dir * roofSlope;
      group.add(panel);
      raycastMeshes.push(panel);
    }
    const peakH = h.h + Math.tan(roofSlope) * halfSpan;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(h.w + 1.0, 0.18, 0.22), mats.darkMetal);
    ridge.position.set(h.x, peakH - 0.02, h.z);
    group.add(ridge);

    // Warm doorway beacon strips above each door so houses are easy to spot across the field
    for (const side of h.doors) {
      const horiz = side === 'N' || side === 'S';
      const lx = side === 'W' ? h.x - h.w / 2 - 0.06 : side === 'E' ? h.x + h.w / 2 + 0.06 : h.x;
      const lz = side === 'N' ? h.z - h.d / 2 - 0.06 : side === 'S' ? h.z + h.d / 2 + 0.06 : h.z;
      const lantern = new THREE.Mesh(
        new THREE.BoxGeometry(horiz ? 0.9 : 0.14, 0.16, horiz ? 0.14 : 0.9),
        lanternMat
      );
      lantern.position.set(lx, 2.7, lz);
      group.add(lantern);
    }

    // Subtle interior ceiling strip
    const innerBulb = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.35), lanternMat);
    innerBulb.position.set(h.x, h.h - 0.08, h.z);
    group.add(innerBulb);
  }

  for (const c of CRATES) {
    const cy = terrainHeight(c.x, c.z);
    const m = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.crate);
    m.position.set(c.x, cy + c.h / 2, c.z);
    group.add(m);
    raycastMeshes.push(m);
  }
  for (const br of BARRELS) {
    const by = terrainHeight(br.x, br.z);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 8), mats.rust);
    m.position.set(br.x, by + 0.525, br.z);
    group.add(m);
    raycastMeshes.push(m);
  }

  // ---- Instanced Trees (Playable + Outer Horizon Silhouettes) ----
  const outerTrees = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const rad = 152 + (i % 5) * 9;
    outerTrees.push({ x: Math.cos(a) * rad, z: Math.sin(a) * rad, s: 1.5 + (i % 4) * 0.25 });
  }
  const allTrees = [...TREES, ...outerTrees];
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 3.8, 6);
  const canopyGeo1 = new THREE.ConeGeometry(2.1, 4.4, 6);
  const canopyGeo2 = new THREE.ConeGeometry(1.55, 3.6, 6);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.trunk, allTrees.length);
  const canopyInst1 = new THREE.InstancedMesh(canopyGeo1, mats.foliage, allTrees.length);
  const canopyInst2 = new THREE.InstancedMesh(canopyGeo2, mats.foliage, allTrees.length);

  allTrees.forEach((t, i) => {
    const ty = terrainHeight(t.x, t.z);
    dummy.rotation.set(0, (i * 1.13) % Math.PI, 0);
    dummy.scale.setScalar(t.s);
    dummy.position.set(t.x, ty + 1.9 * t.s, t.z);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, ty + 4.4 * t.s, t.z);
    dummy.updateMatrix();
    canopyInst1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, ty + 6.4 * t.s, t.z);
    dummy.updateMatrix();
    canopyInst2.setMatrixAt(i, dummy.matrix);
  });
  group.add(trunkInst, canopyInst1, canopyInst2);
  raycastMeshes.push(trunkInst);

  // ---- Instanced Rocks ----
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const outerRocks = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.15;
    const rad = 147 + (i % 3) * 5;
    outerRocks.push({ x: Math.cos(a) * rad, z: Math.sin(a) * rad, r: 2.5 + (i % 3) * 0.8, h: 1.8 + (i % 3) * 0.5 });
  }
  const allRocks = [...ROCKS, ...outerRocks];
  const rockInst = new THREE.InstancedMesh(rockGeo, mats.rock, allRocks.length);
  allRocks.forEach((r, i) => {
    const ry = terrainHeight(r.x, r.z);
    dummy.position.set(r.x, ry + r.h * 0.35, r.z);
    dummy.rotation.set(i * 0.4, i * 0.9, 0);
    dummy.scale.set(r.r, r.h * 0.7, r.r * 0.9);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(rockInst);
  raycastMeshes.push(rockInst);

  // ---- Instanced Natural Perimeter Fence Line (around +/- 145) ----
  const posts = [];
  const rails = [];
  const B = BOUNDS.x + 1;
  for (let p = -B; p <= B; p += 10) {
    posts.push([p, -B], [p, B], [-B, p], [B, p]);
    if (p < B) {
      rails.push([p + 5, -B, 0], [p + 5, B, 0], [-B, p + 5, Math.PI / 2], [B, p + 5, Math.PI / 2]);
    }
  }
  const postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 2.0, 0.24), mats.fence, posts.length);
  posts.forEach(([x, z], i) => {
    dummy.position.set(x, terrainHeight(x, z) + 1.0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);
  });
  const railInst = new THREE.InstancedMesh(new THREE.BoxGeometry(10.0, 0.14, 0.12), mats.fence, rails.length);
  rails.forEach(([x, z, ry], i) => {
    dummy.position.set(x, terrainHeight(x, z) + 1.35, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    railInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(postInst, railInst);

  // ---- Sparse Instanced Grass Tufts (lightweight, disabled on Low graphics) ----
  const grassCount = 220;
  const grassInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.65, 4), mats.grassTuft, grassCount);
  let gi = 0;
  for (let i = 0; i < grassCount * 2 && gi < grassCount; i++) {
    const a = i * 2.39996;
    const rad = 16 + ((i * 37) % 120);
    const gx = Math.cos(a) * rad, gz = Math.sin(a) * rad;
    if (Math.abs(gx) < 6 && gz > 10) continue; // keep off the road
    dummy.position.set(gx, terrainHeight(gx, gz) + 0.25, gz);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(0.8 + (i % 3) * 0.25, 0.7 + (i % 4) * 0.25, 0.8);
    dummy.updateMatrix();
    grassInst.setMatrixAt(gi++, dummy.matrix);
  }
  grassInst.count = gi;
  group.add(grassInst);

  // ---- State Tracking for Generator Visuals ----
  let lastGenHash = '';
  let genStatus = 'ONLINE';
  let genHp = 1000;
  let genMaxHp = 1000;

  function syncGenerator(gen) {
    if (!gen) return;
    genStatus = gen.st || 'ONLINE';
    genHp = gen.hp ?? 1000;
    genMaxHp = gen.max ?? 1000;
    const hash = `${genHp}:${genMaxHp}:${genStatus}`;
    if (hash !== lastGenHash) {
      lastGenHash = hash;
      drawGenBar(genBarCanvas, genHp, genMaxHp, genStatus);
      genBarTex.needsUpdate = true;
    }
  }

  function spawnGenParticle(isSpark) {
    const p = genParticles.find(x => x.life <= 0 && x.isSpark === isSpark) || genParticles.find(x => x.life <= 0);
    if (!p) return;
    p.life = p.maxLife = isSpark ? 0.35 + Math.random() * 0.25 : 1.0 + Math.random() * 0.6;
    p.mesh.position.set((Math.random() - 0.5) * 2.2, 1.5 + Math.random() * 0.8, (Math.random() - 0.5) * 1.4);
    p.vx = (Math.random() - 0.5) * (isSpark ? 3.5 : 0.6);
    p.vy = isSpark ? 1.8 + Math.random() * 2.4 : 1.2 + Math.random() * 1.1;
    p.vz = (Math.random() - 0.5) * (isSpark ? 3.5 : 0.6);
    p.mesh.visible = true;
  }

  function triggerGenHit() {
    for (let i = 0; i < 4; i++) spawnGenParticle(true);
  }

  function applyQuality(quality) {
    grassInst.visible = quality !== 'low';
  }

  let smokeClock = 0;
  function update(t, dt = 0.016) {
    const pulse = 0.78 + 0.22 * Math.sin(t * 2.2);
    plateMats.forEach((m, i) => { m.opacity = pulse * (i % 2 ? 0.95 : 1); });

    // Generator animations & state visuals
    const destroyed = genStatus === 'DESTROYED';
    const critical = genStatus === 'CRITICAL';
    const underAttack = genStatus === 'UNDER_ATTACK';

    if (!destroyed) {
      rotorPivot.rotation.z -= dt * (critical ? 3.2 : 9.5);
      beaconBulb.rotation.y += dt * (underAttack || critical ? 6.5 : 2.2);
    }

    if (destroyed) {
      statusMat.color.setHex(0x221616);
      beaconMat.color.setHex(0x2a1c1c);
      genLight.intensity = 0;
      beaconLight.intensity = 0;
      genHousing.material.color.setHex(0x252826);
    } else if (critical) {
      const flash = Math.sin(t * 14) > 0 ? 1 : 0.2;
      statusMat.color.setRGB(0.95 * flash, 0.15, 0.12);
      beaconMat.color.setRGB(1.0 * flash, 0.22, 0.15);
      beaconLight.color.setHex(0xff3828);
      beaconLight.intensity = lights[1].base * (0.4 + 0.8 * flash);
      genLight.intensity = lights[0].base * (0.4 + 0.5 * Math.sin(t * 23));
    } else if (underAttack) {
      const flash = 0.55 + 0.45 * Math.sin(t * 10);
      statusMat.color.setRGB(0.95 * flash, 0.55 * flash, 0.12);
      beaconMat.color.setRGB(1.0 * flash, 0.65 * flash, 0.15);
      beaconLight.color.setHex(0xff9430);
      beaconLight.intensity = lights[1].base * (0.7 + 0.5 * flash);
      genLight.intensity = lights[0].base;
    } else {
      statusMat.color.setHex(0x45e89a);
      beaconMat.color.setHex(0x5ce8ff);
      beaconLight.color.setHex(0xffa642);
      beaconLight.intensity = lights[1].base * (0.85 + 0.15 * Math.sin(t * 2.5));
      genLight.intensity = lights[0].base;
    }

    if (lights[2].light.visible) {
      lights[2].light.intensity = lights[2].base * (0.9 + 0.1 * Math.sin(t * 9));
    }

    // Spawn periodic smoke/sparks when damaged
    smokeClock -= dt;
    if (smokeClock <= 0) {
      if (destroyed) {
        smokeClock = 0.14;
        spawnGenParticle(false);
      } else if (critical) {
        smokeClock = 0.18;
        spawnGenParticle(false);
        if (Math.random() < 0.55) spawnGenParticle(true);
      } else if (genHp < genMaxHp * 0.65) {
        smokeClock = 0.42;
        spawnGenParticle(false);
      } else {
        smokeClock = 0.5;
      }
    }

    for (const p of genParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.mesh.visible = false; continue; }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.isSpark) p.vy -= 7.5 * dt;
      const s = Math.max(0.1, p.life / p.maxLife);
      p.mesh.scale.setScalar(p.isSpark ? s : 1 + (1 - s) * 1.4);
    }
  }

  return {
    group,
    colliders,
    raycastMeshes,
    spawns: SPAWNS,
    lights,
    generatorPos: new THREE.Vector3(GENERATOR.x, 1.4, GENERATOR.z),
    syncGenerator,
    triggerGenHit,
    applyQuality,
    update,
  };
}
