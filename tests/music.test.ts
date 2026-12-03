import { describe, expect, it } from 'vitest';
import { BAR_SECONDS, BEATS_PER_BAR, composeBar, dueBars, isDrum } from '../src/game/music';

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
    const fMajor = [5, 7, 9, 10, 0, 2, 4];
    for (let b = 0; b < 32; b++)
      for (const n of composeBar(b, 7, 'wave')) if (n.pitch !== undefined) expect(fMajor).toContain(((n.pitch % 12) + 12) % 12);
  });
  it('starts every note inside its bar and ends it by the next bar', () => {
    for (let b = 0; b < 32; b++)
      for (const n of [...composeBar(b, 3, 'wave'), ...composeBar(b, 3, 'calm')]) {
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
    const offs = composeBar(0, 1, 'wave').filter((n) => n.instrument === 'hat' && n.start % 1 !== 0);
    expect(offs.length).toBeGreaterThan(0);
    for (const h of offs) expect(h.start % 1).toBeCloseTo(0.6);
  });
});

describe('bar scheduler', () => {
  it('composes a bar only once its line is within the lookahead', () => {
    expect(dueBars({ bar: 4, nextBarAt: 10 }, 9, 0.4)).toEqual({ bars: [], next: { bar: 4, nextBarAt: 10 } });
  });
  it('a wave started before an unscheduled bar line gets drums that bar', () => {
    let s = { bar: 0, nextBarAt: 10 };
    s = dueBars(s, 9.5, 0.4).next; // calm, bar not yet due
    const { bars } = dueBars(s, 9.7, 0.4); // wave started now; bar 0 becomes due
    expect(bars).toEqual([{ bar: 0, at: 10 }]);
  });
  it('skips missed bars instead of catching up', () => {
    const { bars, next } = dueBars({ bar: 0, nextBarAt: 1 }, 100, 0.4);
    expect(bars.length).toBe(1);
    expect(bars[0].at).toBeGreaterThanOrEqual(100);
    expect(next.nextBarAt).toBeCloseTo(bars[0].at + BAR_SECONDS);
  });
});
