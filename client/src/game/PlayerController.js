import * as THREE from 'three';
import { terrainHeight } from '../config/map.js';

const RADIUS = 0.35, BODY_H = 1.7, STEP = 0.35, GRAVITY = 20, JUMP = 7.2;
const SPEED = { walk: 5.5, sprint: 8.5, crouch: 3.0 };

export class PlayerController {
  constructor(camera, colliders, spawn) {
    this.camera = camera;
    this.colliders = colliders;
    const sy = terrainHeight(spawn.x, spawn.z);
    this.pos = new THREE.Vector3(spawn.x, sy, spawn.z);
    this.vel = new THREE.Vector3();
    this.yaw = spawn.yaw;
    this.pitch = 0;
    this.down = false;
    this.eyeH = 1.65;
    this.shake = 0;
    this.onGround = true;
    this.crouchT = 0;
    this.bobTime = 0;
    this.speedXZ = 0;
    this.sprinting = false;
    camera.rotation.order = 'YXZ';
  }

  // Highest surface under the player that they can stand on (terrain + solid colliders)
  groundAt(x, z, feetY) {
    let g = terrainHeight(x, z);
    for (const b of this.colliders) {
      if (b.maxY <= feetY + STEP && b.maxY > g &&
          x > b.minX - RADIUS * 0.6 && x < b.maxX + RADIUS * 0.6 &&
          z > b.minZ - RADIUS * 0.6 && z < b.maxZ + RADIUS * 0.6) g = b.maxY;
    }
    return g;
  }

  blocked(x, z, feetY) {
    for (const b of this.colliders) {
      if (b.maxY <= feetY + STEP || b.minY >= feetY + BODY_H) continue;
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < RADIUS * RADIUS) return true;
    }
    return false;
  }

  teleport(x, y, z, yaw) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    if (typeof yaw === 'number') { this.yaw = yaw; this.pitch = 0; }
  }
  addShake(a) { this.shake = Math.min(1, this.shake + a); }

  addRecoil(amount) {
    this.pitch = Math.min(1.5, this.pitch + amount * (0.6 + Math.random() * 0.8));
    this.yaw += (Math.random() - 0.5) * amount * 0.6;
  }

  look(dx, dy, sensitivity) {
    if (Math.abs(dx) > 250 || Math.abs(dy) > 250) return; // Safari pointer-lock spikes
    const s = 0.0022 * sensitivity;
    this.yaw -= dx * s;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * s));
  }

  update(dt, input, active, ads) {
    const k = input.keys;
    let fwd = 0, side = 0, wantCrouch = false, wantJump = false;
    if (active) {
      fwd = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
      side = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
      wantCrouch = k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyC');
      wantJump = k.has('Space');
    }
    this.crouchT += ((wantCrouch ? 1 : 0) - this.crouchT) * Math.min(1, dt * 10);
    const crouching = this.crouchT > 0.5;
    this.sprinting = active && !crouching && !ads && fwd > 0 && (k.has('ShiftLeft') || k.has('ShiftRight'));
    const speed = crouching ? SPEED.crouch : this.sprinting ? SPEED.sprint : SPEED.walk;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let wx = side * cos - fwd * sin, wz = -side * sin - fwd * cos;
    const len = Math.hypot(wx, wz);
    if (len > 0) { wx /= len; wz /= len; }
    const accel = 1 - Math.exp(-dt * (this.onGround ? 12 : 3));
    this.vel.x += (wx * speed - this.vel.x) * accel;
    this.vel.z += (wz * speed - this.vel.z) * accel;

    if (wantJump && this.onGround && !crouching) { this.vel.y = JUMP; this.onGround = false; }
    this.vel.y -= GRAVITY * dt;

    // Horizontal: resolve each axis separately so players slide along walls/props
    const nx = this.pos.x + this.vel.x * dt;
    if (this.blocked(nx, this.pos.z, this.pos.y)) this.vel.x = 0; else this.pos.x = nx;
    const nz = this.pos.z + this.vel.z * dt;
    if (this.blocked(this.pos.x, nz, this.pos.y)) this.vel.z = 0; else this.pos.z = nz;

    // Vertical: follow terrain elevation and collider tops smoothly
    const prevY = this.pos.y;
    this.pos.y += this.vel.y * dt;
    const ground = this.groundAt(this.pos.x, this.pos.z, prevY);
    if (this.pos.y <= ground && this.vel.y <= 0) {
      this.pos.y = ground;
      this.vel.y = 0;
      this.onGround = true;
    } else if (this.onGround && this.vel.y <= 0 && this.pos.y - ground < 0.25 && !wantJump) {
      // Stick to downward slopes smoothly when walking downhill
      this.pos.y = ground;
      this.vel.y = 0;
    } else {
      this.onGround = false;
    }

    this.speedXZ = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && this.speedXZ > 0.5) this.bobTime += dt * this.speedXZ * 1.6;
    const bob = this.onGround ? Math.sin(this.bobTime * 2) * 0.025 * Math.min(1, this.speedXZ / 4.5) : 0;

    const targetEye = this.down ? 0.45 : 1.65 - 0.5 * this.crouchT;
    this.eyeH += (targetEye - this.eyeH) * Math.min(1, dt * 10);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sh = this.shake * this.shake * 0.05;
    this.camera.position.set(
      this.pos.x + (Math.random() - 0.5) * sh,
      this.pos.y + this.eyeH + bob + (Math.random() - 0.5) * sh,
      this.pos.z
    );
    this.camera.rotation.set(this.pitch, this.yaw, this.down ? 0.25 : 0);
  }
}
