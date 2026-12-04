import { describe, expect, it } from 'vitest';import { cuesFor } from '../src/game/cues';
import type { SimEvent } from '../src/sim';
import { effectiveVolumes, toggleMute } from '../src/game/volume';

describe('effective volumes', () => {
  const s = { sfxVolume: 0.7, musicVolume: 0.4, screenShake: true, reducedMotion: false, muted: false };
  it('are the saved volumes when not muted', () => {
    expect(effectiveVolumes(s)).toEqual({ sfxVolume: 0.7, musicVolume: 0.4 });
  });
  it('are zero while muted', () => {
    expect(effectiveVolumes({ ...s, muted: true })).toEqual({ sfxVolume: 0, musicVolume: 0 });
  });
  it('muting and unmuting leave both saved volumes unchanged', () => {
    const muted = toggleMute(s);
    expect(muted).toMatchObject({ muted: true, sfxVolume: 0.7, musicVolume: 0.4 });
    expect(toggleMute(muted)).toEqual(s);
    expect(effectiveVolumes(toggleMute(muted))).toEqual({ sfxVolume: 0.7, musicVolume: 0.4 });
  });
});

const shot = (towerId: number): SimEvent => ({ type: 'shot', towerId, tower: 'pulse', enemyId: 1, damage: 4, from: { x: 0, y: 0 }, to: { x: 1, y: 1 } });

describe('sound cues from Simulation events', () => {
  it('maps events to cues, one cue of each kind per step', () => {
    const events: SimEvent[] = [
      shot(1),
      shot(2),
      { type: 'defeat', enemyId: 1, enemy: 'grunt', credits: 5, score: 10, x: 0, y: 0 },
      { type: 'leak', enemyId: 2, enemy: 'grunt', livesLost: 1, lives: 19 },
      { type: 'enemySpawned', enemyId: 3, enemy: 'grunt', wave: 1 },
    ];
    expect(cuesFor(events)).toEqual(['fire:pulse', 'hit', 'defeat', 'leak']);
  });
  it('maps run end and wave clear', () => {
    expect(cuesFor([{ type: 'waveCleared', wave: 1, credits: 25, stats: { enemies: 1, defeats: 1, leaks: 0, livesLost: 0, damage: 13, bounty: 5, score: 10, credits: 30, towerSecondsDisrupted: 0 } }, { type: 'runWon', lives: 20, stars: 3 }])).toEqual(['waveCleared', 'runWon']);
    expect(cuesFor([{ type: 'runLost' }])).toEqual(['runLost']);
  });
  it('maps a Jammer pulse and a Boss stomp to their own sounds', () => {
    const hit = (enemy: string, ability: string) => ({ type: 'disrupt', enemyId: 1, enemy, ability, x: 0, y: 0, radius: 90, towerIds: [] }) as SimEvent;
    expect(cuesFor([hit('jammer', 'pulse'), hit('boss', 'stomp')])).toEqual(['pulse', 'stomp']);
  });
});
