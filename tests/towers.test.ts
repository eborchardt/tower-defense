import { describe, it, expect } from 'vitest';
import { createRun, type EnemyType, type MapData, type Run, type SimEvent, type TowerType } from '../src/sim';

// A straight path along y=0; pad 0 sits beside x=200. A trailing wave keeps the run from ending early.
const mapWith = (enemy: EnemyType, count: number, interval = 0.1): MapData => ({
  id: 't', name: 'T', width: 1280, height: 720,
  path: [[0, 0], [600, 0]],
  pads: [{ x: 200, y: 40 }],
  waves: [{ groups: [{ enemy, count, interval }] }, { groups: [{ enemy: 'grunt', count: 1, interval: 1 }] }],
});

function setup(tower: TowerType, map: MapData): Run {
  const run = createRun(map, 1);
  expect(run.build(0, tower)).toEqual({ ok: true });
  run.startWave();
  return run;
}

/** Steps until a step produces events matching pred; returns that step's events. */
function untilStep(run: Run, pred: (e: SimEvent) => boolean, max = 600): SimEvent[] {
  for (let i = 0; i < max; i++) {
    const ev = run.step();
    if (ev.some(pred)) return ev;
  }
  throw new Error('never happened');
}

const shotsOf = (ev: SimEvent[], tower: TowerType) =>
  ev.filter((e): e is Extract<SimEvent, { type: 'shot' }> => e.type === 'shot' && e.tower === tower);

describe('Arc tower', () => {
  it('one bolt chains to at most 3 distinct targets', () => {
    const run = setup('arc', mapWith('tank', 5));
    let max = 0;
    for (let i = 0; i < 400; i++) {
      const hits = new Set(shotsOf(run.step(), 'arc').map((s) => s.enemyId));
      max = Math.max(max, hits.size);
    }
    expect(max).toBe(3);
  });
});

describe('Frost tower', () => {
  it('slows enemies in its area', () => {
    const plain = createRun(mapWith('tank', 1), 1);
    plain.startWave();
    const frosted = setup('frost', mapWith('tank', 1));
    for (let i = 0; i < 240; i++) {
      plain.step();
      frosted.step();
    }
    const a = plain.snapshot().enemies[0].progress;
    const b = frosted.snapshot().enemies[0].progress;
    expect(b).toBeLessThan(a - 20);
    expect(frosted.snapshot().enemies[0].slowed).toBe(true);
    expect(plain.snapshot().enemies[0].slowed).toBe(false);
  });
});

describe('Mortar tower', () => {
  it('never targets a Flyer', () => {
    const run = setup('mortar', mapWith('flyer', 3));
    const ev: SimEvent[] = [];
    for (let i = 0; i < 600; i++) ev.push(...run.step());
    expect(shotsOf(ev, 'mortar')).toHaveLength(0);
    expect(ev.filter((e) => e.type === 'leak')).toHaveLength(3);
  });

  it('splashes nearby ground enemies but never a Flyer in the blast', () => {
    const map: MapData = {
      ...mapWith('tank', 3),
      waves: [
        { groups: [{ enemy: 'tank', count: 3, interval: 0.15 }, { enemy: 'flyer', count: 3, interval: 0.1, delay: 0.25 }] },
        { groups: [{ enemy: 'grunt', count: 1, interval: 1 }] },
      ],
    };
    const run = setup('mortar', map);
    const before = () => new Map(run.snapshot().enemies.map((e) => [e.id, e]));
    let hitGround = 0;
    for (let i = 0; i < 600; i++) {
      const prev = before();
      const ev = run.step();
      const shots = shotsOf(ev, 'mortar');
      if (!shots.length) continue;
      for (const s of shots) expect(prev.get(s.enemyId)?.type).not.toBe('flyer');
      hitGround = Math.max(hitGround, new Set(shots.map((s) => s.enemyId)).size);
      for (const e of run.snapshot().enemies) {
        if (e.type === 'flyer') expect(e.health).toBe(e.maxHealth);
      }
    }
    expect(hitGround).toBeGreaterThan(1);
  });
});

describe('Lance tower', () => {
  it('ignores armor', () => {
    const run = setup('lance', mapWith('boss', 1));
    const ev = untilStep(run, (e) => e.type === 'shot');
    const shot = shotsOf(ev, 'lance')[0];
    expect(shot.damage).toBe(30);
  });

  it('reaches further than a Pulse', () => {
    const run = createRun(mapWith('grunt', 1), 1);
    run.build(0, 'lance');
    expect(run.snapshot().towers[0].range).toBeGreaterThan(200);
  });
});
