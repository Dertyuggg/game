import * as THREE from 'three';
import { ObjectPool } from './ObjectPool.js';

// Pooled impact sparks (16 meshes total, reused)
export class Effects {
  constructor(scene) {
    this.geo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffc27a });
    this.pool = new ObjectPool(() => {
      const m = new THREE.Mesh(this.geo, this.mat);
      m.visible = false; scene.add(m); return m;
    }, 16);
    this.active = [];
  }
  spark(position) {
    let mesh = this.pool.acquire();
    if (!mesh) mesh = this.active.shift().mesh; // recycle the oldest
    mesh.position.copy(position);
    mesh.scale.setScalar(1); mesh.visible = true;
    this.active.push({ mesh, t: 0.18 });
  }
  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i];
      a.t -= dt;
      a.mesh.scale.setScalar(Math.max(0.01, a.t / 0.18));
      if (a.t <= 0) { a.mesh.visible = false; this.pool.release(a.mesh); this.active.splice(i, 1); }
    }
  }
}
