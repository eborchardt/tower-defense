import { describe, expect, it } from 'vitest';
import { createRun, ENEMY_STATS, STEP_HZ, type EnemyType, type MapData, type Run, type SimEvent, type TowerType } from '../src/sim';

// Disruption (issue #43): Jammer pulses and the Boss stomp stop towers attacking for a while.
const JAM = ENEMY_STATS.jammer.ability!;
const steps = (s: number) => Math.round(s * STEP_HZ);
/** Where the first enemy spawned stands when its first pulse hits (unslowed). */
const pulseX = (type: EnemyType) => ENEMY_STATS[type].speed * ENEMY_STATS[type].ability!.period;

type Group = { enemy: EnemyType; count: number; interval: number; delay?: number };
/** A long straight path; pads at the given x positions, 40 px below the path. */
function testMap(groups: Group[], padXs: number[]): MapData {
  return {
    id: 't', name: 'T', width: 4000, height: 720, startingCredits: 10_000,
    path: [[0, 0], [4000, 0]],
    pads: padXs.map((x) => ({ x, y: 40 })),
    waves: [{ groups }],
  };
}

interface Logged { step: number; event: SimEvent }
function play(run: Run, n: number, log: Logged[] = []): Logged[] {
  for (let i = 0; i < n; i++) { const step = run.snapshot().step; for (const event of run.step()) log.push({ step, event }); }
  return log;
}
const ofType = <T extends SimEvent['type']>(log: Logged[], type: T) =>
  log.filter((l) => l.event.type === type) as { step: number; event: Extract<SimEvent, { type: T }> }[];

/** Starts the wave and plays until the first disruptWarning, then builds the towers (so they cannot shoot early). */
function untilWarning(map: MapData, seed: number, towers: TowerType[]): { run: Run; log: Logged[] } {
  const run = createRun(map, seed);
  run.startWave();
  const log: Logged[] = [];
  while (!ofType(log, 'disruptWarning').length) play(run, 1, log);
  towers.forEach((t, i) => expect(run.build(i, t).ok).toBe(true));
  return { run, log };
}
const jammer = (count = 1, interval = 1): Group => ({ enemy: 'jammer', count, interval });

describe('Jammer pulse', () => {
  it('warns, then pulses a period after spawn, disrupting a tower in radius', () => {
    const { run, log } = untilWarning(testMap([jammer()], [pulseX('jammer')]), 1, ['lance']);
    play(run, steps(JAM.warning) + 5, log);
    const spawn = ofType(log, 'enemySpawned')[0].step;
    const warn = ofType(log, 'disruptWarning');
    const pulse = ofType(log, 'disrupt');
    expect(pulse.map((p) => p.step)).toEqual([spawn + steps(JAM.period)]);
    expect(warn.map((w) => w.step)).toEqual([spawn + steps(JAM.period) - steps(JAM.warning)]);
    expect(warn[0].event).toMatchObject({ enemy: 'jammer', ability: 'pulse', radius: JAM.radius });
    expect(pulse[0].event).toMatchObject({ enemy: 'jammer', ability: 'pulse', radius: JAM.radius, towerIds: [1] });
    const tower = run.snapshot().towers[0];
    expect(tower.disruptedSecondsLeft).toBeCloseTo((steps(JAM.duration) - (run.snapshot().step - pulse[0].step)) / STEP_HZ, 5);
    expect(tower.disruptedSecondsTotal).toBe(JAM.duration);
  });

  it('a disrupted tower does not fire for the duration, then resumes; a tower outside keeps firing', () => {
    const x = pulseX('jammer');
    const map = testMap([jammer(), { enemy: 'grunt', count: 80, interval: 0.25 }], [x, x + JAM.radius + 40]);
    const { run, log } = untilWarning(map, 1, ['pulse', 'pulse']);
    play(run, steps(JAM.warning + JAM.duration) + 120, log);
    const p = ofType(log, 'disrupt')[0];
    expect(p.event.towerIds).toEqual([1]);
    const shots = (id: number, from: number, to: number) =>
      ofType(log, 'shot').filter((s) => s.event.towerId === id && s.step >= from && s.step < to).length;
    const end = p.step + steps(JAM.duration);
    expect(shots(1, p.step, end)).toBe(0);
    expect(shots(1, end, end + 120)).toBeGreaterThan(0);
    expect(shots(2, p.step, end)).toBeGreaterThan(0);
  });

  it('overlapping pulses extend the disruption to the larger remaining time but do not stack', () => {
    const { run, log } = untilWarning(testMap([jammer(2, 0.5)], [pulseX('jammer') + 15]), 1, ['lance']);
    play(run, steps(JAM.warning + 0.6), log);
    const pulses = ofType(log, 'disrupt').filter((p) => p.event.towerIds.includes(1));
    expect(pulses.length).toBe(2);
    const sinceSecond = run.snapshot().step - pulses[1].step;
    expect(run.snapshot().towers[0].disruptedSecondsLeft).toBeCloseTo((steps(JAM.duration) - sinceSecond) / STEP_HZ, 5);
  });

  it('upgrade, retarget and sell work on a disrupted tower and keep the disruption', () => {
    const { run } = untilWarning(testMap([jammer()], [pulseX('jammer')]), 1, ['lance']);
    play(run, steps(JAM.warning) + 1);
    const disrupted = () => run.snapshot().towers[0].disruptedSecondsLeft;
    const before = disrupted();
    expect(before).toBeGreaterThan(0);
    expect(run.upgrade(1)).toEqual({ ok: true });
    expect(run.upgrade(1, 'rail')).toEqual({ ok: true });
    expect(run.cycleTargeting(1)).toEqual({ ok: true });
    expect(run.setTargeting(1, 'strongest')).toEqual({ ok: true });
    expect(disrupted()).toBe(before);
    expect(run.sell(1)).toEqual({ ok: true });
  });

  it('WaveStats reports the tower-seconds disrupted', () => {
    const x = pulseX('jammer');
    const { run, log } = untilWarning(testMap([jammer()], [x - 20, x + 20]), 1, ['pulse', 'pulse']);
    play(run, 60 * 120, log);
    expect(ofType(log, 'disrupt')[0].event.towerIds).toEqual([1, 2]);
    const cleared = ofType(log, 'waveCleared')[0];
    expect(cleared.event.stats.towerSecondsDisrupted).toBeGreaterThanOrEqual(2 * JAM.duration - 1e-9);
  });

  it('a tower outside the radius is not disrupted', () => {
    const { run, log } = untilWarning(testMap([jammer()], [pulseX('jammer') + JAM.radius + 10]), 1, ['frost']);
    play(run, steps(JAM.warning) + 1, log);
    expect(ofType(log, 'disrupt')[0].event.towerIds).toEqual([]);
    expect(run.snapshot().towers[0].disruptedSecondsLeft).toBe(0);
  });

  it('same-seed runs with Jammers replay identically', () => {
    const make = () => {
      const run = createRun(testMap([jammer(5, 1.3), { enemy: 'grunt', count: 20, interval: 0.4 }], [200, 400, 600, 900]), 7);
      for (let i = 0; i < 4; i++) run.build(i, 'pulse');
      run.startWave();
      return JSON.stringify(play(run, 60 * 40));
    };
    expect(make()).toBe(make());
  });
});

