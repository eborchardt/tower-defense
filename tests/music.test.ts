import { describe, expect, it } from 'vitest';
import { BEATS_PER_BAR, KEY_PITCH_CLASSES, SWING, composeBar, isDrum } from '../src/game/music';

describe('composer', () => {
  it('gives the same notes for the same seed and bar', () => {
    expect(composeBar(5, 42, 'wave')).toEqual(composeBar(5, 42, 'wave'));
  });
  it('has no drums in calm bars, and drums in wave bars', () => {
    for (let b = 0; b < 16; b++) {
      expect(composeBar(b, 1, 'calm').some((n) => isDrum(n.instrument))).toBe(false);
      expect(composeBar(b, 1, 'wave').some((n) => isDrum(n.instrument))).toBe(true);
    }
  });
  it('keeps every pitched note in key (F major)', () => {
    expect([...KEY_PITCH_CLASSES].sort((a, b) => a - b)).toEqual([0, 2, 4, 5, 7, 9, 10]);
    for (let b = 0; b < 32; b++)
      for (const n of composeBar(b, 7, 'wave')) if (!isDrum(n.instrument)) expect(KEY_PITCH_CLASSES).toContain(((n.pitch % 12) + 12) % 12);
  });
  it('starts every note inside its bar and ends it by the next bar', () => {
    for (let b = 0; b < 32; b++)
      for (const n of composeBar(b, 3, 'wave')) {
        expect(n.start).toBeGreaterThanOrEqual(0);
        expect(n.start).toBeLessThan(BEATS_PER_BAR);
        expect(n.start + n.length).toBeLessThanOrEqual(BEATS_PER_BAR + 1e-9);
      }
  });
  it('varies over 32 bars', () => {
    const bars = new Set(Array.from({ length: 32 }, (_, b) => JSON.stringify(composeBar(b, 9, 'wave'))));
    expect(bars.size).toBeGreaterThan(8);
  });
  it('swings off-beat hats late by about 60%', () => {
    expect(SWING).toBeCloseTo(0.6);
    const offs = composeBar(0, 1, 'wave').filter((n) => n.instrument === 'hat' && n.start % 1 !== 0);
    expect(offs.length).toBeGreaterThan(0);
    for (const h of offs) expect(h.start % 1).toBeCloseTo(0.6);
  });
});
