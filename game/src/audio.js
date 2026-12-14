// audio.js — tiny WebAudio synth for battle sounds. No audio files:
// every sound is a few oscillators and a noise burst shaped by hand.

export const sfx = {
  ctx: null,
  muted: false,

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    return this.ctx;
  },

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  },

  tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  },

  noise(dur, gain = 0.1, filterFreq = 1200, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let noiseSeed = 22222;
    for (let i = 0; i < len; i++) {
      noiseSeed = (Math.imul(noiseSeed, 1103515245) + 12345) | 0;
      data[i] = (((noiseSeed >>> 9) / 8388608) - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(t0);
  },

  select() { this.tone(660, 0.07, "triangle", 0.06); },
  step() { this.noise(0.05, 0.035, 500); },
  swing() { this.noise(0.16, 0.09, 2400); },
  shoot() {
    this.noise(0.12, 0.08, 3200);
    this.tone(880, 0.12, "sawtooth", 0.03, 320);
  },
  hit() {
    this.noise(0.14, 0.16, 700);
    this.tone(150, 0.16, "square", 0.1, 70);
  },
  crit() {
    this.hit();
    this.tone(1180, 0.2, "triangle", 0.1, 1760, 0.03);
  },
  miss() { this.noise(0.2, 0.07, 1800); },
  heal() {
    this.tone(523, 0.22, "sine", 0.09);
    this.tone(784, 0.3, "sine", 0.09, null, 0.1);
    this.tone(1046, 0.36, "sine", 0.07, null, 0.2);
  },
  nova() {
    this.noise(0.5, 0.2, 420);
    this.tone(110, 0.5, "sawtooth", 0.12, 44);
  },
  shield() { this.tone(392, 0.24, "triangle", 0.1, 587); },
  hex() { this.tone(740, 0.34, "sawtooth", 0.05, 233); },
  death() {
    this.tone(330, 0.4, "triangle", 0.1, 82);
    this.noise(0.3, 0.08, 500);
  },
  turn() { this.tone(494, 0.1, "triangle", 0.05); },
  victory() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, "triangle", 0.11, null, i * 0.14));
  },
  defeat() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, "triangle", 0.1, null, i * 0.17));
  },
};
