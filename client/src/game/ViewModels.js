import * as THREE from 'three';

const M = {
  metal: new THREE.MeshLambertMaterial({ color: 0x30343a }),
  dark: new THREE.MeshLambertMaterial({ color: 0x1d2024 }),
  wood: new THREE.MeshLambertMaterial({ color: 0x5a3d26 }),
  lens: new THREE.MeshBasicMaterial({ color: 0x5fa8ff }),
};
const part = (g, mat, w, h, d, x, y, z, rx = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m;
};

// Each model is built from a few boxes. hip/ads are camera-space offsets.
const BUILDERS = {
  pistol(g) {
    part(g, M.metal, 0.055, 0.06, 0.26, 0, 0, 0);
    part(g, M.metal, 0.05, 0.04, 0.2, 0, -0.05, 0.02);
    part(g, M.wood, 0.05, 0.13, 0.06, 0, -0.12, 0.09, 0.25);
    return { muzzle: -0.15, hip: [0.2, -0.18, -0.38], ads: [0, -0.115, -0.3] };
  },
  smg(g) {
    part(g, M.metal, 0.06, 0.08, 0.34, 0, 0, 0);
    part(g, M.dark, 0.025, 0.025, 0.16, 0, 0.005, -0.25);
    part(g, M.dark, 0.035, 0.18, 0.06, 0, -0.13, 0.03);
    part(g, M.wood, 0.045, 0.1, 0.05, 0, -0.1, 0.12, 0.25);
    part(g, M.dark, 0.03, 0.06, 0.2, 0, -0.01, 0.27);
    part(g, M.dark, 0.02, 0.03, 0.04, 0, 0.055, -0.05);
    return { muzzle: -0.34, hip: [0.2, -0.19, -0.45], ads: [0, -0.115, -0.34] };
  },
  ar(g) {
    part(g, M.metal, 0.06, 0.09, 0.5, 0, 0, 0);
    part(g, M.dark, 0.07, 0.07, 0.28, 0, -0.005, -0.3);
    part(g, M.dark, 0.028, 0.028, 0.3, 0, 0.005, -0.5);
    part(g, M.wood, 0.05, 0.1, 0.22, 0, -0.015, 0.36);
    part(g, M.dark, 0.04, 0.15, 0.07, 0, -0.12, 0.06, 0.15);
    part(g, M.wood, 0.045, 0.11, 0.05, 0, -0.1, 0.17, 0.25);
    part(g, M.dark, 0.02, 0.04, 0.05, 0, 0.065, -0.05);
    return { muzzle: -0.66, hip: [0.2, -0.2, -0.5], ads: [0, -0.125, -0.36] };
  },
  shotgun(g) {
    part(g, M.dark, 0.04, 0.04, 0.78, 0, 0.02, -0.3);
    part(g, M.dark, 0.035, 0.035, 0.56, 0, -0.03, -0.2);
    part(g, M.wood, 0.07, 0.06, 0.2, 0, -0.04, -0.26);
    part(g, M.metal, 0.06, 0.09, 0.26, 0, 0, 0.1);
    part(g, M.wood, 0.05, 0.1, 0.3, 0, -0.025, 0.38, 0.05);
    return { muzzle: -0.7, hip: [0.2, -0.2, -0.5], ads: [0, -0.13, -0.4] };
  },
  sniper(g) {
    part(g, M.dark, 0.03, 0.03, 0.95, 0, 0.01, -0.5);
    part(g, M.metal, 0.06, 0.09, 0.5, 0, 0, 0.05);
    part(g, M.dark, 0.05, 0.05, 0.3, 0, 0.09, -0.05);          // scope body
    part(g, M.lens, 0.035, 0.035, 0.01, 0, 0.09, -0.205);      // lens
    part(g, M.wood, 0.05, 0.11, 0.32, 0, -0.01, 0.42);
    part(g, M.dark, 0.035, 0.1, 0.06, 0, -0.09, 0.0);
    return { muzzle: -0.98, hip: [0.2, -0.2, -0.55], ads: [0, -0.1, -0.3] };
  },
};

export function buildViewModel(id) {
  const group = new THREE.Group();
  const meta = (BUILDERS[id] || BUILDERS.pistol)(group);
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.04), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  flash.position.set(0, 0.005, meta.muzzle - 0.02); flash.visible = false; group.add(flash);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.005, meta.muzzle); group.add(muzzle);
  group.visible = false;
  return { group, flash, muzzle, hip: new THREE.Vector3(...meta.hip), ads: new THREE.Vector3(...meta.ads) };
}