describe('Boss stomp', () => {
  it('the Boss stomps with its own period, warning and radius', () => {
    const stomp = ENEMY_STATS.boss.ability!;
    const x = pulseX('boss');
    const { run, log } = untilWarning(testMap([{ enemy: 'boss', count: 1, interval: 1 }], [x + stomp.radius - 50, x + stomp.radius + 30]), 1, ['frost', 'frost']);
    play(run, steps(stomp.warning) + 1, log);
    const p = ofType(log, 'disrupt');
    expect(p).toHaveLength(1);
    expect(p[0].event).toMatchObject({ enemy: 'boss', ability: 'stomp', radius: stomp.radius, towerIds: [1] });
    expect(ofType(log, 'disruptWarning')[0].step).toBe(p[0].step - steps(stomp.warning));
    expect(run.snapshot().towers[0].disruptedSecondsTotal).toBe(stomp.duration);
  });
});

describe('Disruption review cases', () => {
  it('specialize works on a disrupted tower and keeps the disruption', () => {
    const { run } = untilWarning(testMap([jammer()], [pulseX('jammer')]), 1, ['lance']);
    play(run, steps(JAM.warning) + 1);
    expect(run.upgrade(1)).toEqual({ ok: true });
    const before = run.snapshot().towers[0].disruptedSecondsLeft;
    expect(before).toBeGreaterThan(0);
    expect(run.upgrade(1, 'rail')).toEqual({ ok: true });
    expect(run.snapshot().towers[0]).toMatchObject({ specialization: 'rail', disruptedSecondsLeft: before });
  });

  /** Ability events for enemy 1 logged after it was defeated or leaked. */
  const afterGone = (log: Logged[], gone: 'defeat' | 'leak') => {
    const i = log.findIndex((l) => l.event.type === gone && l.event.enemyId === 1);
    expect(i).toBeGreaterThanOrEqual(0);
    return log.slice(i).filter((l) => l.event.type === 'disrupt' || l.event.type === 'disruptWarning');
  };

  it('a leaked Jammer never pulses again, even on the step it would have pulsed', () => {
    const map = testMap([jammer()], []);
    map.path = [[0, 0], [pulseX('jammer'), 0]];
    const run = createRun(map, 1);
    run.startWave();
    expect(afterGone(play(run, 60 * 10), 'leak')).toEqual([]);
  });

  it('a defeated Jammer never pulses again', () => {
    const run = createRun(testMap([jammer()], [60, 120, 180, 240]), 1);
    for (let i = 0; i < 4; i++) run.build(i, 'lance');
    run.startWave();
    expect(afterGone(play(run, 60 * 20), 'defeat')).toEqual([]);
  });

  it('a Frost tower in range of the path but outside the pulse radius slows the Jammer', () => {
    const map = testMap([jammer()], []);
    map.pads = [{ x: 600, y: JAM.radius + 5 }];
    const run = createRun(map, 1);
    run.build(0, 'frost');
    run.startWave();
    const log = play(run, 60 * 20);
    expect(ofType(log, 'disrupt').every((p) => p.event.towerIds.length === 0)).toBe(true);
    expect(ofType(log, 'shot').some((s) => s.event.tower === 'frost' && s.event.enemyId === 1)).toBe(true);
  });
});
