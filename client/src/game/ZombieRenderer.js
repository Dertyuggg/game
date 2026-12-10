import * as THREE from 'three';
import { terrainHeight } from '../config/map.js';

const TYPES = [
  { body: 0x4b5646, legs: 0x3a3f36, head: 0x66735f, eyes: 0xb03030, scale: 1.0 },   // walker
  { body: 0x5c4a3e, legs: 0x3d332c, head: 0x7b8a68, eyes: 0xff4040, scale: 0.95 },  // runner
  { body: 0x35353c, legs: 0x26262b, head: 0x555a50, eyes: 0xff7a2a, scale: 1.3 },   // brute
];
const POOL = 30;

export class ZombieRenderer {
  constructor(scene) {
    this.scene = scene;
    this.live = new Map();
    this.free = [];
    this.events = [];
    const g = {
      leg: new THREE.BoxGeometry(0.2, 0.55, 0.22),
      body: new THREE.BoxGeometry(0.6, 0.8, 0.3),
      arm: new THREE.BoxGeometry(0.16, 0.6, 0.16),
      head: new THREE.BoxGeometry(0.3, 0.3, 0.3),
      eye: new THREE.BoxGeometry(0.06, 0.04, 0.02),
    };
    this.mats = TYPES.map(t => ({
      body: new THREE.MeshLambertMaterial({ color: t.body }),
      legs: new THREE.MeshLambertMaterial({ color: t.legs }),
      head: new THREE.MeshLambertMaterial({ color: t.head }),
      eyes: new THREE.MeshBasicMaterial({ color: t.eyes }),
    }));
    for (let i = 0; i < POOL; i++) {
      const root = new THREE.Group();
      root.visible = false;
      const mk = (geo, y) => {
        const m = new THREE.Mesh(geo, this.mats[0].body);
        m.position.y = y;
        m.userData.zombie = true;
        return m;
      };
      const legL = new THREE.Group(), legR = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
      legL.position.set(-0.13, 0.55, 0);
      legR.position.set(0.13, 0.55, 0);
      armL.position.set(-0.4, 1.3, 0);
      armR.position.set(0.4, 1.3, 0);
      const parts = {
        legL: mk(g.leg, -0.275), legR: mk(g.leg, -0.275), body: mk(g.body, 0.95),
        armL: mk(g.arm, -0.26), armR: mk(g.arm, -0.26), head: mk(g.head, 1.55),
      };
      legL.add(parts.legL); legR.add(parts.legR); armL.add(parts.armL); armR.add(parts.armR);
      const eyeL = new THREE.Mesh(g.eye, this.mats[0].eyes);
      const eyeR = new THREE.Mesh(g.eye, this.mats[0].eyes);
      eyeL.position.set(-0.07, 1.57, 0.151);
      eyeR.position.set(0.07, 1.57, 0.151);
      root.add(legL, legR, armL, armR, parts.body, parts.head, eyeL, eyeR);
      scene.add(root);
      this.free.push({ root, legL, legR, armL, armR, parts, eyeL, eyeR });
    }
  }

  setType(item, t) {
    const m = this.mats[t], s = TYPES[t].scale;
    item.parts.legL.material = item.parts.legR.material = m.legs;
    item.parts.body.material = item.parts.armL.material = item.parts.armR.material = m.body;
    item.parts.head.material = m.head;
    item.eyeL.material = item.eyeR.material = m.eyes;
    item.root.scale.setScalar(s);
  }

