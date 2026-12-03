import { describe, it, expect } from 'vitest';
import { createRun, starsFor, WAVE_CLEAR_BONUS, STARTING_CREDITS, type MapData, type Run, type SimEvent, type WaveData } from '../src/sim';

const grunts = (count: number, interval = 0.5): WaveData => ({ groups: [{ enemy: 'grunt', count, interval }] });
const mapWith = (waves: WaveData[], pathLen = 100): MapData => ({
  id: 't', name: 'T', width: 1280, height: 720,
  path: [[0, 0], [pathLen, 0]], pads: [], waves,
});

function stepFor(run: Run, steps: number) {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) all.push(...run.step());
  return all;
}
function runUntil(run: Run, done: (e: SimEvent[]) => boolean, max = 60 * 300) {
  const all: SimEvent[] = [];
  for (let i = 0; i < max; i++) {
    const ev = run.step();
    all.push(...ev);
    if (done(ev)) break;
  }
  return all;
}

describe('Wave flow', () => {
  it('a cleared wave pays the clear bonus', () => {
    const run = createRun(mapWith([grunts(1), grunts(1)]), 1);
    run.startWave();
    const events = runUntil(run, (ev) => ev.some((e) => e.type === 'waveCleared'));
    expect(events).toContainEqual(expect.objectContaining({ type: 'waveCleared', wave: 1, credits: WAVE_CLEAR_BONUS }));
    expect(run.snapshot().credits).toBe(STARTING_CREDITS + WAVE_CLEAR_BONUS);
  });

  it('an early call is rejected while the most recent wave is still spawning', () => {
    const run = createRun(mapWith([grunts(3), grunts(1)], 2000), 1);
    run.startWave();
    stepFor(run, 30); // 1 of 3 spawned
    const before = run.snapshot();
    expect(run.startWave()).toEqual({ ok: false, reason: 'still-spawning' });
    expect(run.snapshot()).toEqual(before);
  });

  it('an early call pays 1 credit per enemy on the path', () => {
    const run = createRun(mapWith([grunts(3), grunts(1)], 2000), 1);
    run.startWave();
    stepFor(run, 61 * 1 + 2); // all 3 spawned, none leaked
    expect(run.snapshot().enemies).toHaveLength(3);
    expect(run.startWave()).toEqual({ ok: true });
    expect(run.snapshot().credits).toBe(STARTING_CREDITS + 3);
    expect(run.snapshot().wave).toBe(2);
  });

  it('a normal start with the path empty pays nothing', () => {
    const run = createRun(mapWith([grunts(1), grunts(1)]), 1);
    run.startWave();
    runUntil(run, (ev) => ev.some((e) => e.type === 'waveCleared'));
    const credits = run.snapshot().credits;
    run.startWave();
    expect(run.snapshot().credits).toBe(credits);
  });

  it('early calls stack and overlapping waves each clear once', () => {
    const run = createRun(mapWith([grunts(2), grunts(2), grunts(2)], 400), 1);
    run.startWave();
    stepFor(run, 40);
    expect(run.startWave()).toEqual({ ok: true }); // wave 1 finished spawning
    expect(run.startWave().ok).toBe(false); // wave 2 still spawning
    stepFor(run, 40);
    expect(run.startWave()).toEqual({ ok: true });
    const events = runUntil(run, () => false, 60 * 20);
    const cleared = events.filter((e) => e.type === 'waveCleared').map((e) => (e as { wave: number }).wave);
    expect(cleared).toEqual([1, 2, 3]);
    expect(events.filter((e) => e.type === 'leak')).toHaveLength(6);
    expect(run.snapshot().lives).toBe(14);
  });
});

describe('Winning and stars', () => {
  it('clearing wave 20 with lives left wins the run and awards stars', () => {
    const map: MapData = { ...mapWith(Array.from({ length: 20 }, () => grunts(1)), 400), pads: [{ x: 200, y: 40 }], waveScalingRate: 0 }; // no Wave scaling: one Pulse holds every wave
    const run = createRun(map, 1);
    run.build(0, 'pulse');
    let events: SimEvent[] = [];
    for (let w = 1; w <= 20; w++) {
      expect(run.snapshot().status).toBe('playing');
      expect(run.startWave()).toEqual({ ok: true });
      events = runUntil(run, (ev) => ev.some((e) => e.type === 'waveCleared'));
    }
    expect(events).toContainEqual({ type: 'runWon', lives: 20, stars: 3 });
    expect(run.snapshot().status).toBe('won');
    expect(run.snapshot().stars).toBe(3);
    expect(run.startWave().ok).toBe(false);
  });

  it('wins with fewer stars after leaks', () => {
    const run = createRun(mapWith([grunts(5), grunts(1)]), 1);
    run.startWave();
    runUntil(run, (ev) => ev.some((e) => e.type === 'waveCleared'));
    expect(run.snapshot().status).toBe('playing');
    run.startWave();
    const events = runUntil(run, (ev) => ev.some((e) => e.type === 'runWon'));
    expect(events).toContainEqual({ type: 'runWon', lives: 14, stars: 2 });
  });

  it('awards 3 stars at 18-20 lives, 2 at 10-17, 1 at 1-9', () => {
    expect([20, 18, 17, 10, 9, 1].map(starsFor)).toEqual([3, 3, 2, 2, 1, 1]);
  });
});
