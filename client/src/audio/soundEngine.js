import { BGM_TRACKS, DEFAULT_BGM_TRACK } from './bgmTracks.js';

/** Bleach soundtrack playlist plus procedural sound effects. */
class ShadowSoundEngine {
  constructor() {
    this.ctx = null;
    this.ambienceNodes = null;
    this.bgmAudio = null;
    this.currentBgmTrackId = null;
    this.bgmEffectPauses = new Set();
    this.appBackgrounded = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    this.currentScene = 'silent';
    this.settings = {
      audio_enabled: true,
      autoplay_audio: false,
      reduced_audio: false,
      master_volume: 0.7,
      music_volume: 0.55,
      sfx_volume: 0.8,
      bgm_track: DEFAULT_BGM_TRACK,
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.pauseForAppBackground();
        else this.resumeFromAppBackground();
      });
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.pauseForAppBackground());
      window.addEventListener('pageshow', () => this.resumeFromAppBackground());
    }
  }

  pauseForAppBackground() {
    this.appBackgrounded = true;
    this.bgmAudio?.pause();
    this.ctx?.suspend?.()?.catch(() => {});
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new window.Event('soul-society:audio-suspend'));
    }
  }

  resumeFromAppBackground() {
    this.appBackgrounded = false;
    if (this.settings.audio_enabled && this.settings.autoplay_audio && this.bgmEffectPauses.size === 0) {
      this.resumeBgmWhenEffectsFinish();
    }
  }

  updateSettings(next) {
    const previous = this.settings;
    this.settings = { ...this.settings, ...next };
    if (!this.settings.audio_enabled || !this.settings.autoplay_audio) {
      this.stopAmbience();
    } else if (previous.bgm_track !== this.settings.bgm_track || !this.bgmAudio) {
      this.startBgm(this.settings.bgm_track);
    } else {
      this.bgmAudio.volume = this._musicVolume();
    }
  }

  async unlock() {
    const ctx = this._ensureCtx();
    if (ctx && ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (this.settings.audio_enabled && this.settings.autoplay_audio) {
      if (!this.bgmAudio || this.bgmAudio.paused) {
        this.startBgm(this.currentBgmTrackId || this.settings.bgm_track);
      }
    }
    return !ctx || ctx.state === 'running';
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

  _musicVolume() {
    if (!this.settings.audio_enabled) return 0;
    const red = this.settings.reduced_audio ? 0.35 : 1;
    return Math.max(0, Math.min(1,
      Number(this.settings.master_volume) * Number(this.settings.music_volume) * red
    ));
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
    if (this._sfxLevel() <= 0.001) return;
    const durations = {
      quest_accept: 0.25,
      quest_complete: 0.32,
      level_up: 0.56,
      rank_up: 1.0,
      rank_claim: 0.72,
      boss_victory: 0.9,
      system_ping: 0.12,
    };
    const releaseBgm = this.pauseBgmForEffect();
    setTimeout(releaseBgm, (durations[kind] || durations.system_ping) * 1000);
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
      case 'rank_claim':
        [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this.playTone(f, 0.3, i < 2 ? 'triangle' : 'sine', i * 0.095)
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

  pauseBgmForEffect() {
    const token = {};
    this.bgmEffectPauses.add(token);
    if (this.bgmAudio && !this.bgmAudio.paused) this.bgmAudio.pause();
    return () => {
      if (!this.bgmEffectPauses.delete(token)) return;
      this.resumeBgmWhenEffectsFinish();
    };
  }

  resumeBgmWhenEffectsFinish() {
    if (this.appBackgrounded || this.bgmEffectPauses.size > 0 || !this.settings.audio_enabled || !this.settings.autoplay_audio) return;
    if (this.currentBgmTrackId && this.currentBgmTrackId !== this.settings.bgm_track) {
      this.startBgm(this.settings.bgm_track);
      return;
    }
    if (!this.bgmAudio) {
      this.startBgm(this.currentBgmTrackId || this.settings.bgm_track);
    } else if (this.bgmAudio.paused) {
      this.bgmAudio.play().catch(() => {});
    }
  }

  setSceneAmbience(sceneName) {
    this.currentScene = sceneName;
    if (this.settings.audio_enabled && this.settings.autoplay_audio && !this.bgmAudio) {
      this.startBgm(this.settings.bgm_track);
    }
  }

  startBgm(trackId = this.settings.bgm_track) {
    if (this.appBackgrounded || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
    if (!this.settings.audio_enabled || !this.settings.autoplay_audio) return;
    const trackIndex = Math.max(0, BGM_TRACKS.findIndex((track) => track.id === trackId));
    if (this.bgmAudio && this.currentBgmTrackId === BGM_TRACKS[trackIndex].id) {
      this.bgmAudio.volume = this._musicVolume();
      if (this.bgmAudio.paused && this.bgmEffectPauses.size === 0) this.bgmAudio.play().catch(() => {});
      return;
    }
    this.stopAmbience();
    this.playBgmTrack(trackIndex, 0);
  }

  playBgmTrack(index, failedAttempts = 0) {
    if (!this.settings.audio_enabled || !this.settings.autoplay_audio) return;
    if (failedAttempts >= BGM_TRACKS.length) {
      this.stopAmbience();
      return;
    }
    const track = BGM_TRACKS[index];
    if (typeof Audio === 'undefined') {
      // Keep the old ambience handle available in non-browser contexts.
      this.ambienceNodes = { audio: null };
      return;
    }
    const audio = new Audio(track.src);
    audio.preload = 'auto';
    audio.volume = this._musicVolume();
    this.bgmAudio = audio;
    this.currentBgmTrackId = track.id;
    this.ambienceNodes = { audio };
    audio.addEventListener('ended', () => {
      if (this.bgmAudio !== audio) return;
      this.playBgmTrack((index + 1) % BGM_TRACKS.length);
    }, { once: true });
    audio.addEventListener('error', () => {
      if (this.bgmAudio !== audio) return;
      this.playBgmTrack((index + 1) % BGM_TRACKS.length, failedAttempts + 1);
    }, { once: true });
    if (this.bgmEffectPauses.size === 0) {
      audio.play().catch(() => {
        // Browsers may block autoplay until the first user gesture; unlock() retries.
      });
    }
  }

  stopAmbience() {
    if (this.bgmAudio) {
      const audio = this.bgmAudio;
      this.bgmAudio = null;
      audio.pause();
      audio.currentTime = 0;
    }
    try {
      this.ambienceNodes?.oscs?.forEach((o) => o.stop());
      this.ambienceNodes?.gain?.disconnect();
    } catch {
      // ignore
    }
    this.ambienceNodes = null;
  }
}

export const soundEngine = new ShadowSoundEngine();
