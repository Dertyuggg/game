import * as THREE from 'three';
import { ObjectPool } from './ObjectPool.js';

// Everything here is pooled: sparks, blood and tracers are reused, never re-created.
export class Effects {
  constructor(scene) {
    this.scene = scene;
    const sparkGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
    this.sparkMats = { wall: new THREE.MeshBasicMaterial({ color: 0xffc27a }), blood: new THREE.MeshBasicMaterial({ color: 0xa81f1f }) };
    this.pools = {};
    for (const kind of ['wall', 'blood']) {
      this.pools[kind] = new ObjectPool(() => {
        const m = new THREE.Mesh(sparkGeo, this.sparkMats[kind]); m.visible = false; scene.add(m); return m;
      }, 14);
    }
    const tracerGeo = new THREE.BoxGeometry(0.014, 0.014, 1);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.85 });
    this.tracerPool = new ObjectPool(() => { const m = new THREE.Mesh(tracerGeo, this.tracerMat); m.visible = false; scene.add(m); return m; }, 10);
    this.active = [];
  }

  spark(position, kind = 'wall') {
    const pool = this.pools[kind];
    let mesh = pool.acquire();
    if (!mesh) { const i = this.active.findIndex(a => a.pool === pool); if (i < 0) return; mesh = this.active.splice(i, 1)[0].mesh; }
    mesh.position.copy(position); mesh.scale.setScalar(kind === 'blood' ? 1.4 : 1); mesh.rotation.set(0, 0, 0); mesh.visible = true;
    this.active.push({ mesh, pool, t: 0.2, life: 0.2 });
  }

  tracer(from, to) {
    let mesh = this.tracerPool.acquire();
    if (!mesh) { const i = this.active.findIndex(a => a.pool === this.tracerPool); if (i < 0) return; mesh = this.active.splice(i, 1)[0].mesh; }
    const len = from.distanceTo(to);
    if (len < 0.2) { this.tracerPool.release(mesh); return; }
    mesh.position.copy(from).lerp(to, 0.5); mesh.lookAt(to); mesh.scale.set(1, 1, len); mesh.visible = true;
    this.active.push({ mesh, pool: this.tracerPool, t: 0.07, life: 0.07, tracer: true });
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i]; a.t -= dt;
      if (!a.tracer) a.mesh.scale.setScalar(Math.max(0.01, a.t / a.life));
      if (a.t <= 0) { a.mesh.visible = false; a.pool.release(a.mesh); this.active.splice(i, 1); }
    }
  }
}
