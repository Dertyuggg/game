import * as THREE from 'three';
import { WEAPONS } from '../config/weapons.js';

const HIP = new THREE.Vector3(0.2, -0.18, -0.38);
const ADS = new THREE.Vector3(0, -0.115, -0.3);

export class WeaponController {
  constructor({ camera, player, arena, targets, effects, audio, onHit }) {
    Object.assign(this, { camera, player, arena, targets, effects, audio, onHit });
    this.def = WEAPONS.pistol;
    this.mag = this.def.magSize; this.reserve = this.def.reserve;
    this.reloading = false; this.reloadT = 0; this.cooldown = 0;
    this.kick = 0; this.adsT = 0; this.time = 0; this.flashT = 0;
    this.raycaster = new THREE.Raycaster();
    this._dir = new THREE.Vector3(); this._right = new THREE.Vector3(); this._up = new THREE.Vector3();
    this.buildViewmodel();
  }

  buildViewmodel() {
    const metal = new THREE.MeshLambertMaterial({ color: 0x30343a });
    const grip = new THREE.MeshLambertMaterial({ color: 0x4a3626 });
    this.model = new THREE.Group();
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.26), metal); slide.position.set(0, 0, 0);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.2), metal); frame.position.set(0, -0.05, 0.02);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.06), grip);
    handle.position.set(0, -0.12, 0.09); handle.rotation.x = 0.25;
    this.flash = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.03), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    this.flash.position.set(0, 0.005, -0.15); this.flash.visible = false;
    this.model.add(slide, frame, handle, this.flash);
    this.model.position.copy(HIP);
    this.camera.add(this.model);
  }

  startReload() {
    if (this.reloading || this.mag >= this.def.magSize || this.reserve <= 0) return;
    this.reloading = true; this.reloadT = 0; this.audio.reload();
  }

  fire(ads) {
    const d = this.def;
    this.mag -= 1; this.cooldown = 1 / d.fireRate;
    this.kick = 1; this.flash.visible = true; this.flashT = 0.045;
    this.audio.shot();
    this.player.addRecoil(d.recoil * (ads ? 0.6 : 1));

    // Cone spread: tighter when aiming, looser when moving
    const spread = d.spread * (ads ? d.adsSpreadMultiplier : 1) * (this.player.speedXZ > 1 ? 1.6 : 1);
    this.camera.updateMatrixWorld();
    this.camera.getWorldDirection(this._dir);
    this._right.setFromMatrixColumn(this.camera.matrixWorld, 0);
    this._up.setFromMatrixColumn(this.camera.matrixWorld, 1);
    const a = Math.random() * Math.PI * 2, r = spread * Math.sqrt(Math.random());
    this._dir.addScaledVector(this._right, Math.cos(a) * r).addScaledVector(this._up, Math.sin(a) * r).normalize();

    this.raycaster.set(this.camera.getWorldPosition(new THREE.Vector3()), this._dir);
    this.raycaster.far = d.range;
    const hits = this.raycaster.intersectObjects([...this.arena.raycastMeshes, ...this.targets.liveMeshes()], false);
    if (!hits.length) return;
    const h = hits[0];
    this.effects.spark(h.point);
    const t = h.object.userData.target;
    if (t) {
      const head = h.object.userData.part === 'head';
      const killed = this.targets.damage(t, d.damage * (head ? d.headshotMultiplier : 1));
      this.audio.hit(head);
      this.onHit({ head, killed });
    }
  }

  update(dt, input, active) {
    this.time += dt;
    const d = this.def;
    const wantAds = active && input.ads && !this.reloading && !this.player.sprinting;
    this.adsT += ((wantAds ? 1 : 0) - this.adsT) * Math.min(1, dt * 14);
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (active && input.reloadPressed) this.startReload();
    input.reloadPressed = false;

    if (this.reloading) {
      this.reloadT += dt;
      if (this.reloadT >= d.reloadTime) { this.mag = d.magSize; this.reloading = false; }
    }

    const wantFire = active && (d.auto ? input.fire : input.firePressed);
    input.firePressed = false;
    if (wantFire && !this.reloading && this.cooldown <= 0) {
      if (this.mag > 0) this.fire(wantAds);
      else { this.audio.empty(); this.cooldown = 0.25; this.startReload(); }
    }

    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = false; }
    this.kick = Math.max(0, this.kick - dt * 9);

    // Viewmodel pose: hip/ADS blend + bob + kick + reload dip
    this.model.position.lerpVectors(HIP, ADS, this.adsT);
    const move = Math.min(1, this.player.speedXZ / 4.5) * (this.player.onGround ? 1 : 0) * (1 - this.adsT);
    this.model.position.x += Math.sin(this.time * 6) * 0.008 * move;
    this.model.position.y += Math.abs(Math.sin(this.time * 6)) * 0.01 * move;
    this.model.position.z += this.kick * 0.05;
    this.model.rotation.x = this.kick * 0.18;
    this.model.rotation.z = 0;
    if (this.reloading) {
      const p = Math.min(1, this.reloadT / d.reloadTime), dip = Math.sin(p * Math.PI);
      this.model.position.y -= dip * 0.12;
      this.model.rotation.x += dip * 0.7;
      this.model.rotation.z = dip * 0.25;
    }
  }
}
