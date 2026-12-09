import * as THREE from 'three';

// Training dummies. Phase 3 replaces these with server-controlled zombies.
const SPOTS = [[-5.5, -5.5], [0, -6.5], [5.5, -5.5], [-3.5, -1.5], [3.8, -1.5]];

export class Targets {
  constructor(scene) {
    this.list = [];
    const bodyGeo = new THREE.BoxGeometry(0.6, 0.85, 0.32);
    const legGeo = new THREE.BoxGeometry(0.5, 0.55, 0.28);
    const headGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const eyeGeo = new THREE.BoxGeometry(0.06, 0.04, 0.02);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x4b5646 });
    const legMat = new THREE.MeshLambertMaterial({ color: 0x3a3f36 });
    const headMat = new THREE.MeshLambertMaterial({ color: 0x66735f });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xb03030 });
    for (const [x, z] of SPOTS) {
      const group = new THREE.Group();
      const legs = new THREE.Mesh(legGeo, legMat); legs.position.y = 0.275;
      const body = new THREE.Mesh(bodyGeo, bodyMat); body.position.y = 0.975;
      const head = new THREE.Mesh(headGeo, headMat); head.position.y = 1.55;
      const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.07, 1.57, 0.151);
      const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.07, 1.57, 0.151);
      group.add(legs, body, head, eyeL, eyeR);
      group.position.set(x, 0, z);
      const t = { group, hp: 100, alive: true, deadFor: 0, meshes: [legs, body, head] };
      legs.userData = { target: t, part: 'body' };
      body.userData = { target: t, part: 'body' };
      head.userData = { target: t, part: 'head' };
      scene.add(group);
      this.list.push(t);
    }
  }
  liveMeshes() { return this.list.filter(t => t.alive).flatMap(t => t.meshes); }
  damage(t, amount) {
    t.hp -= amount;
    if (t.hp <= 0 && t.alive) { t.alive = false; t.deadFor = 0; return true; }
    return false;
  }
  update(dt) {
    for (const t of this.list) {
      if (t.alive) continue;
      t.deadFor += dt;
      t.group.rotation.x = -Math.min(1, t.deadFor / 0.35) * (Math.PI / 2);
      if (t.deadFor > 3) { t.alive = true; t.hp = 100; t.group.rotation.x = 0; }
    }
  }
}
