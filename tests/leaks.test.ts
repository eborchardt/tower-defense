import { describe, it, expect } from 'vitest';
import { createRun, type MapData, type Run, type SimEvent } from '../src/sim';

const testMap = (count: number): MapData => ({
  id: 't', name: 'T', width: 1280, height: 720,
  path: [[0, 0], [100, 0]],
  pads: [],
  waves: [{ groups: [{ enemy: 'grunt', count, interval: 0.5 }] }],
});

function runUntil(run: Run, done: (e: SimEvent[]) => boolean, max = 60 * 120) {
  const all: SimEvent[] = [];
  for (let i = 0; i < max; i++) {
    const ev = run.step();
    all.push(...ev);
    if (done(ev)) break;
  }
  return all;
}

describe('Grunts and leaks', () => {
  it('start-wave spawns the scripted Grunts', () => {
    const run = createRun(testMap(3), 1);
    expect(run.startWave()).toEqual({ ok: true });
    expect(run.snapshot().wave).toBe(1);
    const events = runUntil(run, () => false, 60 * 1.2);
    expect(events.filter((e) => e.type === 'enemySpawned')).toHaveLength(3);
    expect(run.snapshot().enemies.every((e) => e.type === 'grunt')).toBe(true);
  });

  it('cannot start a wave beyond the last', () => {
    const run = createRun(testMap(1), 1);
    run.startWave();
    expect(run.startWave().ok).toBe(false);
  });

  it('a leak costs 1 life and emits a leak event', () => {
    const run = createRun(testMap(1), 1);
    run.startWave();
    const events = runUntil(run, (ev) => ev.some((e) => e.type === 'leak'));
    expect(events.filter((e) => e.type === 'leak')).toHaveLength(1);
    expect(run.snapshot().lives).toBe(19);
    expect(run.snapshot().enemies).toHaveLength(0);
  });

  it('the run is lost at 0 lives and emits runLost', () => {
    const run = createRun(testMap(25), 1);
    run.startWave();
    const events = runUntil(run, (ev) => ev.some((e) => e.type === 'runLost'));
    expect(events.filter((e) => e.type === 'leak')).toHaveLength(20);
    expect(events.filter((e) => e.type === 'runLost')).toHaveLength(1);
    const s = run.snapshot();
    expect(s.lives).toBe(0);
    expect(s.status).toBe('lost');
    expect(run.startWave().ok).toBe(false);
  });
});
