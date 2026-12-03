import { describe, it, expect } from 'vitest';
import { createRun, type MapData, type Run, type SimEvent } from '../src/sim';
import { map1 } from '../src/maps';

const testMap = (waves = 2): MapData => ({
  id: 't', name: 'T', width: 1280, height: 720,
  path: [[0, 0], [400, 0]],
  pads: [{ x: 200, y: 40 }],
  waves: Array.from({ length: waves }, () => ({ groups: [{ enemy: 'grunt' as const, count: 2, interval: 0.5 }] })),
});

function runFor(run: Run, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) all.push(...run.step());
  return all;
}

describe('Wave lifecycle events', () => {
  it('emits waveStarted on the step after startWave, before its first spawn', () => {
    const run = createRun(testMap(), 1);
    run.startWave();
    const events = run.step();
    expect(events[0]).toEqual({ type: 'waveStarted', wave: 1 });
    expect(runFor(run, 600).filter((e) => e.type === 'waveStarted')).toEqual([]);
  });

  it('emits waveFinishedSpawning once, after the last spawn of that wave', () => {
    const run = createRun(testMap(), 1);
    run.startWave();
    const all = runFor(run, 120);
    const finished = all.filter((e) => e.type === 'waveFinishedSpawning');
    expect(finished).toEqual([{ type: 'waveFinishedSpawning', wave: 1 }]);
    const spawns = all.map((e, i) => (e.type === 'enemySpawned' ? i : -1)).filter((i) => i >= 0);
    expect(spawns).toHaveLength(2);
    expect(all.indexOf(finished[0])).toBe(spawns[1] + 1);
    expect(run.startWave()).toEqual({ ok: true });
  });
});

describe('Targeting commands after the run ends', () => {
  it('setTargeting and cycleTargeting reject with run-over and change nothing', () => {
    const run = createRun({ ...testMap(1), startingCredits: 50 }, 1);
    run.build(0, 'pulse');
    const id = run.snapshot().towers[0].id;
    run.startWave();
    runFor(run, 1200);
    expect(run.snapshot().status).not.toBe('playing');
    expect(run.setTargeting(id, 'last')).toEqual({ ok: false, reason: 'run-over' });
    expect(run.cycleTargeting(id)).toEqual({ ok: false, reason: 'run-over' });
    expect(run.snapshot().towers[0].targeting).toBe('first');
  });
});

describe('The seed', () => {
  function enemyTrace(seed: number) {
    const run = createRun(map1, seed);
    run.startWave();
    runFor(run, 600);
    return run.snapshot().enemies.map((e) => e.progress);
  }
  it('same seed gives the same run; different seeds give different runs', () => {
    expect(enemyTrace(7)).toEqual(enemyTrace(7));
    const traces = [1, 2, 3, 4, 5].map((s) => JSON.stringify(enemyTrace(s)));
    expect(new Set(traces).size).toBeGreaterThan(1);
  });
});
