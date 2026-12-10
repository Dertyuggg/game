// Original synthesized sound effects (no audio files). The game stays fully playable with audio off.
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = 0.8;
    this.effects = 0.8;
    this.noise = null;
    this.lastGroan = 0;
    this.lastSpawn = 0;
    this.lastAttack = 0;
    this.lastStep = 0;
    this.lastDeath = 0;
    this.lastAlarm = 0;
    this.lastHum = 0;
  }
  setVolumes({ master, effects }) { this.master = master; this.effects = effects; }
  get volume() { return this.master * this.effects; }

  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        const len = Math.floor(this.ctx.sampleRate * 0.5);
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    } catch { return false; }
  }
  _ok(scale = 1) { const v = this.volume * scale; return v > 0.01 && this.ensure() ? v : 0; }

  _burst(duration, f0, f1, gain, type = 'lowpass') {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t); src.stop(t + duration + 0.02);
  }
  _tone(f0, f1, duration, gain, type = 'sine', delay = 0) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + duration + 0.02);
  }

  shot(kind = 'pistol', quiet = 1) {
    const v = this._ok(quiet); if (!v) return;
    switch (kind) {
      case 'smg': this._burst(0.09, 4200, 600, 0.55 * v); this._tone(190, 60, 0.07, 0.4 * v); break;
      case 'ar': this._burst(0.12, 3000, 350, 0.65 * v); this._tone(130, 45, 0.1, 0.55 * v); break;
      case 'shotgun': this._burst(0.28, 2600, 200, 0.95 * v); this._tone(90, 30, 0.22, 0.8 * v); break;
      case 'sniper': this._burst(0.4, 5000, 150, 1.0 * v); this._tone(70, 25, 0.3, 0.9 * v); break;
      default: this._burst(0.14, 3500, 400, 0.7 * v); this._tone(150, 40, 0.1, 0.6 * v);
    }
  }
  empty() { const v = this._ok(); if (v) this._tone(900, 700, 0.04, 0.25 * v, 'square'); }
  reload() { const v = this._ok(); if (!v) return; this._tone(500, 300, 0.05, 0.25 * v, 'square'); this._tone(700, 500, 0.05, 0.25 * v, 'square', 0.9); }
  hit(head) { const v = this._ok(); if (v) this._tone(head ? 1300 : 800, head ? 900 : 500, 0.06, 0.3 * v, 'triangle'); }
  kill() { const v = this._ok(); if (v) this._tone(260, 85, 0.16, 0.22 * v, 'sawtooth'); }
  hurt() { const v = this._ok(); if (!v) return; this._burst(0.25, 900, 120, 0.7 * v); this._tone(110, 60, 0.25, 0.6 * v); }
  buy() { const v = this._ok(); if (!v) return; this._tone(880, 1320, 0.09, 0.3 * v, 'triangle'); this._tone(1320, 1760, 0.14, 0.3 * v, 'triangle', 0.09); }
  denied() { const v = this._ok(); if (v) this._tone(200, 140, 0.18, 0.35 * v, 'sawtooth'); }
  round() { const v = this._ok(); if (!v) return; this._tone(110, 110, 0.9, 0.5 * v, 'sawtooth'); this._tone(165, 160, 0.9, 0.35 * v, 'sawtooth', 0.15); this._burst(0.9, 600, 80, 0.3 * v); }
  roundClear() { const v = this._ok(); if (!v) return; this._tone(440, 554, 0.18, 0.28 * v, 'triangle'); this._tone(554, 659, 0.28, 0.3 * v, 'triangle', 0.14); }
  revive() { const v = this._ok(); if (!v) return; this._tone(523, 659, 0.14, 0.3 * v, 'triangle'); this._tone(659, 784, 0.22, 0.32 * v, 'triangle', 0.12); }

  genHit(dist = 10) {
    const v = this._ok(Math.max(0.18, 1 - dist / 45)); if (!v) return;
    this._burst(0.14, 1800, 260, 0.45 * v);
    this._tone(140, 55, 0.16, 0.4 * v, 'square');
  }
  genAlarm(critical = false) {
    const now = performance.now();
    if (now - this.lastAlarm < (critical ? 1400 : 2800)) return;
    this.lastAlarm = now;
    const v = this._ok(critical ? 0.5 : 0.32); if (!v) return;
    this._tone(critical ? 880 : 620, critical ? 660 : 480, 0.18, 0.35 * v, 'sawtooth');
    if (critical) this._tone(880, 660, 0.18, 0.35 * v, 'sawtooth', 0.24);
  }
  genRepair() {
    const v = this._ok(); if (!v) return;
    this._tone(330, 440, 0.16, 0.3 * v, 'triangle');
    this._tone(440, 660, 0.24, 0.35 * v, 'triangle', 0.12);
    this._tone(660, 880, 0.28, 0.3 * v, 'sine', 0.26);
  }
  genDestroyed() {
    const v = this._ok(); if (!v) return;
    this._burst(0.85, 1400, 60, 0.7 * v);
    this._tone(220, 42, 0.9, 0.6 * v, 'sawtooth');
  }
  genHum(dist) {
    if (dist > 18) return;
    const now = performance.now();
    if (now - this.lastHum < 1400) return;
    this.lastHum = now;
    const v = this._ok(Math.max(0.03, (1 - dist / 18) * 0.14)); if (!v) return;
    this._tone(60, 58, 0.9, 0.22 * v, 'sine');
  }
  groan(near, type = 0) {
    const now = performance.now();
    if (now - this.lastGroan < 1100) return;
    this.lastGroan = now;
    const v = this._ok(Math.max(0.05, 1 - near / 26));
    if (!v) return;
    const base = type === 2 ? 52 + Math.random() * 18 : type === 1 ? 95 + Math.random() * 30 : 70 + Math.random() * 28;
    this._tone(base * 1.45, base, 0.65, 0.2 * v, 'sawtooth');
    this._burst(0.55, 420, 110, 0.14 * v, 'bandpass');
  }
  zombieSpawn(dist) {
    const now = performance.now();
    if (now - this.lastSpawn < 2600) return;
    this.lastSpawn = now;
    const v = this._ok(Math.max(0.05, 1 - dist / 95));
    if (!v) return;
    const base = 58 + Math.random() * 22;
    this._tone(base * 1.25, base * 0.85, 0.8, 0.13 * v, 'sawtooth');
    this._burst(0.65, 360, 90, 0.1 * v, 'lowpass');
  }
  zombieAttack(dist) {
    const now = performance.now();
    if (now - this.lastAttack < 900) return;
    this.lastAttack = now;
    const v = this._ok(Math.max(0.06, 1 - dist / 24));
    if (!v) return;
    this._tone(190 + Math.random() * 40, 85, 0.22, 0.17 * v, 'sawtooth');
    this._burst(0.16, 850, 220, 0.14 * v, 'bandpass');
  }
  zombieStep(dist) {
    if (dist > 14) return;
    const now = performance.now();
    if (now - this.lastStep < 550) return;
    this.lastStep = now;
    const v = this._ok(Math.max(0.04, 1 - dist / 14));
    if (!v) return;
    this._burst(0.08, 280, 90, 0.08 * v, 'lowpass');
  }
  zombieDeath(dist) {
    const now = performance.now();
    if (now - this.lastDeath < 450) return;
    this.lastDeath = now;
    const v = this._ok(Math.max(0.06, 1 - dist / 35));
    if (!v) return;
    this._tone(160, 52, 0.45, 0.16 * v, 'triangle');
    this._burst(0.32, 480, 120, 0.1 * v, 'lowpass');
  }
  close() { try { this.ctx?.close(); } catch {} }
}
