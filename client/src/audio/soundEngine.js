/**
 * Procedural Context-Adaptive Web Audio Synthesizer for SHADOW SYSTEM.
 * Produces atmospheric drones and crisp holographic SFX without copyrighted assets.
 */
class ShadowSoundEngine {
  constructor() {
    this.ctx = null;
    this.ambienceNodes = null;
    this.currentScene = 'silent';
    this.settings = {
      audio_enabled: true,
      autoplay_audio: false,
      reduced_audio: false,
      master_volume: 0.7,
      music_volume: 0.55,
      sfx_volume: 0.8,
    };
  }

  updateSettings(next) {
    this.settings = { ...this.settings, ...next };
    if (!this.settings.audio_enabled || !this.settings.autoplay_audio) {
      this.stopAmbience();
    } else if (this.ambienceNodes && this.ctx) {
      this.ambienceNodes.gain.gain.setTargetAtTime(
        this._musicLevel(),
        this.ctx.currentTime,
        0.15
      );
    } else if (this.currentScene !== 'silent') {
      this.setSceneAmbience(this.currentScene);
    }
  }

  async unlock() {
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === 'running';
  }

  _ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  _sfxLevel() {
    if (!this.settings.audio_enabled) return 0;
    const red = this.settings.reduced_audio ? 0.45 : 1;
    return Number(this.settings.master_volume) * Number(this.settings.sfx_volume) * red * 0.25;
  }

  _musicLevel() {
    if (!this.settings.audio_enabled) return 0;
    const red = this.settings.reduced_audio ? 0.35 : 1;
    return Number(this.settings.master_volume) * Number(this.settings.music_volume) * red * 0.09;
  }

  playTone(freq, duration = 0.18, type = 'sine', delay = 0) {
    const level = this._sfxLevel();
    if (level <= 0.001) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(level, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSfx(kind) {
    switch (kind) {
      case 'quest_accept':
        this.playTone(523.25, 0.12, 'triangle', 0);
        this.playTone(659.25, 0.16, 'sine', 0.08);
        break;
      case 'quest_complete':
        this.playTone(587.33, 0.12, 'sine', 0);
        this.playTone(880, 0.22, 'triangle', 0.09);
        break;
      case 'level_up':
        [440, 554.37, 659.25, 880].forEach((f, i) =>
          this.playTone(f, 0.26, 'triangle', i * 0.09)
        );
        break;
      case 'rank_up':
        [293.66, 440, 554.37, 659.25, 880, 1174.66].forEach((f, i) =>
          this.playTone(f, 0.42, i % 2 === 0 ? 'sawtooth' : 'triangle', i * 0.11)
        );
        break;
      case 'boss_victory':
        [220, 329.63, 440, 659.25, 880].forEach((f, i) =>
          this.playTone(f, 0.45, 'triangle', i * 0.1)
        );
        break;
      case 'system_ping':
      default:
        this.playTone(740, 0.1, 'sine', 0);
        break;
    }
  }

  setSceneAmbience(sceneName) {
    if (this.currentScene === sceneName && this.ambienceNodes) return;
    this.currentScene = sceneName;
    this.stopAmbience();

    if (!this.settings.audio_enabled || !this.settings.autoplay_audio) return;
    const level = this._musicLevel();
    if (level <= 0.001) return;

    const ctx = this._ensureCtx();
    if (!ctx) return;

    const sceneFreqs = {
      headquarters: [65.41, 98.0],
      dungeon: [55.0, 82.41],
      boss: [73.42, 110.0],
      shadow_army: [49.0, 73.42],
      world: [61.74, 92.5],
    };
    const freqs = sceneFreqs[sceneName] || sceneFreqs.headquarters;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(level, ctx.currentTime + 1.2);
    masterGain.connect(ctx.destination);

    const oscs = freqs.map((f, idx) => {
      const o = ctx.createOscillator();
      o.type = idx === 0 ? 'sine' : 'triangle';
      o.frequency.value = f;
      o.connect(masterGain);
      o.start();
      return o;
    });

    this.ambienceNodes = { oscs, gain: masterGain };
  }

  stopAmbience() {
    if (!this.ambienceNodes) return;
    try {
      this.ambienceNodes.oscs.forEach((o) => o.stop());
      this.ambienceNodes.gain.disconnect();
    } catch {
      // ignore
    }
    this.ambienceNodes = null;
  }
}

export const soundEngine = new ShadowSoundEngine();
