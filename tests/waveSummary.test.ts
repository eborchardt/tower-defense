import { describe, it, expect } from 'vitest';
import { createRun, ENEMY_STATS, TOWER_STATS, WAVE_CLEAR_BONUS, type MapData, type Run, type SimEvent, type WaveData } from '../src/sim';

const grunts = (count: number, interval = 0.5): WaveData => ({ groups: [{ enemy: 'grunt', count, interval }] });
const mapWith = (waves: WaveData[], pathLen = 100, pads: Array<{ x: number; y: number }> = []): MapData => ({
  id: 't', name: 'T', width: 1280, height: 720,
  path: [[0, 0], [pathLen, 0]], pads, waves, startingCredits: 1000,
});

function runUntil(run: Run, done: (e: SimEvent[]) => boolean, max = 60 * 300) {
  const all: SimEvent[] = [];
  for (let i = 0; i < max; i++) {
    const ev = run.step();
    all.push(...ev);
    if (done(ev)) break;
  }
  return all;
}
const cleared = (events: SimEvent[], wave: number) =>
  events.find((e): e is Extract<SimEvent, { type: 'waveCleared' }> => e.type === 'waveCleared' && e.wave === wave);

describe('Wave summary rows', () => {
  it('reports tower-seconds disrupted', async () => {
    const { summaryRows } = await import('../src/game/summary');
    const rows = summaryRows({ enemies: 2, defeats: 2, leaks: 0, livesLost: 0, damage: 50, bounty: 10, score: 20, credits: 40, towerSecondsDisrupted: 7.5 });
    expect(rows).toContainEqual(['Tower-seconds disrupted', '7.5']);
  });
});

describe('Wave summary', () => {
  it('a wave where every enemy leaks reports the leaks and lives lost', () => {
    const run = createRun(mapWith([grunts(3), grunts(1)]), 1);
    run.startWave();
    const events = runUntil(run, (ev) => ev.some((e) => e.type === 'waveCleared'));
    expect(cleared(events, 1)?.stats).toEqual({
      enemies: 3, defeats: 0, leaks: 3, livesLost: 3, bounty: 0, damage: 0, score: 0,
      credits: WAVE_CLEAR_BONUS, towerSecondsDisrupted: 0,
    });
  });

  it('a wave the towers fully defeat reports defeats, bounty, score and damage', () => {
    // A long path with a Pulse beside its start: every Grunt is defeated well before the exit.
    const run = createRun(mapWith([grunts(2, 2), grunts(1)], 4000, [{ x: 60, y: 40 }]), 1);
    expect(run.build(0, 'pulse').ok).toBe(true);
    run.startWave();
    const events = runUntil(run, (ev) => ev.some((e) => e.type === 'waveCleared'));
    const g = ENEMY_STATS.grunt;
    const damage = events.filter((e) => e.type === 'shot').reduce((sum, e) => sum + (e.type === 'shot' ? e.damage : 0), 0);
    expect(cleared(events, 1)?.stats).toEqual({
      enemies: 2, defeats: 2, leaks: 0, livesLost: 0,
      bounty: 2 * g.bounty, score: 2 * g.score, damage,
      credits: 2 * g.bounty + WAVE_CLEAR_BONUS, towerSecondsDisrupted: 0,
    });
    expect(damage).toBeGreaterThanOrEqual(2 * g.health);
    expect(TOWER_STATS.pulse.damage).toBeGreaterThan(0);
  });

  it('overlapping waves keep their stats apart', () => {
    const run = createRun(mapWith([grunts(2, 0.2), grunts(1), grunts(1)], 400), 1);
    run.startWave();
    runUntil(run, (ev) => ev.some((e) => e.type === 'waveFinishedSpawning'));
    expect(run.startWave().ok).toBe(true); // early call while wave 1 is still on the path
    const events = runUntil(run, (ev) => ev.some((e) => e.type === 'waveCleared' && e.wave === 2));
    expect(cleared(events, 1)?.stats.enemies).toBe(2);
    expect(cleared(events, 1)?.stats.leaks).toBe(2);
    expect(cleared(events, 2)?.stats.enemies).toBe(1);
    expect(cleared(events, 2)?.stats.leaks).toBe(1);
  });
});

describe('canStartWave', () => {
  it('is true before the first wave, false while spawning, true again once spawning finishes', () => {
    const run = createRun(mapWith([grunts(3), grunts(1)], 2000), 1);
    expect(run.snapshot().canStartWave).toBe(true);
    run.startWave();
    run.step();
    expect(run.snapshot().canStartWave).toBe(false);
    runUntil(run, (ev) => ev.some((e) => e.type === 'waveFinishedSpawning'));
    expect(run.snapshot().canStartWave).toBe(true);
  });

  it('is false once every wave has been started', () => {
    const run = createRun(mapWith([grunts(1)], 2000), 1);
    run.startWave();
    runUntil(run, (ev) => ev.some((e) => e.type === 'waveFinishedSpawning'));
    expect(run.snapshot().canStartWave).toBe(false);
  });

  it('matches what startWave accepts', () => {
    const run = createRun(mapWith([grunts(2), grunts(2), grunts(1)], 600), 7);
    for (let i = 0; i < 60 * 30; i++) {
      const can = run.snapshot().canStartWave;
      if (i % 17 === 0) expect(run.startWave().ok).toBe(can);
      run.step();
    }
  });

  it('is false after the run is over', () => {
    const run = createRun(mapWith([grunts(25, 0.05), grunts(1)], 50), 1);
    run.startWave();
    runUntil(run, (ev) => ev.some((e) => e.type === 'runLost'));
    expect(run.snapshot().canStartWave).toBe(false);
  });
});
