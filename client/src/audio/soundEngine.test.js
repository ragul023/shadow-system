import assert from 'node:assert/strict';
import test from 'node:test';
import { soundEngine } from './soundEngine.js';

function createAudioContext() {
  const gain = {
    gain: {
      setValueAtTime() {},
      setTargetAtTime() {},
      exponentialRampToValueAtTime() {},
    },
    connect() {},
    disconnect() {},
  };
  return {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    async resume() {
      this.state = 'running';
    },
    createGain: () => ({ ...gain, gain: { ...gain.gain } }),
    createOscillator: () => ({
      frequency: { value: 0, setValueAtTime() {} },
      connect() {},
      start() {},
      stop() {},
    }),
  };
}

test('unlock resumes a suspended audio context', async () => {
  const originalWindow = globalThis.window;
  const originalContext = soundEngine.ctx;
  globalThis.window = {};
  soundEngine.ctx = createAudioContext();

  try {
    assert.equal(await soundEngine.unlock(), true);
    assert.equal(soundEngine.ctx.state, 'running');
  } finally {
    soundEngine.ctx = originalContext;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test('enabling ambient audio starts the already-selected scene', () => {
  const originalWindow = globalThis.window;
  const originalContext = soundEngine.ctx;
  const originalSettings = soundEngine.settings;
  const originalScene = soundEngine.currentScene;
  globalThis.window = {};
  soundEngine.ctx = createAudioContext();
  soundEngine.ambienceNodes = null;
  soundEngine.currentScene = 'silent';
  soundEngine.settings = {
    audio_enabled: true,
    autoplay_audio: false,
    reduced_audio: false,
    master_volume: 0.7,
    music_volume: 0.55,
    sfx_volume: 0.8,
  };

  try {
    soundEngine.setSceneAmbience('world');
    assert.equal(soundEngine.ambienceNodes, null);
    soundEngine.updateSettings({ autoplay_audio: true });
    assert.ok(soundEngine.ambienceNodes);
  } finally {
    soundEngine.stopAmbience();
    soundEngine.ctx = originalContext;
    soundEngine.settings = originalSettings;
    soundEngine.currentScene = originalScene;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
