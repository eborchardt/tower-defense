// The volume rule: mute applies on top of the saved volumes, so unmuting restores them exactly.
// Pure (no WebAudio), so it is tested.
import type { Settings } from './save';

export type Volumes = Pick<Settings, 'sfxVolume' | 'musicVolume'>;

/** The volumes the audio engine plays at: zero while muted, the saved volumes otherwise. */
export function effectiveVolumes(s: Settings): Volumes {
  return s.muted ? { sfxVolume: 0, musicVolume: 0 } : { sfxVolume: s.sfxVolume, musicVolume: s.musicVolume };
}

/** The same settings with mute flipped; the volumes are untouched. */
export const toggleMute = (s: Settings): Settings => ({ ...s, muted: !s.muted });

/** What a screen with a mute button needs: the live mute state and a way to flip it. */
export interface MuteControl {
  muted(): boolean;
  toggle(): void;
}
