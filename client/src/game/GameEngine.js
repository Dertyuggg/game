import * as THREE from 'three';
import { buildArena } from './Arena.js';
import { PlayerController } from './PlayerController.js';
import { WeaponController } from './WeaponController.js';
import { ZombieRenderer } from './ZombieRenderer.js';
import { RemotePlayer } from './RemotePlayer.js';
import { Effects } from './Effects.js';
import { AudioManager } from './AudioManager.js';
import { WEAPONS } from '../config/weapons.js';
import { PLATES, PLATE_RANGE } from '../config/map.js';
import { GameNet } from '../multiplayer/GameNet.js';

// Low is the default: tuned for older Macs with integrated graphics.
const QUALITY = {
  low:    { pixelRatio: () => 0.75, lights: 1, antialias: false },
  medium: { pixelRatio: () => Math.min(window.devicePixelRatio || 1, 1), lights: 2, antialias: false },
  high:   { pixelRatio: () => Math.min(window.devicePixelRatio || 1, 1.5), lights: 3, antialias: true },
};
const BG = 0x0a0d12;

export class GameEngine {
  constructor(container, settings, callbacks, ctx) {
    this.container = container; this.cb = callbacks; this.settings = settings; this.ctx = ctx;
    this.myId = ctx.myId; this.mateId = ctx.mateId; this.socket = ctx.socket; this.net = GameNet;
    this.input = { keys: new Set(), fire: false, firePressed: false, ads: false, reloadPressed: false, interactPressed: false, switchTo: null, switchToggle: false };
    this.locked = false; this.running = false; this.time = 0;
    this.frames = 0; this.fpsClock = 0; this.fps = 0; this.hudClock = 0; this.sendClock = 0; this.groanT = 3;
    this.snap = null; this.me = null; this.mate = null; this.prevPts = null; this.prompt = null; this.ended = false;

    const q = QUALITY[settings.graphics] || QUALITY.low;
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: q.antialias, powerPreference: 'high-performance' });
    } catch { throw new Error('WEBGL_UNAVAILABLE'); }
    this.renderer.setClearColor(BG);
    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText = 'width:100%;height:100%;display:block';
    container.appendChild(this.canvas);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(BG, 0.035);
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 80);
    this.scene.add(this.camera);

    this.arena = buildArena();
    this.scene.add(this.arena.group);
    this.audio = new AudioManager();
    this.effects = new Effects(this.scene);
    this.zombies = new ZombieRenderer(this.scene);
    this.remote = new RemotePlayer(this.scene, ctx.mateName);
    const spawn = this.arena.spawns[ctx.spawnIndex] || this.arena.spawns[0];
    this.player = new PlayerController(this.camera, this.arena.colliders, spawn);
    this.weapon = new WeaponController({
      camera: this.camera, player: this.player, arena: this.arena, zombies: this.zombies,
      effects: this.effects, audio: this.audio, net: this.net,
    });

    this.bind();
    this.applySettings(settings);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  applySettings(s) {
    this.settings = s;
    const q = QUALITY[s.graphics] || QUALITY.low;
    this.renderer.setPixelRatio(q.pixelRatio());
    this.arena.lights.forEach((l, i) => { l.light.visible = i < q.lights; });
    this.audio.setVolumes({ master: s.master, effects: s.effects });
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /* ---------- input + network wiring ---------- */
  bind() {
    this.onKeyDown = e => {
      if (!this.locked) return;
      if (['Space', 'ControlLeft', 'ControlRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.input.keys.add(e.code);
      if (e.code === 'KeyR') this.input.reloadPressed = true;
      if (e.code === 'KeyE') this.input.interactPressed = true;
      if (e.code === 'Digit1') this.input.switchTo = 0;
      if (e.code === 'Digit2') this.input.switchTo = 1;
      if (e.code === 'KeyQ') this.input.switchToggle = true;
    };
    this.onKeyUp = e => this.input.keys.delete(e.code);
    this.onMouseDown = e => {
      if (!this.locked) return;
      if (e.button === 0) { this.input.fire = true; this.input.firePressed = true; this.audio.ensure(); }
      if (e.button === 2) this.input.ads = true;
    };
    this.onMouseUp = e => { if (e.button === 0) this.input.fire = false; if (e.button === 2) this.input.ads = false; };
    this.onMouseMove = e => { if (this.locked) this.player.look(e.movementX, e.movementY, this.settings.sensitivity); };
    this.onWheel = e => { if (this.locked && Math.abs(e.deltaY) > 0) this.input.switchToggle = true; };
    this.onContextMenu = e => e.preventDefault();
    this.onBlur = () => this.clearInput();
    this.onLockChange = () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) this.clearInput();
      this.cb.onLockChange?.(this.locked);
    };
    this.onLockError = () => this.cb.onLockError?.();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('pointerlockerror', this.onLockError);

    this.handlers = {
      'match:snapshot': s => this.onSnapshot(s),
      'fx:hit': d => this.onFxHit(d),
      'fx:shot': d => this.onFxShot(d),
      'player:damage': d => this.onDamage(d),
      'player:down': d => { if (d.id !== this.myId) this.cb.onNotice?.(`${d.name} is down!`); else this.cb.onNotice?.("You're down. Hold on until the next round."); },
      'player:respawn': d => this.onRespawn(d),
      'round:start': d => { this.audio.round(); this.cb.onAnnounce?.(d); },
      'round:complete': d => this.cb.onNotice?.(`Another round survived. Still on the same team. +${d.bonus}`),
      'match:end': d => { this.ended = true; if (document.pointerLockElement === this.canvas) document.exitPointerLock(); this.cb.onMatchEnd?.(d); },
    };
    for (const [ev, fn] of Object.entries(this.handlers)) this.socket.on(ev, fn);
  }

  onSnapshot(s) {
    this.snap = s;
    const me = s.p.find(p => p.id === this.myId), mate = s.p.find(p => p.id === this.mateId);
    this.me = me; this.mate = mate;
    this.zombies.sync(s.z);
    if (mate && mate.c) this.remote.setState(mate); else this.remote.root.visible = false;
    if (me) {
      this.weapon.applyServer(me, this.weapon.time);
      this.player.down = me.st === 'down';
      if (this.prevPts !== null && me.pts > this.prevPts) this.cb.onPoints?.(me.pts - this.prevPts);
      this.prevPts = me.pts;
    }
  }

  onFxHit(d) {
    if (d.by === this.myId) {
      this.cb.onHit?.({ head: d.h, killed: d.k });
      this.audio.hit(d.h); if (d.k) this.audio.kill();
    } else {
      this.effects.spark(new THREE.Vector3(d.p[0], d.p[1], d.p[2]), 'blood');
      if (d.k) this.audio.kill();
    }
  }

  onFxShot(d) {
    if (d.by === this.myId) return;
    const from = new THREE.Vector3(d.o[0], d.o[1] - 0.25, d.o[2]), to = new THREE.Vector3(d.e[0], d.e[1], d.e[2]);
    this.effects.tracer(from, to);
    const dist = from.distanceTo(this.camera.position);
    this.audio.shot(WEAPONS[d.w]?.sound, Math.max(0.15, 0.6 - dist / 30));
  }

  onDamage(d) {
    if (d.id !== this.myId) return;
    this.player.addShake(0.6); this.audio.hurt(); this.cb.onDamage?.(d.amt);
  }

  onRespawn(d) {
    if (d.id !== this.myId) return;
    this.player.teleport(d.x, d.y, d.z, d.yaw);
    if (!d.silent) this.cb.onNotice?.("You're back in the fight.");
  }

  clearInput() {
    const i = this.input;
    i.keys.clear(); i.fire = false; i.firePressed = false; i.ads = false; i.reloadPressed = false;
    i.interactPressed = false; i.switchTo = null; i.switchToggle = false;
  }

  lock() {
    try { this.canvas.requestPointerLock(); this.audio.ensure(); } catch { this.cb.onLockError?.(); }
  }

  start() {
    this.running = true; this.last = performance.now();
    const loop = now => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /* ---------- per frame ---------- */
  findPrompt() {
    const cam = this.camera.position, pts = this.me?.pts ?? 0;
    const fx = -Math.sin(this.player.yaw), fz = -Math.cos(this.player.yaw);
    let best = null, bd = PLATE_RANGE;
    for (const pl of PLATES) {
      const dx = pl.x - cam.x, dz = pl.z - cam.z, d = Math.hypot(dx, dz);
      if (d > bd || (dx * fx + dz * fz) / (d || 1) < 0.3) continue;
      bd = d; best = pl;
    }
    if (!best) return null;
    const def = WEAPONS[best.weapon];
    const own = this.weapon.slots.find(s => s && s.id === def.id);
    if (own) {
      const full = own.reserve >= def.reserveMax && own.mag >= def.magSize;
      return { plate: best, text: full ? `${def.name}: ammo full` : `Press E: ${def.name} ammo (${def.ammoPrice})`, affordable: !full && pts >= def.ammoPrice };
    }
    return { plate: best, text: `Press E: buy ${def.name} (${def.price})`, affordable: pts >= def.price };
  }

  async tryBuy(plateId) {
    const res = await this.net.buy(plateId);
    if (res.ok) { this.audio.buy(); this.cb.onNotice?.(res.kind === 'ammo' ? 'Ammo refilled.' : `${WEAPONS[res.weapon].name} purchased.`); }
    else { this.audio.denied(); this.cb.onNotice?.(res.error || 'Cannot buy that.'); }
  }

  update(dt) {
    this.time += dt;
    const down = this.me?.st === 'down';
    const active = this.locked && !down && !this.ended;
    const ads = this.weapon.adsT > 0.5;
    this.player.update(dt, this.input, active, ads);
    this.weapon.update(dt, this.input, active);
    this.zombies.update(dt);
    this.remote.update(dt);
    this.effects.update(dt);
    this.arena.update(this.time);

    this.prompt = active ? this.findPrompt() : null;
    if (this.input.interactPressed) {
      if (active && this.prompt) this.tryBuy(this.prompt.plate.id);
      this.input.interactPressed = false;
    }

    // Tell the server where we are (20 times a second)
    this.sendClock += dt;
    if (this.sendClock >= 0.05 && this.snap && this.me?.st === 'alive' && !this.ended) {
      this.sendClock = 0;
      this.net.sendInput({ x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z, yaw: this.player.yaw, pitch: this.player.pitch });
    }

    this.groanT -= dt;
    if (this.groanT <= 0) {
      this.groanT = 1.2 + Math.random() * 1.8;
      const d = this.zombies.nearest(this.camera.position.x, this.camera.position.z, 14);
      if (d !== null) this.audio.groan(d);
    }

    const base = 75 + (this.player.sprinting ? 6 : 0);
    const targetFov = base + (this.weapon.def.adsFov - base) * this.weapon.adsT;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
      this.camera.updateProjectionMatrix();
    }

    this.frames++; this.fpsClock += dt; this.hudClock += dt;
    if (this.fpsClock >= 0.5) { this.fps = Math.round(this.frames / this.fpsClock); this.frames = 0; this.fpsClock = 0; }
    if (this.hudClock >= 0.1) { this.hudClock = 0; this.cb.onHud?.(this.buildHud(ads)); }
  }

  buildHud(ads) {
    const s = this.snap, me = this.me, mate = this.mate, w = this.weapon, def = w.def;
    return {
      fps: this.fps, ads, scoped: w.scoped, connected: !!s,
      hp: me?.hp ?? 100, maxHp: me?.mhp ?? 100, pts: me?.pts ?? 500, down: me?.st === 'down',
      round: s?.r ?? 0, remaining: s?.rem ?? 0, phase: s?.ph ?? 'countdown', phaseT: s?.pt ?? 0,
      weapon: { id: def.id, name: def.name, mag: w.mag(), reserve: w.slot?.reserve ?? -1, reloading: w.reloading },
      slots: w.slots.map(x => (x ? WEAPONS[x.id].name : null)), cur: w.cur,
      mate: mate ? { name: this.ctx.mateName, hp: mate.hp, maxHp: mate.mhp, st: mate.st, c: mate.c } : null,
      prompt: this.prompt ? { text: this.prompt.text, affordable: this.prompt.affordable } : null,
    };
  }

  dispose() {
    this.running = false; cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('pointerlockerror', this.onLockError);
    for (const [ev, fn] of Object.entries(this.handlers)) this.socket.off(ev, fn);
    this.resizeObserver.disconnect();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.scene.traverse(o => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach(m => { m.map?.dispose(); m.dispose(); });
    });
    this.renderer.dispose();
    this.canvas.remove();
    this.audio.close();
  }
}
