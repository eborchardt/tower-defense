import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import { createRun } from '../src/sim';

const PATH_HALF_WIDTH = 17;
const PAD_RADIUS = 22;
const ENEMIES = ['grunt', 'runner', 'tank', 'swarm', 'flyer', 'boss', 'jammer'];

describe('maps', () => {
  it('ships three distinct maps', () => {
    expect(maps).toHaveLength(3);
    expect(new Set(maps.map((m) => m.id)).size).toBe(3);
  });

  for (const map of maps) {
    describe(map.name, () => {
      it('has 20 waves, and waves 10 and 20 end with a Boss', () => {
        expect(map.waves).toHaveLength(20);
        for (const n of [10, 20]) {
          const groups = map.waves[n - 1].groups;
          expect(groups[groups.length - 1].enemy).toBe('boss');
        }
      });

      it('uses all seven enemy types', () => {
        const used = new Set(map.waves.flatMap((w) => w.groups.map((g) => g.enemy)));
        expect([...used].sort()).toEqual([...ENEMIES].sort());
      });

      it('has 12-18 pads beside the path, not overlapping it', () => {
        expect(map.pads.length).toBeGreaterThanOrEqual(12);
        expect(map.pads.length).toBeLessThanOrEqual(18);
        const run = createRun(map, 1);
        const samples: { x: number; y: number }[] = [];
        for (let d = 0; d <= run.pathLength; d += 2) samples.push(run.pointAt(d));
        for (const pad of map.pads) {
          const dist = Math.min(...samples.map((p) => Math.hypot(p.x - pad.x, p.y - pad.y)));
          expect(dist, `pad ${pad.x},${pad.y}`).toBeGreaterThan(PATH_HALF_WIDTH + PAD_RADIUS);
          expect(dist, `pad ${pad.x},${pad.y}`).toBeLessThan(120);
          expect(pad.x).toBeGreaterThan(PAD_RADIUS);
          expect(pad.x).toBeLessThan(1280 - PAD_RADIUS);
          expect(pad.y).toBeGreaterThan(PAD_RADIUS);
          expect(pad.y).toBeLessThan(720 - PAD_RADIUS);
        }
      });

      it('can be played: wave 1 starts and spawns', () => {
        const run = createRun(map, 7);
        expect(run.startWave()).toEqual({ ok: true });
        let spawned = false;
        for (let i = 0; i < 600 && !spawned; i++) spawned = run.step().some((e) => e.type === 'enemySpawned');
        expect(spawned).toBe(true);
      });
    });
  }
});
