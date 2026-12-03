// Saves: best stars per map and settings live in localStorage; runs in progress are never saved.
// Every storage access is guarded so private mode / quota / corrupt data just fall back to defaults.

export type BestStars = Record<string, number>;

export interface Settings {
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  screenShake: boolean;
  reducedMotion: boolean; // tones down particles and motion
  muted: boolean; // silences all sound without changing the saved volumes
}

export const DEFAULT_SETTINGS: Settings = { sfxVolume: 0.8, musicVolume: 0.5, screenShake: true, reducedMotion: false, muted: false };

const STARS_KEY = 'td.bestStars';
const SETTINGS_KEY = 'td.settings';

/** Best stars after a run: never lowered by a worse run. */
export function recordStars(best: BestStars, mapId: string, stars: number): BestStars {
  return { ...best, [mapId]: Math.max(best[mapId] ?? 0, stars) };
}

function read(key: string): unknown {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const clamp01 = (v: unknown, d: number) => (typeof v === 'number' && isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

export function loadBestStars(): BestStars {
  const data = read(STARS_KEY);
  const out: BestStars = {};
  if (data && typeof data === 'object') {
    for (const [k, v] of Object.entries(data)) if (typeof v === 'number') out[k] = Math.min(3, Math.max(0, v | 0));
  }
  return out;
}

export function saveBestStars(best: BestStars): boolean {
  return write(STARS_KEY, best);
}

export function loadSettings(): Settings {
  const d = (read(SETTINGS_KEY) ?? {}) as Partial<Settings>;
  return {
    sfxVolume: clamp01(d.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    musicVolume: clamp01(d.musicVolume, DEFAULT_SETTINGS.musicVolume),
    screenShake: typeof d.screenShake === 'boolean' ? d.screenShake : DEFAULT_SETTINGS.screenShake,
    reducedMotion: typeof d.reducedMotion === 'boolean' ? d.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    muted: typeof d.muted === 'boolean' ? d.muted : DEFAULT_SETTINGS.muted,
  };
}

export function saveSettings(s: Settings): boolean {
  return write(SETTINGS_KEY, s);
}
