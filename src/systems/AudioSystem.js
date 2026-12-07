import { CONFIG } from '../config.js';

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;

    this._ensure = () => this._unlock();
    window.addEventListener('pointerdown', this._ensure, { passive: true });
    window.addEventListener('keydown', this._ensure);
  }

  _unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      this.ctx = new AudioContextClass();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : CONFIG.audio.master;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
      this.master = null;
    }
    return this.ctx;
  }

  _tone(freq, endFreq, duration, type = 'sine', gain = 0.6, delay = 0) {
    const ctx = this._unlock();
    if (!ctx || this.muted) return;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, freq), start);
    if (endFreq && endFreq !== freq) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  hit(tier = 1, killed = false) {
    const pitch = 620 + Math.min(3, tier) * 120;
    this._tone(pitch, pitch * 0.72, 0.07, 'triangle', 0.5);
    if (killed) this._tone(180, 90, 0.16, 'sine', 0.7, 0.02);
  }

  miss() {
    this._tone(210, 150, 0.055, 'sine', 0.16);
  }

  lock() {
    this._tone(1180, 1480, 0.045, 'sine', 0.22);
  }

  hurt() {
    this._tone(320, 110, 0.22, 'sawtooth', 0.5);
  }

  pickup() {
    this._tone(660, 880, 0.08, 'sine', 0.4);
    this._tone(990, 1320, 0.09, 'sine', 0.32, 0.07);
  }

  ui() {
    this._tone(720, 720, 0.035, 'square', 0.18);
  }

  boss() {
    this._tone(110, 55, 0.5, 'sawtooth', 0.5);
    this._tone(220, 140, 0.4, 'triangle', 0.28, 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) {
      this.master.gain.value = this.muted ? 0 : CONFIG.audio.master;
    }
    return this.muted;
  }

  destroy() {
    window.removeEventListener('pointerdown', this._ensure);
    window.removeEventListener('keydown', this._ensure);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
