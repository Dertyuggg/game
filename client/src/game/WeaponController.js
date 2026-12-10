import * as THREE from 'three';
import { WEAPONS } from '../config/weapons.js';
import { buildViewModel } from './ViewModels.js';

// Client side: feel, visuals and prediction. The server decides damage, ammo and hits.
export class WeaponController {
  constructor({ camera, player, arena, zombies, effects, audio, net }) {
    Object.assign(this, { camera, player, arena, zombies, effects, audio, net });
    this.slots = [{ id: 'pistol', mag: 8, reserve: -1, reloading: false }, null];
    this.cur = 0; this.shownId = null; this.models = {};
    this.cooldown = 0; this.kick = 0; this.adsT = 0; this.time = 0; this.flashT = 0; this.switchT = 0;
    this.seq = 0; this.unacked = []; this.reloading = false; this.reloadPressAt = -9; this.reloadT = 0; this.localSwitchAt = -9;
    this.raycaster = new THREE.Raycaster();
    this._o = new THREE.Vector3(); this._d = new THREE.Vector3(); this._r = new THREE.Vector3(); this._u = new THREE.Vector3(); this._m = new THREE.Vector3();
    this.show('pistol');
  }

  get slot() { return this.slots[this.cur]; }
  get def() { return this.slot ? WEAPONS[this.slot.id] : WEAPONS.pistol; }
  get scoped() { return !!this.def.scope && this.adsT > 0.85; }
  mag() { return this.slot ? Math.max(0, this.slot.mag - this.unacked.length) : 0; }

  show(id) {
    if (this.shownId === id) return;
    if (this.shownId) this.models[this.shownId].group.visible = false;
    if (!this.models[id]) { this.models[id] = buildViewModel(id); this.camera.add(this.models[id].group); }
    this.models[id].group.visible = true; this.shownId = id; this.switchT = 0.25;
  }

  // Called with the authoritative player entry from each snapshot
  applyServer(me, now) {
    this.slots = me.w.map(w => (w ? { id: w[0], mag: w[1], reserve: w[2], reloading: !!w[3] } : null));
    if (now - this.localSwitchAt > 0.45) this.cur = me.cur;
    this.unacked = this.unacked.filter(t => now - t < 0.4);
    if (this.slot?.reloading) { if (!this.reloading) this.reloadT = 0; this.reloading = true; }
    else if (now - this.reloadPressAt > 0.3) this.reloading = false;
    if (this.slot) this.show(this.slot.id);
  }

  switchTo(i) {
    if (i === this.cur || !this.slots[i] || this.reloading) return;
    this.cur = i; this.localSwitchAt = this.time; this.net.switchWeapon(i); this.show(this.slots[i].id);
  }

  startReload() {
    const d = this.def, s = this.slot;
    if (!s || this.reloading || s.mag >= d.magSize || s.reserve === 0) return;
    this.reloading = true; this.reloadPressAt = this.time; this.reloadT = 0; this.net.reload(); this.audio.reload();
  }

  fire(ads) {
    const d = this.def;
    this.cooldown = 1 / d.fireRate; this.kick = 1; this.unacked.push(this.time);
    const m = this.models[this.shownId]; m.flash.visible = true; this.flashT = 0.045;
    this.audio.shot(d.sound);
    this.player.addRecoil(d.recoil * (ads ? 0.6 : 1));
    this.player.addShake(d.id === 'shotgun' ? 0.25 : d.id === 'sniper' ? 0.3 : 0.05);

    this.camera.updateMatrixWorld();
    this.camera.getWorldPosition(this._o); this.camera.getWorldDirection(this._d);
    this.net.shoot({ seq: ++this.seq, o: [this._o.x, this._o.y, this._o.z], d: [this._d.x, this._d.y, this._d.z], ads });

    // Visual-only ray so impacts and tracers appear instantly
    const pellets = d.id === 'shotgun' ? 4 : 1;
    m.muzzle.getWorldPosition(this._m);
    this._r.setFromMatrixColumn(this.camera.matrixWorld, 0); this._u.setFromMatrixColumn(this.camera.matrixWorld, 1);
    for (let i = 0; i < pellets; i++) {
      const dir = this._d.clone();
      const spread = d.spread * (ads ? 0.5 : 1) * (pellets > 1 ? 1 : 0.4);
      const a = Math.random() * Math.PI * 2, k = spread * Math.sqrt(Math.random());
      dir.addScaledVector(this._r, Math.cos(a) * k).addScaledVector(this._u, Math.sin(a) * k).normalize();
      this.raycaster.set(this._o, dir); this.raycaster.far = 200;
      const hits = this.raycaster.intersectObjects([...this.arena.raycastMeshes, ...this.zombies.meshes()], false);
      const end = hits.length ? hits[0].point : this._o.clone().addScaledVector(dir, 140);
      this.effects.tracer(this._m, end);
      if (hits.length) this.effects.spark(hits[0].point, hits[0].object.userData.zombie ? 'blood' : 'wall');
    }
  }

  update(dt, input, active) {
    this.time += dt;
    const d = this.def, m = this.models[this.shownId];
    const wantAds = active && input.ads && !this.reloading && !this.player.sprinting && this.switchT <= 0;
    this.adsT += ((wantAds ? 1 : 0) - this.adsT) * Math.min(1, dt * (d.scope ? 9 : 14));
    this.cooldown = Math.max(0, this.cooldown - dt); this.switchT = Math.max(0, this.switchT - dt);

    if (active && input.reloadPressed) this.startReload();
    input.reloadPressed = false;
    if (active && input.switchTo !== null) { this.switchTo(input.switchTo); }
    input.switchTo = null;
    if (active && input.switchToggle) { this.switchTo(this.cur === 0 ? 1 : 0); }
    input.switchToggle = false;

    const wantFire = active && (d.auto ? input.fire : input.firePressed);
    input.firePressed = false;
    if (wantFire && !this.reloading && this.cooldown <= 0 && this.switchT <= 0 && this.slot) {
      if (this.mag() > 0) this.fire(wantAds);
      else { this.audio.empty(); this.cooldown = 0.3; this.startReload(); }
    }
    if (this.reloading) this.reloadT += dt;

    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) m.flash.visible = false; }
    this.kick = Math.max(0, this.kick - dt * (d.id === 'sniper' ? 4 : 9));

    // Pose: hip/ADS blend, walk bob, recoil kick, reload dip, switch raise
    m.group.position.lerpVectors(m.hip, m.ads, this.adsT);
    const move = Math.min(1, this.player.speedXZ / 4.5) * (this.player.onGround ? 1 : 0) * (1 - this.adsT);
    m.group.position.x += Math.sin(this.time * 6) * 0.008 * move;
    m.group.position.y += Math.abs(Math.sin(this.time * 6)) * 0.01 * move - (this.switchT / 0.25) * 0.25;
    m.group.position.z += this.kick * (d.id === 'shotgun' || d.id === 'sniper' ? 0.1 : 0.05);
    m.group.rotation.x = this.kick * (d.id === 'sniper' ? 0.3 : 0.18);
    m.group.rotation.z = 0;
    if (this.reloading) {
      const p = Math.min(1, this.reloadT / d.reloadTime), dip = Math.sin(p * Math.PI);
      m.group.position.y -= dip * 0.12; m.group.rotation.x += dip * 0.7; m.group.rotation.z = dip * 0.25;
    }
    m.group.visible = !this.scoped;
  }
}
