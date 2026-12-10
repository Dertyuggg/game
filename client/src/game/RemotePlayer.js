import * as THREE from 'three';

// Teammate model: simple low-poly soldier with a name tag.
export class RemotePlayer {
  constructor(scene, name) {
    this.root = new THREE.Group(); this.root.visible = false; this.root.rotation.order = 'YXZ';
    const suit = new THREE.MeshLambertMaterial({ color: 0x35506e }), dark = new THREE.MeshLambertMaterial({ color: 0x23303f });
    const skin = new THREE.MeshLambertMaterial({ color: 0xb58d6a }), gunMat = new THREE.MeshLambertMaterial({ color: 0x25282c });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); this.root.add(m); return m; };
    add(new THREE.BoxGeometry(0.22, 0.8, 0.26), dark, -0.13, 0.4, 0);
    add(new THREE.BoxGeometry(0.22, 0.8, 0.26), dark, 0.13, 0.4, 0);
    this.torso = add(new THREE.BoxGeometry(0.62, 0.7, 0.32), suit, 0, 1.15, 0);
    add(new THREE.BoxGeometry(0.28, 0.28, 0.28), skin, 0, 1.68, 0);
    add(new THREE.BoxGeometry(0.3, 0.12, 0.3), dark, 0, 1.82, 0);  // cap
    add(new THREE.BoxGeometry(0.14, 0.6, 0.14), suit, -0.4, 1.2, 0.08);
    add(new THREE.BoxGeometry(0.14, 0.6, 0.14), suit, 0.4, 1.2, 0.08);
    add(new THREE.BoxGeometry(0.06, 0.1, 0.5), gunMat, 0.3, 1.1, 0.4);
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d'); g.font = 'bold 34px sans-serif'; g.textAlign = 'center';
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 8, 256, 48); g.fillStyle = '#e8e6e1'; g.fillText((name || 'Teammate').slice(0, 14), 128, 46);
    this.tagTex = new THREE.CanvasTexture(c);
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tagTex, depthTest: false, transparent: true }));
    this.tag.scale.set(1.1, 0.28, 1); this.tag.position.y = 2.25; this.tag.renderOrder = 5; this.root.add(this.tag);
    scene.add(this.root);
    this.x = 0; this.z = 0; this.yaw = 0; this.init = false;
  }
  setState(p) {
    this.tx = p.x; this.ty = p.y; this.tz = p.z; this.tyaw = p.yaw; this.down = p.st === 'down';
    if (!this.init) { this.x = p.x; this.z = p.z; this.y = p.y; this.yaw = p.yaw; this.init = true; }
    this.root.visible = true;
  }
  update(dt) {
    if (!this.init) return;
    const k = 1 - Math.exp(-dt * 14);
    this.x += (this.tx - this.x) * k; this.z += (this.tz - this.z) * k; this.y += (this.ty - this.y) * k;
    let dy = this.tyaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * k;
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.yaw + Math.PI; // model faces +z, camera yaw 0 faces -z
    this.root.rotation.x = this.down ? -Math.PI / 2 : 0;
    this.tag.visible = !this.down;
  }
}
