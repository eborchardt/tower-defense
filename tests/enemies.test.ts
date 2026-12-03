import { describe, it, expect } from 'vitest';
import { createRun, type EnemyType, type MapData, type Run, type SimEvent } from '../src/sim';

const testMap = (enemy: EnemyType, count = 1): MapData => ({
  id: 't', name: 'T', width: 1280, height: 720,
  path: [[0, 0], [400, 0]],
  pads: [{ x: 200, y: 40 }],
  waves: [{ groups: [{ enemy, count, interval: 0.5 }] }, { groups: [{ enemy: 'grunt', count: 1, interval: 1 }] }],
});

function runFor(run: Run, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) all.push(...run.step());
  return all;
}

describe('Enemy types', () => {
  it('armor reduces the damage a Tank takes from each shot', () => {
    const run = createRun(testMap('tank'), 1);
    run.build(0, 'pulse');
    run.startWave();
    const shots = runFor(run, 60 * 5).filter((e) => e.type === 'shot');
    expect(shots.length).toBeGreaterThan(0);
    // Pulse deals 4; Tank armor 2 absorbs half.
    expect(shots.every((s) => s.type === 'shot' && s.damage === 2)).toBe(true);
  });

  it('a Boss leak costs 5 lives', () => {
    const run = createRun(testMap('boss'), 1);
    run.startWave();
    const leaks = runFor(run, 60 * 20).filter((e) => e.type === 'leak');
    expect(leaks).toEqual([expect.objectContaining({ enemy: 'boss', livesLost: 5, lives: 15 })]);
    expect(run.snapshot().lives).toBe(15);
  });

  it('a Swarm spawns as a group of several enemies at once', () => {
    const run = createRun(testMap('swarm', 1), 1);
    run.startWave();
    // One scripted spawn, delivered as a tight cluster within a third of a second.
    const spawned = runFor(run, 20).filter((e) => e.type === 'enemySpawned');
    expect(spawned.length).toBe(5);
    expect(run.snapshot().enemies.every((e) => e.type === 'swarm')).toBe(true);
  });
});
