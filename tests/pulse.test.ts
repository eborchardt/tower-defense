import { describe, it, expect } from 'vitest';
import { createRun, WAVE_CLEAR_BONUS, type MapData, type Run, type SimEvent } from '../src/sim';

const testMap = (count = 1): MapData => ({
  id: 't', name: 'T', width: 1280, height: 720,
  path: [[0, 0], [400, 0]],
  pads: [{ x: 200, y: 40 }, { x: 1000, y: 600 }],
  waves: [{ groups: [{ enemy: 'grunt', count, interval: 0.5 }] }],
});

function runFor(run: Run, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) all.push(...run.step());
  return all;
}

describe('Building a Pulse tower', () => {
  it('building deducts the cost and occupies the pad', () => {
    const run = createRun(testMap(), 1);
    expect(run.snapshot().credits).toBe(100);
    expect(run.build(0, 'pulse')).toEqual({ ok: true });
    const s = run.snapshot();
    expect(s.credits).toBe(50);
    expect(s.pads[0].towerId).not.toBeNull();
    expect(s.towers).toHaveLength(1);
    expect(s.towers[0]).toMatchObject({ type: 'pulse', padIndex: 0, tier: 1, targeting: 'first' });
  });

  it('rejects building on an occupied pad without changing state', () => {
    const run = createRun(testMap(), 1);
    run.build(0, 'pulse');
    const before = run.snapshot();
    expect(run.build(0, 'pulse')).toEqual({ ok: false, reason: 'pad-occupied' });
    expect(run.snapshot()).toEqual(before);
  });

  it('rejects building without enough credits without changing state', () => {
    const third = createRun({ ...testMap(), pads: [...testMap().pads, { x: 5, y: 5 }] }, 1);
    third.build(0, 'pulse');
    third.build(1, 'pulse');
    const b = third.snapshot();
    expect(b.credits).toBe(0);
    expect(third.build(2, 'pulse')).toEqual({ ok: false, reason: 'not-enough-credits' });
    expect(third.snapshot()).toEqual(b);
  });

  it('rejects an unknown pad', () => {
    const run = createRun(testMap(), 1);
    expect(run.build(9, 'pulse')).toEqual({ ok: false, reason: 'no-such-pad' });
  });
});

describe('Defeats', () => {
  it('a Pulse defeats a Grunt in range, awarding bounty and score', () => {
    const run = createRun(testMap(), 1);
    run.build(0, 'pulse');
    run.startWave();
    const events = runFor(run, 60 * 6);
    const defeat = events.find((e) => e.type === 'defeat');
    expect(defeat).toMatchObject({ type: 'defeat', enemy: 'grunt', credits: 5 });
    expect(events.some((e) => e.type === 'shot')).toBe(true);
    expect(events.some((e) => e.type === 'leak')).toBe(false);
    const s = run.snapshot();
    expect(s.enemies).toHaveLength(0);
    expect(s.credits).toBe(100 - 50 + 5 + WAVE_CLEAR_BONUS);
    expect(s.score).toBe(10);
  });

  it('score is never spent', () => {
    const run = createRun({ ...testMap(), pads: [...testMap().pads, { x: 210, y: -40 }], waves: [...testMap().waves, ...testMap().waves] }, 1);
    run.build(0, 'pulse');
    run.startWave();
    runFor(run, 60 * 6);
    expect(run.snapshot().score).toBe(10);
    run.build(2, 'pulse');
    expect(run.snapshot().score).toBe(10);
    expect(run.snapshot().credits).toBe(100 - 50 + 5 + WAVE_CLEAR_BONUS - 50);
  });

  it('targets the First enemy (furthest progress) in range', () => {
    const run = createRun(testMap(2), 1);
    run.build(0, 'pulse');
    run.startWave();
    const events = runFor(run, 60 * 6);
    const firstShot = events.find((e) => e.type === 'shot');
    expect(firstShot).toMatchObject({ enemyId: 1 });
  });

  it('a tower out of range never fires', () => {
    const run = createRun(testMap(), 1);
    run.build(1, 'pulse');
    run.startWave();
    const events = runFor(run, 60 * 8);
    expect(events.some((e) => e.type === 'shot')).toBe(false);
    expect(events.some((e) => e.type === 'leak')).toBe(true);
  });
});
