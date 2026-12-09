import * as THREE from 'three';
import { buildArena } from './Arena.js';
import { PlayerController } from './PlayerController.js';
import { WeaponController } from './WeaponController.js';
import { Targets } from './Targets.js';
import { Effects } from './Effects.js';
import { AudioManager } from './AudioManager.js';

// Low is the default: tuned for older Macs with integrated graphics.
const QUALITY = {
  low:    { pixelRatio: () => 0.75, lights: 1, antialias: false },
  medium: { pixelRatio: () => Math.min(window.devicePixelRatio || 1, 1), lights: 2, antialias: false },
  high:   { pixelRatio: () => Math.min(window.devicePixelRatio || 1, 1.5), lights: 3, antialias: true },
};
const BG = 0x0a0d12;

export class GameEngine {
  constructor(container, settings, callbacks, spawnIndex = 0) {
    this.container = container; this.cb = callbacks; this.settings = settings;
    this.input = { keys: new Set(), fire: false, firePressed: false, ads: false, reloadPressed: false };
    this.locked = false; this.running = false; this.time = 0;
    this.frames = 0; this.fpsClock = 0; this.fps = 0; this.hudClock = 0;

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
    this.targets = new Targets(this.scene);
    const spawn = this.arena.spawns[spawnIndex] || this.arena.spawns[0];
    this.player = new PlayerController(this.camera, this.arena.colliders, spawn);
    this.weapon = new WeaponController({
      camera: this.camera, player: this.player, arena: this.arena, targets: this.targets,
      effects: this.effects, audio: this.audio, onHit: info => this.cb.onHit?.(info),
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

  bind() {
    this.onKeyDown = e => {
      if (!this.locked) return;
      if (['Space', 'ControlLeft', 'ControlRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.input.keys.add(e.code);
      if (e.code === 'KeyR') this.input.reloadPressed = true;
    };
    this.onKeyUp = e => this.input.keys.delete(e.code);
    this.onMouseDown = e => {
      if (!this.locked) return;
      if (e.button === 0) { this.input.fire = true; this.input.firePressed = true; this.audio.ensure(); }
      if (e.button === 2) this.input.ads = true;
    };
    this.onMouseUp = e => {
      if (e.button === 0) this.input.fire = false;
      if (e.button === 2) this.input.ads = false;
    };
    this.onMouseMove = e => {
      if (this.locked) this.player.look(e.movementX, e.movementY, this.settings.sensitivity);
    };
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
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('pointerlockerror', this.onLockError);
  }

  clearInput() {
    this.input.keys.clear(); this.input.fire = false; this.input.firePressed = false;
    this.input.ads = false; this.input.reloadPressed = false;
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

  update(dt) {
    this.time += dt;
    const ads = this.weapon.adsT > 0.5;
    this.player.update(dt, this.input, this.locked, ads);
    this.weapon.update(dt, this.input, this.locked);
    this.targets.update(dt);
    this.effects.update(dt);
    this.arena.update(this.time);

    // FOV: wider when sprinting, narrower when aiming
    const targetFov = 75 + (this.player.sprinting ? 6 : 0) - this.weapon.adsT * 22;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
      this.camera.updateProjectionMatrix();
    }

    this.frames++; this.fpsClock += dt; this.hudClock += dt;
    if (this.fpsClock >= 0.5) { this.fps = Math.round(this.frames / this.fpsClock); this.frames = 0; this.fpsClock = 0; }
    if (this.hudClock >= 0.1) {
      this.hudClock = 0;
      this.cb.onHud?.({
        mag: this.weapon.mag, reserve: this.weapon.reserve, reloading: this.weapon.reloading,
        health: 100, fps: this.fps, ads,
      });
    }
  }

  dispose() {
    this.running = false; cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('pointerlockerror', this.onLockError);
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
