// Cosmic Sonification Engine (Web Audio API, zero external assets)

export class CosmicAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.master = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.droneFilter = null;
    this.droneGain = null;
    this.lastFarTick = 0;
    this.lastNearTick = 0;
  }

  toggle() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);

      // Deep mass-scaled resonant black hole drone
      this.droneFilter = this.ctx.createBiquadFilter();
      this.droneFilter.type = 'lowpass';
      this.droneFilter.frequency.value = 140;
      this.droneFilter.Q.value = 3;

      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.14;

      this.droneOsc1 = this.ctx.createOscillator();
      this.droneOsc1.type = 'sine';
      this.droneOsc1.frequency.value = 55;

      this.droneOsc2 = this.ctx.createOscillator();
      this.droneOsc2.type = 'triangle';
      this.droneOsc2.frequency.value = 82.4;

      this.droneOsc1.connect(this.droneFilter);
      this.droneOsc2.connect(this.droneFilter);
      this.droneFilter.connect(this.droneGain);
      this.droneGain.connect(this.master);

      this.droneOsc1.start();
      this.droneOsc2.start();
    }

    this.enabled = !this.enabled;
    if (this.enabled && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.enabled ? 0.45 : 0, now, 0.12);
    if (this.enabled) this.playChime(520, 0.14, 0.08);
    return this.enabled;
  }

  updateDrone(logM, spin = 0, experiment = 'anatomy') {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    // Heavier black holes produce deeper sub-bass hum
    const baseFreq = Math.max(30, Math.min(120, 110 - (logM / 11) * 76));
    const detune = 1.498 + spin * 0.22; // Spin adds subtle harmonic tension
    this.droneOsc1.frequency.setTargetAtTime(baseFreq, now, 0.2);
    this.droneOsc2.frequency.setTargetAtTime(baseFreq * detune, now, 0.2);
    const cutoff = experiment === 'extreme' ? 240 + spin * 180 : 120 + spin * 120;
    this.droneFilter.frequency.setTargetAtTime(cutoff, now, 0.2);
    this.droneGain.gain.setTargetAtTime(experiment === 'time' ? 0.06 : 0.14, now, 0.2);
  }

  // Dual drifting clock ticks for the Time Dilation lab
  playTick(isNear = false) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isNear ? 340 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(isNear ? 180 : 420, now + 0.045);
    g.gain.setValueAtTime(isNear ? 0.18 : 0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playChime(freq = 440, dur = 0.22, vol = 0.12) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playPlunge() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.35);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.4);
  }
}
