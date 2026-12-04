import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import { createRun, ENEMY_STATS, towerStats, type EnemyType, type MapData, type Run, type SimEvent } from '../src/sim';

/** 20 waves of one grunt, except `wave` which sends one `enemy`. */
function testMap(enemy: EnemyType = 'grunt', wave = 1): MapData {
  return {
    id: 't', name: 'T', width: 1280, height: 720, startingCredits: 1000,
    path: [[0, 0], [3000, 0]],
    pads: [{ x: 60, y: 40 }],
    waves: Array.from({ length: 20 }, (_, i) => ({ groups: [{ enemy: i + 1 === wave ? enemy : 'grunt', count: 1, interval: 1 }] })),
  };
}

/** Calls waves early, one after another, until `wave` has spawned; returns that wave's enemy id. */
function spawnThrough(run: Run, wave: number): number {
  for (;;) {
    if (run.snapshot().canStartWave) run.startWave();
    for (const e of run.step()) if (e.type === 'enemySpawned' && e.wave === wave) return e.enemyId;
  }
}

const maxHealth = (run: Run, id: number) => run.snapshot().enemies.find((e) => e.id === id)!.maxHealth;

describe('Wave scaling', () => {
  it('wave 1 enemies have their base health', () => {
    const run = createRun(testMap(), 1);
    const id = spawnThrough(run, 1);
    expect(maxHealth(run, id)).toBe(ENEMY_STATS.grunt.health);
    expect(run.snapshot().enemies[0].health).toBe(ENEMY_STATS.grunt.health);
  });

  it('each wave has more health than the one before, about 5x by wave 20 at the default rate', () => {
    const run = createRun(testMap(), 1);
    const health: number[] = [];
    for (let w = 1; w <= 20; w++) health.push(maxHealth(run, spawnThrough(run, w)));
    for (let i = 1; i < health.length; i++) expect(health[i]).toBeGreaterThan(health[i - 1]);
    expect(health[19] / health[0]).toBeGreaterThan(4.5);
    expect(health[19] / health[0]).toBeLessThan(5.5);
  });

  // Wave-20 health over wave-1 health per map, as tuned for the balance tests.
  for (const [name, low, high] of [['Switchback', 3.5, 5], ['Serpent', 7, 9.5], ['Spiral', 10, 12.5]] as const) {
    it(`${name}: wave 20 enemies have ${low}x to ${high}x the health of wave 1`, () => {
      const map = maps.find((m) => m.name === name)!;
      const run = createRun({ ...testMap(), waveScalingRate: map.waveScalingRate }, 1);
      const ratio = maxHealth(run, spawnThrough(run, 20)) / ENEMY_STATS.grunt.health;
      expect(ratio).toBeGreaterThan(low);
      expect(ratio).toBeLessThan(high);
    });
  }

  it('a map with a higher wave scaling rate scales faster', () => {
    const at20 = (rate?: number) => {
      const run = createRun({ ...testMap(), waveScalingRate: rate }, 1);
      return maxHealth(run, spawnThrough(run, 20));
    };
    expect(at20(1.3)).toBeGreaterThan(at20());
  });

  for (const enemy of ['tank', 'boss'] as const) {
    it(`${enemy} armor rises by 1 at wave 8 and again at wave 15`, () => {
      // A tier 2 Pulse's damage per shot shows the armor taken off each hit.
      const damageAt = (wave: number) => {
        const run = createRun(testMap(enemy, wave), 1);
        const id = spawnThrough(run, wave);
        run.build(0, 'pulse');
        const tower = run.snapshot().towers[0].id;
        run.upgrade(tower);
        run.setTargeting(tower, 'strongest');
        for (;;) {
          const shot = run.step().find((e): e is Extract<SimEvent, { type: 'shot' }> => e.type === 'shot' && e.enemyId === id);
          if (shot) return shot.damage;
        }
      };
      const base = towerStats('pulse', 2).damage - ENEMY_STATS[enemy].armor;
      expect([damageAt(7), damageAt(8), damageAt(14), damageAt(15)]).toEqual([base, base - 1, base - 1, base - 2]);
    });
  }

  it('the bounty for a defeat does not grow with the wave', () => {
    const run = createRun(testMap(), 1);
    spawnThrough(run, 20);
    run.build(0, 'lance');
    const defeats: SimEvent[] = [];
    for (let i = 0; i < 60 * 60 && run.snapshot().status === 'playing'; i++) defeats.push(...run.step().filter((e) => e.type === 'defeat'));
    expect(defeats.length).toBeGreaterThan(0);
    for (const d of defeats) expect(d).toMatchObject({ credits: ENEMY_STATS.grunt.bounty });
  });
});
