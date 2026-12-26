  import springPath from './assets/spring-path.mp3';
  import stoneSteps from './assets/stone-steps.mp3';
  import lastAscent from './assets/last-ascent.mp3';
  // Keep one streaming decoder. Only the current route gets a media source.
  const tracks = [springPath, stoneSteps, lastAscent];
  const titles = ['Spring Path', 'Stone Steps', 'The Last Ascent'];
  const MUSIC_GAIN = .72;
  const MAX_MASTER_GAIN = 6;
  const MUSIC_VOLUME_KEY = 'karambe-music-volume';
  const EFFECTS_VOLUME_KEY = 'karambe-effects-volume';
  function readVolume(key, fallback) {
    const value = Number.parseFloat(localStorage.getItem(key));
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
  }
  function saveVolume(key, value) {
    const level = Math.max(0, Math.min(1, value));
    try { localStorage.setItem(key, level.toFixed(2)); } catch {}
    return level;
  }
  export class SoundBank {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.limiter = null;
      this.peakGuard = null;
      this.musicBus = null;
      this.musicDuck = null;
      this.sfxBus = null;
      this.noiseBuffer = null;
      this.soundtrack = document.getElementById('soundtrack');
      this.soundtrackSource = null;
      this.soundtrackPending = null;
      this.loadedLevel = 0;
      this.soundtrackBlocked = false;
      this.enabled = true;
      this.musicEnabled = true;
      this.musicVolume = 1;
      this.effectsVolume = 1;
      try {
        this.enabled = localStorage.getItem('karambe-audio-enabled') !== '0';
        this.musicEnabled = localStorage.getItem('karambe-music-enabled') !== '0';
        // Older saves had a single volume. Each channel inherits it until adjusted.
        const previous = readVolume('karambe-audio-volume', 1);
        this.musicVolume = readVolume(MUSIC_VOLUME_KEY, previous);
        this.effectsVolume = readVolume(EFFECTS_VOLUME_KEY, previous);
      } catch {}
      this.voices = new Set();
      // The level keeps its score during a manual pause. A background
      // interruption stays silent until the next deliberate interaction.
      this.inLevel = false;
      this.interrupted = false;
      this.level = 1;
      this.cooldowns = new Map();
      this.diagnostics = { unlocks: 0, scheduled: 0, sfxVoices: 0, controlCues: 0, activeVoices: 0, playing: false, enabled: this.enabled, musicVolume: this.musicVolume, effectsVolume: this.effectsVolume, level: 1, contextState: 'unavailable', lastUnlockError: '', soundtrackStarts: 0, soundtrackPlaying: false, soundtrackTime: 0, soundtrackDuration: 0, soundtrackError: '' };
      this.soundtrack.addEventListener('playing', () => {
        if (!this.wantsMusic()) { this.pauseMusic(); return; }
        this.diagnostics.soundtrackStarts++;
        this.diagnostics.soundtrackPlaying = true;
      });
      this.soundtrack.addEventListener('pause', () => { this.diagnostics.soundtrackPlaying = false; });
      this.soundtrack.addEventListener('loadedmetadata', () => { this.diagnostics.soundtrackDuration = this.soundtrack.duration; });
      this.soundtrack.addEventListener('error', () => {
        this.soundtrackBlocked = true;
        this.diagnostics.soundtrackError = `Media error ${this.soundtrack.error?.code || 'unknown'}`;
      });
      this.soundtrack.addEventListener('timeupdate', () => {
        this.diagnostics.soundtrackTime = this.soundtrack.currentTime;
      });
    }
    // Call only from direct gesture handlers. Synthesis never opens audio.
    unlock() {
      if (!this.enabled || document.hidden || (!this.effectsVolume && (!this.musicEnabled || !this.musicVolume))) return;
      this.interrupted = false;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.limiter = this.ctx.createDynamicsCompressor();
          this.peakGuard = this.ctx.createWaveShaper();
          this.musicBus = this.ctx.createGain();
          this.musicDuck = this.ctx.createGain();
          this.sfxBus = this.ctx.createGain();
          this.master.gain.value = MAX_MASTER_GAIN;
          this.limiter.threshold.value = -1;
          this.limiter.knee.value = 0;
          this.limiter.ratio.value = 20;
          this.limiter.attack.value = .003;
          this.limiter.release.value = .12;
          // Compressor attack can pass brief overshoots. A smooth knee caps the final signal at .95.
          const peakCurve = new Float32Array(2049);
          for (let i = 0; i < peakCurve.length; i++) {
            const value = i * 2 / (peakCurve.length - 1) - 1;
            const magnitude = Math.abs(value);
            const knee = Math.max(0, (magnitude - .9) / .1);
            peakCurve[i] = Math.sign(value) * (magnitude <= .9 ? magnitude : .9 + .1 * (knee - knee * knee / 2));
          }
          this.peakGuard.curve = peakCurve;
          // Impact envelopes must never restore or overwrite a user's fader.
          this.musicDuck.gain.value = MUSIC_GAIN;
          this.musicBus.gain.value = this.musicVolume;
          this.sfxBus.gain.value = this.effectsVolume;
          this.musicBus.connect(this.master);
          this.sfxBus.connect(this.master);
          this.master.connect(this.limiter);
          this.limiter.connect(this.peakGuard).connect(this.ctx.destination);
          this.soundtrackSource = this.ctx.createMediaElementSource(this.soundtrack);
          this.soundtrackSource.connect(this.musicDuck).connect(this.musicBus);
          const size = this.ctx.sampleRate;
          this.noiseBuffer = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
          const data = this.noiseBuffer.getChannelData(0);
          let seed = 19429;
          for (let i = 0; i < size; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; data[i] = (seed / 4294967296) * 2 - 1; }
          this.diagnostics.unlocks++;
        }
        if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume().catch(() => {});
        this.diagnostics.contextState = this.ctx.state;
        this.diagnostics.lastUnlockError = '';
        this.soundtrackBlocked = false;
        this.playSoundtrack();
      } catch (error) {
        this.diagnostics.lastUnlockError = error instanceof Error ? error.message : String(error);
      }
    }
    setEnabled(value) {
      this.enabled = Boolean(value);
      this.diagnostics.enabled = this.enabled;
      try { localStorage.setItem('karambe-audio-enabled', this.enabled ? '1' : '0'); } catch {}
      if (this.master) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        const gain = this.enabled ? MAX_MASTER_GAIN : 0;
        this.master.gain.value = gain;
        this.master.gain.setValueAtTime(gain, this.ctx.currentTime);
      }
      if (!this.enabled) this.stopAll();
    }
    setMusicEnabled(value) {
      this.musicEnabled = Boolean(value);
      try { localStorage.setItem('karambe-music-enabled', this.musicEnabled ? '1' : '0'); } catch {}
      if (!this.musicEnabled) this.pauseMusic();
      else if (this.inLevel) this.unlock();
    }
    trackTitle(level) { return titles[level - 1]; }
    setMusicVolume(value) {
      if (!Number.isFinite(value)) return;
      this.musicVolume = saveVolume(MUSIC_VOLUME_KEY, value);
      this.diagnostics.musicVolume = this.musicVolume;
      if (this.musicBus) {
        const gain = this.musicBus.gain;
        const now = this.ctx.currentTime;
        gain.cancelScheduledValues(now);
        // Smooth slider steps while the listener can hear them.
        if (this.musicVolume && !this.soundtrack.paused) gain.setTargetAtTime(this.musicVolume, now, .008);
        else gain.setValueAtTime(this.musicVolume, now);
      }
      if (!this.musicVolume) this.pauseMusic();
      else if (this.inLevel && this.musicEnabled && this.soundtrack.paused) this.unlock();
    }
    setEffectsVolume(value) {
      if (!Number.isFinite(value)) return;
      this.effectsVolume = saveVolume(EFFECTS_VOLUME_KEY, value);
      this.diagnostics.effectsVolume = this.effectsVolume;
      if (this.sfxBus) this.sfxBus.gain.value = this.effectsVolume;
    }
    pauseMusic() {
      this.soundtrackPending = null;
      this.soundtrack.pause();
      this.diagnostics.soundtrackPlaying = false;
      this.resetDucking();
    }
    resetDucking() {
      if (!this.musicDuck) return;
      this.musicDuck.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicDuck.gain.setValueAtTime(MUSIC_GAIN, this.ctx.currentTime);
    }
    interrupt() {
      this.interrupted = true;
      this.stopAll();
    }
    endLevel() {
      this.inLevel = false;
      this.stopAll();
    }
    stopAll() {
      this.pauseMusic();
      this.stopEffects();
    }
    stopEffects() {
      for (const voice of [...this.voices]) {
        try { voice.source.stop(); } catch {}
        voice.source.disconnect(); voice.amp.disconnect();
      }
      this.voices.clear();
      this.diagnostics.activeVoices = 0;
    }
    available() { return this.enabled && this.effectsVolume > 0 && !document.hidden && this.ctx?.state === 'running' && this.voices.size < 48; }
    track(source, amp, at, duration, category) {
      const voice = { source, amp };
      this.voices.add(voice);
      this.diagnostics.scheduled++;
      this.diagnostics[category]++;
      this.diagnostics.activeVoices = this.voices.size;
      source.onended = () => {
        source.disconnect(); amp.disconnect(); this.voices.delete(voice);
        this.diagnostics.activeVoices = this.voices.size;
      };
      source.start(at); source.stop(at + duration + .025);
      return true;
    }
    tone(freq = 440, duration = .08, type = 'square', gain = .045, endFreq = null, delay = 0) {
      if (!this.available()) return false;
      const at = this.ctx.currentTime + Math.max(0, delay);
      duration = Math.max(.025, duration);
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), at);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), at + duration);
      amp.gain.setValueAtTime(.0001, at);
      amp.gain.exponentialRampToValueAtTime(Math.max(.0001, gain), at + .006);
      amp.gain.exponentialRampToValueAtTime(.0001, at + duration);
      osc.connect(amp).connect(this.sfxBus);
      return this.track(osc, amp, at, duration, 'sfxVoices');
    }
    noise(duration = .12, gain = .035, delay = 0) {
      if (!this.available()) return false;
      const at = this.ctx.currentTime + Math.max(0, delay);
      const source = this.ctx.createBufferSource();
      const amp = this.ctx.createGain();
      source.buffer = this.noiseBuffer;
      amp.gain.setValueAtTime(Math.max(.0001, gain), at);
      amp.gain.exponentialRampToValueAtTime(.0001, at + Math.max(.025, duration));
      source.connect(amp).connect(this.sfxBus);
      return this.track(source, amp, at, duration, 'sfxVoices');
    }
    duckMusic(amount = .42, duration = .18) {
      if (!this.musicDuck || !this.effectsVolume || !this.wantsMusic()) return;
      const now = this.ctx.currentTime;
      const gain = this.musicDuck.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(amount, now + .025);
      gain.linearRampToValueAtTime(MUSIC_GAIN, now + duration);
    }
    limited(name, interval, effect) {
      if (!this.available()) return;
      const now = this.ctx.currentTime;
      if (now < (this.cooldowns.get(name) || 0)) return;
      this.cooldowns.set(name, now + interval); effect();
    }
    startMusic(level, restart = false) {
      this.level = level;
      this.diagnostics.level = level;
      if (restart || level !== this.loadedLevel) {
        this.stopAll();
        if (this.loadedLevel) this.soundtrack.currentTime = 0;
        this.diagnostics.soundtrackTime = 0;
      }
      this.inLevel = true;
      this.unlock();
    }
    wantsMusic() {
      return this.inLevel && !this.interrupted && this.enabled && this.musicEnabled &&
        this.musicVolume > 0 && !document.hidden && !!this.ctx;
    }
    playSoundtrack() {
      if (!this.wantsMusic() || this.soundtrackBlocked || this.soundtrackPending || !this.soundtrack.paused) return;
      if (this.level !== this.loadedLevel || this.soundtrack.error) {
        this.loadedLevel = this.level;
        this.diagnostics.soundtrackDuration = 0;
        this.soundtrack.src = tracks[this.level - 1];
      }
      // Ignore resolution of an older play() after a pause or source change.
      const pending = this.soundtrack.play();
      this.soundtrackPending = pending;
      pending.then(() => {
        if (pending !== this.soundtrackPending) return;
        this.diagnostics.soundtrackError = '';
        if (!this.wantsMusic()) this.pauseMusic();
      }).catch(error => {
        if (pending === this.soundtrackPending && error.name !== 'AbortError') {
          this.soundtrackBlocked = true;
          this.diagnostics.soundtrackError = error instanceof Error ? error.message : String(error);
        }
      }).finally(() => {
        if (this.soundtrackPending === pending) this.soundtrackPending = null;
      });
    }
    tick() {
      this.diagnostics.playing = this.inLevel && !this.interrupted && this.enabled && !document.hidden;
      this.diagnostics.contextState = this.ctx?.state || 'unavailable';
      this.diagnostics.soundtrackTime = this.soundtrack.currentTime;
      if (this.diagnostics.playing) this.playSoundtrack();
    }
    jump() { this.tone(235, .11, 'square', .032, 420); }
    // Imaginarium plastic-click cue: a short high-to-low sine snap with a quiet noise edge.
    controlPress(retryAfterResume = true) {
      if (!this.enabled || document.hidden || !this.ctx) return;
      if (retryAfterResume && this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => this.controlPress(false)).catch(() => {});
        return;
      }
      if (!this.available()) return;
      const tone = this.tone(920, .065, 'sine', .032, 270);
      const noise = this.noise(.045, .007);
      if (tone || noise) this.diagnostics.controlCues++;
    }
    noJump() { this.limited('warning', .35, () => this.tone(115, .12, 'triangle', .05, 75)); }
    pickup() { this.tone(360, .07, 'square', .028, 510); }
    drop() { this.tone(145, .08, 'triangle', .045, 95); }
    fillTick(tick) {
      const pitch = 320 + 44 * tick;
      this.tone(pitch, .085, 'sine', .038, pitch * 1.55);
      this.tone(pitch * 1.3, .05, 'sine', .018, pitch * 1.85, .038);
    }
    filled() { this.tone(420, .12, 'triangle', .05, 720); this.tone(720, .14, 'triangle', .045, 930, .07); }
    pour() { this.noise(.25, .015); this.tone(510, .13, 'sine', .045, 310); }
    score() { this.tone(520, .12, 'triangle', .05, 780); this.tone(780, .16, 'triangle', .045, 1040, .09); }
    block() { this.duckMusic(.48, .14); this.noise(.06, .04); this.tone(220, .09, 'square', .04, 95); }
    hit() { this.duckMusic(.34, .24); this.noise(.14, .045); this.tone(90, .18, 'sawtooth', .035, 55); }
    stomp() { this.tone(165, .08, 'square', .04, 80); }
    crack() { this.noise(.16, .04); }
    sunset() { this.tone(220, .45, 'triangle', .045, 110); }
    step() { this.limited('step', .17, () => this.noise(.025, .011)); }
    land() { this.limited('land', .1, () => this.tone(95, .07, 'triangle', .03, 55)); }
    retry() { this.duckMusic(.42, .2); this.tone(196, .07, 'triangle', .04); this.tone(294, .09, 'triangle', .035, null, .08); }
    menu() { this.tone(392, .045, 'sine', .035, 520); }
    rolling() { this.limited('rolling', .24, () => this.noise(.055, .009)); }
    collapse() { this.noise(.25, .048); this.tone(120, .24, 'triangle', .04, 35); }
    crush() { this.noise(.07, .025); this.tone(185, .1, 'triangle', .05, 65); }
    clear() { this.duckMusic(.3, .42); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, .2, 'triangle', .04, null, i * .085)); }
  }
