export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.initialized = false;
    this.enabled = true;
    this.masterVolume = 0.7;
    this.sfxVolume = 0.8;
    this.musicVolume = 0.4;

    this.buffers = new Map();
    this.sources = new Set();

    this.initOnInteraction();
  }

  initOnInteraction() {
    const init = () => {
      if (this.initialized) return;
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();

        this.masterGain.connect(this.ctx.destination);
        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);

        this.masterGain.gain.value = this.masterVolume;
        this.sfxGain.gain.value = this.sfxVolume;
        this.musicGain.gain.value = this.musicVolume;

        this.initialized = true;
        this.generateProceduralSounds();
      } catch (e) {
        console.warn('[AudioManager] Web Audio not available:', e);
      }
      document.removeEventListener('click', init);
      document.removeEventListener('keydown', init);
      document.removeEventListener('pointerdown', init);
    };
    document.addEventListener('click', init, { once: true });
    document.addEventListener('keydown', init, { once: true });
    document.addEventListener('pointerdown', init, { once: true });
  }

  ensureInitialized() {
    if (!this.initialized && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }
    return this.initialized;
  }

  generateProceduralSounds() {
    if (!this.ctx) return;

    // Weapon fire sounds
    this.buffers.set('rifle_fire', this.createRifleFire());
    this.buffers.set('smg_fire', this.createSMGFire());
    this.buffers.set('sniper_fire', this.createSniperFire());
    this.buffers.set('shotgun_fire', this.createShotgunFire());

    // Reload sounds
    this.buffers.set('rifle_reload', this.createReload(0.8, 200));
    this.buffers.set('smg_reload', this.createReload(0.6, 180));
    this.buffers.set('sniper_reload', this.createReload(1.2, 250));
    this.buffers.set('shotgun_reload', this.createReload(1.0, 220));

    // Movement
    this.buffers.set('footstep', this.createFootstep());
    this.buffers.set('jump', this.createJump());
    this.buffers.set('land', this.createLand());

    // Combat
    this.buffers.set('hitmarker', this.createHitmarker());
    this.buffers.set('headshot', this.createHeadshot());
    this.buffers.set('damage_taken', this.createDamageTaken());
    this.buffers.set('death', this.createDeath());

    // UI
    this.buffers.set('click', this.createClick());
    this.buffers.set('weapon_switch', this.createWeaponSwitch());

    // Ambient
    this.buffers.set('ambient', this.createAmbient());
  }

  createRifleFire() {
    const duration = 0.15;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 40);
      const osc = Math.sin(2 * Math.PI * 180 * t) * 0.3;
      const noise = (Math.random() * 2 - 1) * env * 0.7;
      data[i] = (osc + noise) * 0.5;
    }
    return buf;
  }

  createSMGFire() {
    const duration = 0.1;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 60);
      const osc = Math.sin(2 * Math.PI * 220 * t) * 0.25;
      const noise = (Math.random() * 2 - 1) * env * 0.8;
      data[i] = (osc + noise) * 0.4;
    }
    return buf;
  }

  createSniperFire() {
    const duration = 0.3;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 15);
      const osc = Math.sin(2 * Math.PI * 80 * t) * 0.4;
      const noise = (Math.random() * 2 - 1) * env * 0.6;
      data[i] = (osc + noise) * 0.7;
    }
    return buf;
  }

  createShotgunFire() {
    const duration = 0.25;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 20);
      const osc = Math.sin(2 * Math.PI * 120 * t) * 0.35;
      const noise = (Math.random() * 2 - 1) * env * 0.9;
      data[i] = (osc + noise) * 0.6;
    }
    return buf;
  }

  createReload(duration, freq) {
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.sin(Math.PI * t / duration);
      const click = Math.sin(2 * Math.PI * freq * t) * 0.3;
      const noise = (Math.random() * 2 - 1) * 0.1 * env;
      data[i] = (click + noise) * env * 0.5;
    }
    return buf;
  }

  createFootstep() {
    const duration = 0.12;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 30);
      const noise = (Math.random() * 2 - 1) * env * 0.4;
      data[i] = noise * 0.3;
    }
    return buf;
  }

  createJump() {
    const duration = 0.15;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 15);
      data[i] = Math.sin(2 * Math.PI * 150 * t) * env * 0.3;
    }
    return buf;
  }

  createLand() {
    const duration = 0.1;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 40);
      const noise = (Math.random() * 2 - 1) * env * 0.5;
      data[i] = noise * 0.4;
    }
    return buf;
  }

  createHitmarker() {
    const duration = 0.08;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 50);
      data[i] = Math.sin(2 * Math.PI * 800 * t) * env * 0.4;
    }
    return buf;
  }

  createHeadshot() {
    const duration = 0.15;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 20);
      const f1 = Math.sin(2 * Math.PI * 1000 * t) * 0.4;
      const f2 = Math.sin(2 * Math.PI * 1500 * t) * 0.3;
      data[i] = (f1 + f2) * env * 0.5;
    }
    return buf;
  }

  createDamageTaken() {
    const duration = 0.2;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 15);
      data[i] = Math.sin(2 * Math.PI * 120 * t) * env * 0.4;
    }
    return buf;
  }

  createDeath() {
    const duration = 0.4;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 8);
      data[i] = Math.sin(2 * Math.PI * 80 * t) * env * 0.5;
    }
    return buf;
  }

  createClick() {
    const duration = 0.05;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 100);
      data[i] = Math.sin(2 * Math.PI * 1200 * t) * env * 0.3;
    }
    return buf;
  }

  createWeaponSwitch() {
    const duration = 0.15;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 25);
      const click = Math.sin(2 * Math.PI * 600 * t) * 0.3;
      const noise = (Math.random() * 2 - 1) * env * 0.15;
      data[i] = (click + noise) * env * 0.4;
    }
    return buf;
  }

  createAmbient() {
    const duration = 5.0;
    const sr = this.ctx.sampleRate;
    const len = duration * sr;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const noise = (Math.random() * 2 - 1) * 0.02;
      const hum = Math.sin(2 * Math.PI * 40 * t) * 0.01;
      data[i] = noise + hum;
    }
    return buf;
  }

  play(name, options = {}) {
    if (!this.ensureInitialized() || !this.enabled) return null;
    const buf = this.buffers.get(name);
    if (!buf) return null;

    const gain = this.ctx.createGain();
    gain.connect(this.sfxGain);
    gain.gain.value = options.volume ?? 1;

    const source = this.ctx.createBufferSource();
    source.buffer = buf;
    source.connect(gain);
    source.start(0);

    this.sources.add(source);
    source.onended = () => this.sources.delete(source);

    return { stop: () => { source.stop(); this.sources.delete(source); } };
  }

  playSpatial(name, position, listenerPosition, options = {}) {
    if (!this.ensureInitialized() || !this.enabled) return this.play(name, options);
    const buf = this.buffers.get(name);
    if (!buf) return null;

    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1;
    panner.maxDistance = 100;
    panner.rolloffFactor = 1;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 0;
    panner.setPosition(position.x, position.y, position.z);

    const gain = this.ctx.createGain();
    gain.connect(panner);
    gain.gain.value = options.volume ?? 1;

    panner.connect(this.sfxGain);

    const source = this.ctx.createBufferSource();
    source.buffer = buf;
    source.connect(gain);
    source.start(0);

    this.sources.add(source);
    source.onended = () => { this.sources.delete(source); panner.disconnect(); gain.disconnect(); };

    return { stop: () => { source.stop(); this.sources.delete(source); } };
  }

  setMasterVolume(v) {
    this.masterVolume = Math.max(0, Math.min(1, v));
    if (this.masterGain) this.masterGain.gain.value = this.masterVolume;
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicGain) this.musicGain.gain.value = this.musicVolume;
  }

  setEnabled(v) {
    this.enabled = v;
    if (this.masterGain) this.masterGain.gain.value = v ? this.masterVolume : 0;
  }

  stopAll() {
    this.sources.forEach(s => s.stop());
    this.sources.clear();
  }
}