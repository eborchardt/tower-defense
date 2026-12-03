import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import type { MapData, TowerType } from '../src/sim';
import { playPlan, type BotResult } from './helpers/balanceBot';

// Bots play every map through the Simulation (issue #41). Maps are listed easiest first.
const SEEDS = [1, 2, 3];
/** Every four-tower plan must lose by this wave at the latest. */
const FOUR_TOWERS_LOSE_BY = 18;
/** The reasonable build must win with at least this many lives on every map. */
const MIN_LIVES = 3;
/** Average lives must drop by at least this much from each map to the next harder one. */
const LIVES_GAP = 2;

const FOUR_TOWER_PLANS: Record<string, TowerType[]> = {
  'four Pulse': ['pulse', 'pulse', 'pulse', 'pulse'],
  'four Arc': ['arc', 'arc', 'arc', 'arc'],
  'four Frost': ['frost', 'frost', 'frost', 'frost'],
  'four Mortar': ['mortar', 'mortar', 'mortar', 'mortar'],
  'four Lance': ['lance', 'lance', 'lance', 'lance'],
  'a mixed four': ['pulse', 'mortar', 'arc', 'lance'],
  'a mixed four with Frost': ['pulse', 'frost', 'arc', 'lance'],
};
/** A sensible build of 10 towers. */
const REASONABLE: TowerType[] = ['pulse', 'arc', 'lance', 'mortar', 'lance', 'frost', 'pulse', 'lance', 'mortar', 'lance'];

const mapNamed = (name: string): MapData => maps.find((m) => m.name === name)!;

const reasonableByMap = new Map<string, BotResult[]>();
function reasonableResults(map: MapData): BotResult[] {
  let results = reasonableByMap.get(map.name);
  if (!results) {
    results = SEEDS.map((seed) => playPlan(map, REASONABLE, seed));
    reasonableByMap.set(map.name, results);
  }
  return results;
}
const averageLives = (map: MapData) => reasonableResults(map).reduce((n, r) => n + r.lives, 0) / SEEDS.length;

describe('balance', () => {
  for (const map of maps) {
    for (const [name, plan] of Object.entries(FOUR_TOWER_PLANS)) {
      it(`${map.name}: ${name}, upgraded whenever affordable, loses by wave ${FOUR_TOWERS_LOSE_BY}`, () => {
        for (const seed of SEEDS) {
          const r = playPlan(map, plan, seed);
          expect(r.status).toBe('lost');
          expect(r.wave).toBeLessThanOrEqual(FOUR_TOWERS_LOSE_BY);
        }
      });
    }

    it(`${map.name}: a reasonable build of 10 towers wins with at least ${MIN_LIVES} lives`, () => {
      for (const r of reasonableResults(map)) {
        expect(r.status).toBe('won');
        expect(r.lives).toBeGreaterThanOrEqual(MIN_LIVES);
      }
    });
  }

  it('Spiral: the reasonable build does not get 3 stars', () => {
    for (const r of reasonableResults(mapNamed('Spiral'))) expect(r.stars).toBeLessThan(3);
  });

  it(`maps get harder in map select order (Switchback, Serpent, Spiral) by at least ${LIVES_GAP} lives`, () => {
    const lives = ['Switchback', 'Serpent', 'Spiral'].map((name) => averageLives(mapNamed(name)));
    expect(lives[0] - lives[1]).toBeGreaterThanOrEqual(LIVES_GAP);
    expect(lives[1] - lives[2]).toBeGreaterThanOrEqual(LIVES_GAP);
  });
});
