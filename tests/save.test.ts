import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, recordStars, saveSettings } from '../src/game/save';

describe('mute setting', () => {
  const store = new Map<string, string>();
  const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', ls);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('defaults to unmuted', () => {
    expect(loadSettings().muted).toBe(false);
  });
  it('a save without muted loads as unmuted, keeping the other settings', () => {
    store.set('td.settings', JSON.stringify({ sfxVolume: 0.3, musicVolume: 0.2, screenShake: false, reducedMotion: true }));
    expect(loadSettings()).toEqual({ sfxVolume: 0.3, musicVolume: 0.2, screenShake: false, reducedMotion: true, muted: false });
  });
  it('mute survives a save and load', () => {
    saveSettings({ ...DEFAULT_SETTINGS, muted: true });
    expect(loadSettings().muted).toBe(true);
  });
  it('a non-boolean muted loads as unmuted', () => {
    store.set('td.settings', JSON.stringify({ muted: 'yes' }));
    expect(loadSettings().muted).toBe(false);
  });
});

describe('best stars per map', () => {
  it('keeps the best stars and never lowers them', () => {
    let best = recordStars({}, 'map1', 2);
    expect(best).toEqual({ map1: 2 });
    best = recordStars(best, 'map1', 1);
    expect(best).toEqual({ map1: 2 });
    best = recordStars(best, 'map1', 3);
    expect(best).toEqual({ map1: 3 });
    expect(recordStars(best, 'map2', 0)).toEqual({ map1: 3, map2: 0 });
  });
});
