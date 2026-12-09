// Original synthesized sound effects (no audio files). Game stays fully playable with audio off.
export class AudioManager {
  constructor() { this.ctx = null; this.master = 0.8; this.effects = 0.8; this.noise = null; }
  setVolumes({ master, effects }) { this.master = master; this.effects = effects; }
  get volume() { return this.master * this.effects; }

  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        const len = Math.floor(this.ctx.sampleRate * 0.3);
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    } catch { return false; }
  }

  _burst(duration, f0, f1, gain) {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t); src.stop(t + duration + 0.02);
  }
  _tone(freq0, freq1, duration, gain, type = 'sine') {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq0, t); o.frequency.exponentialRampToValueAtTime(freq1, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + duration + 0.02);
  }

  shot()  { const v = this.volume; if (v <= 0.01 || !this.ensure()) return; this._burst(0.14, 3500, 400, 0.7 * v); this._tone(150, 40, 0.1, 0.6 * v); }
  empty() { const v = this.volume; if (v <= 0.01 || !this.ensure()) return; this._tone(900, 700, 0.04, 0.25 * v, 'square'); }
  reload(){ const v = this.volume; if (v <= 0.01 || !this.ensure()) return; this._tone(500, 300, 0.05, 0.25 * v, 'square'); setTimeout(() => this.ctx && this._tone(700, 500, 0.05, 0.25 * v, 'square'), 900); }
  hit(head) { const v = this.volume; if (v <= 0.01 || !this.ensure()) return; this._tone(head ? 1300 : 800, head ? 900 : 500, 0.06, 0.3 * v, 'triangle'); }
  close() { try { this.ctx?.close(); } catch {} }
}
