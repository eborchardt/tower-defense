import { describe, expect, it } from 'vitest';
import { cuesFor } from '../src/game/cues';
import type { SimEvent } from '../src/sim';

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
    expect(cuesFor([{ type: 'waveCleared', wave: 1, credits: 25, stats: { enemies: 1, defeats: 1, leaks: 0, livesLost: 0, damage: 13, bounty: 5, score: 10, credits: 30 } }, { type: 'runWon', lives: 20, stars: 3 }])).toEqual(['waveCleared', 'runWon']);
    expect(cuesFor([{ type: 'runLost' }])).toEqual(['runLost']);
  });
});
