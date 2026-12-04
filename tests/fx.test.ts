import { describe, expect, it } from 'vitest';
import { fxFor } from '../src/game/fx';
import type { SimEvent } from '../src/sim';

const shot = { type: 'shot', towerId: 1, tower: 'pulse', enemyId: 2, damage: 4, from: { x: 0, y: 0 }, to: { x: 10, y: 20 } } as SimEvent;
const defeat = { type: 'defeat', enemyId: 2, enemy: 'grunt', credits: 5, score: 10, x: 30, y: 40 } as SimEvent;
const leak = { type: 'leak', enemyId: 3, enemy: 'grunt', livesLost: 1, lives: 19 } as SimEvent;
const on = { screenShake: true, reducedMotion: false };

describe('fxFor', () => {
  it('floats damage numbers at the hit and credit numbers at the defeat', () => {
    const nums = fxFor([shot, defeat], on).filter((f) => f.kind === 'number');
    expect(nums).toEqual([
      expect.objectContaining({ x: 10, y: 20, text: '4' }),
      expect.objectContaining({ x: 30, y: 40, text: '+5' }),
    ]);
  });
  it('bursts particles on hits and defeats, fewer with reduced motion', () => {
    const count = (o: typeof on) =>
      fxFor([shot, defeat], o).reduce((n, f) => n + (f.kind === 'burst' ? f.count : 0), 0);
    expect(count(on)).toBeGreaterThan(0);
    expect(count({ ...on, reducedMotion: true })).toBeLessThan(count(on));
  });
  it('shakes the screen on a leak only when screen shake is on', () => {
    expect(fxFor([leak], on).some((f) => f.kind === 'shake')).toBe(true);
    expect(fxFor([leak], { ...on, screenShake: false }).some((f) => f.kind === 'shake')).toBe(false);
  });
  const warn = { type: 'disruptWarning', enemyId: 4, enemy: 'jammer', ability: 'pulse', x: 5, y: 6, radius: 90, seconds: 0.5 } as SimEvent;
  const pulse = { type: 'disrupt', enemyId: 4, enemy: 'jammer', ability: 'pulse', x: 5, y: 6, radius: 90, towerIds: [1] } as SimEvent;
  const stomp = { type: 'disrupt', enemyId: 5, enemy: 'boss', ability: 'stomp', x: 7, y: 8, radius: 130, towerIds: [] } as SimEvent;
  it('grows a warning ring over the warning time, then a pulse wave or a stomp shockwave', () => {
    expect(fxFor([warn], on)).toEqual([{ kind: 'warning', x: 5, y: 6, radius: 90, seconds: 0.5 }]);
    expect(fxFor([pulse], on)).toContainEqual({ kind: 'wave', x: 5, y: 6, radius: 90, ability: 'pulse' });
    expect(fxFor([stomp], on)).toContainEqual({ kind: 'wave', x: 7, y: 8, radius: 130, ability: 'stomp' });
  });
  it('a stomp shakes the screen only when screen shake is on', () => {
    expect(fxFor([stomp], on).some((f) => f.kind === 'shake')).toBe(true);
    expect(fxFor([stomp], { ...on, screenShake: false }).some((f) => f.kind === 'shake')).toBe(false);
  });
});
