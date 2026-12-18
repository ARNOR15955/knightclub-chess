/**
 * Crisp synthesized chess sound effects using Web Audio API (no external audio files).
 */

class SoundManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, duration, type = 'sine', gain = 0.14, endFreq = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playMove() {
    this._tone(210, 0.065, 'triangle', 0.16, 125);
  }

  playCapture() {
    this._tone(320, 0.08, 'sawtooth', 0.12, 95);
    setTimeout(() => this._tone(160, 0.07, 'triangle', 0.14, 70), 18);
  }

  playCastle() {
    this._tone(230, 0.06, 'triangle', 0.14, 150);
    setTimeout(() => this._tone(290, 0.065, 'triangle', 0.14, 180), 80);
  }

  playCheck() {
    this._tone(540, 0.14, 'sine', 0.15, 380);
  }

  playGameEnd(win = true) {
    const notes = win ? [440, 554.37, 659.25] : [392, 349.23, 293.66];
    notes.forEach((n, idx) => {
      setTimeout(() => this._tone(n, 0.18, 'triangle', 0.14), idx * 95);
    });
  }
}

export const sounds = new SoundManager();