  // data: snapshot array of [id, type, x, z, yaw, state, hp%]
  sync(data) {
    const seen = new Set();
    for (const [id, type, x, z, yaw, state, hp] of data) {
      seen.add(id);
      let e = this.live.get(id);
      if (!e) {
        const item = this.free.pop();
        if (!item) continue;
        this.setType(item, type);
        const y = terrainHeight(x, z);
        item.root.position.set(x, y, z);
        item.root.rotation.set(0, yaw, 0);
        item.root.visible = true;
        e = { item, type, x, z, yaw, phase: Math.random() * 6, dead: false, deadT: 0, attackT: -1, id };
        this.live.set(id, e);
        if (state !== 2) this.events.push({ kind: 'spawn', x, z });
      }
      e.tx = x; e.tz = z; e.tyaw = yaw; e.hp = hp; e.type = type;
      const isAttacking = state === 1 || state === 4;
      const wasAttacking = e.state === 1 || e.state === 4;
      if (isAttacking && !wasAttacking) {
        e.attackT = 0;
        this.events.push({ kind: 'attack', x, z });
      }
      if (state === 2 && !e.dead) { e.dead = true; e.deadT = 0; }
      e.state = state;
    }
    for (const [id, e] of this.live) {
      if (!seen.has(id)) {
        e.item.root.visible = false;
        e.item.root.rotation.x = 0;
        this.free.push(e.item);
        this.live.delete(id);
      }
    }
  }

  update(dt) {
    const k = 1 - Math.exp(-dt * 14);
    for (const e of this.live.values()) {
      const r = e.item.root;
      if (e.tx === undefined) continue;
      const ox = e.x, oz = e.z;
      e.x += (e.tx - e.x) * k;
      e.z += (e.tz - e.z) * k;
      let dy = e.tyaw - e.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      e.yaw += dy * Math.min(1, dt * 10);
      const baseY = terrainHeight(e.x, e.z);
      r.position.set(e.x, baseY, e.z);
      r.rotation.y = e.yaw;

      if (e.dead) {
        e.deadT += dt;
        r.rotation.x = -Math.min(1, e.deadT / 0.4) * (Math.PI / 2);
        r.position.y = baseY + Math.max(-0.5, -(e.deadT - 0.9) * 0.6 * (e.deadT > 0.9 ? 1 : 0));
        continue;
      }

      const speed = Math.hypot(e.x - ox, e.z - oz) / Math.max(dt, 1e-4);
      e.phase += Math.hypot(e.x - ox, e.z - oz) * 3.2;
      const swing = Math.sin(e.phase) * Math.min(0.7, speed * 0.35);
      const it = e.item;
      it.legL.rotation.x = swing;
      it.legR.rotation.x = -swing;

      let armPose = -1.35;
      if (e.attackT >= 0) {
        e.attackT += dt;
        const a = Math.sin(Math.min(1, e.attackT / 0.8) * Math.PI);
        armPose = -1.35 - a * 0.9;
        r.position.x += Math.sin(e.yaw) * a * 0.12;
        r.position.z += Math.cos(e.yaw) * a * 0.12;
        if (e.attackT > 0.8) e.attackT = -1;
      }
      it.armL.rotation.x = armPose + swing * 0.2;
      it.armR.rotation.x = armPose - swing * 0.2;
      r.position.y = baseY + Math.abs(Math.sin(e.phase)) * 0.03;
    }
  }

  meshes() {
    const out = [];
    for (const e of this.live.values()) {
      if (!e.dead) {
        const p = e.item.parts;
        out.push(p.body, p.head, p.legL, p.legR);
      }
    }
    return out;
  }

  position(id) { const e = this.live.get(id); return e ? { x: e.x, z: e.z } : null; }

  nearest(x, z, maxD) {
    let best = null, bd = maxD * maxD;
    for (const e of this.live.values()) {
      if (e.dead) continue;
      const d = (e.x - x) ** 2 + (e.z - z) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best ? Math.sqrt(bd) : null;
  }

  nearestInfo(x, z, maxD) {
    let best = null, bd = maxD * maxD;
    for (const e of this.live.values()) {
      if (e.dead) continue;
      const d = (e.x - x) ** 2 + (e.z - z) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best ? { dist: Math.sqrt(bd), type: best.type ?? 0, moving: best.state === 0 || best.state === 3 } : null;
  }

  consumeEvents() {
    if (!this.events.length) return [];
    const out = this.events;
    this.events = [];
    return out;
  }
}
