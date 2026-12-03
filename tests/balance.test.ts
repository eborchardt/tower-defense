import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import type { TowerType } from '../src/sim';
import { playPlan, type BotResult } from './helpers/balanceBot';

// Bots play every map through the Simulation (issue #41). Maps are listed easiest first.
const SEEDS = [1, 2];
const FOUR_TOWER_PLANS: Record<string, TowerType[]> = {
  'four Pulse': ['pulse', 'pulse', 'pulse', 'pulse'],
  'four Arc': ['arc', 'arc', 'arc', 'arc'],
  'four Frost': ['frost', 'frost', 'frost', 'frost'],
  'four Mortar': ['mortar', 'mortar', 'mortar', 'mortar'],
  'four Lance': ['lance', 'lance', 'lance', 'lance'],
  'a mixed four': ['pulse', 'mortar', 'arc', 'lance'],
};
/** A sensible build of 9 towers. */
const REASONABLE: TowerType[] = ['pulse', 'pulse', 'arc', 'lance', 'mortar', 'lance', 'frost', 'pulse', 'lance'];

const reasonable = new Map<string, BotResult[]>();
function reasonableResults(mapId: string): BotResult[] {
  let results = reasonable.get(mapId);
  if (!results) {
    const map = maps.find((m) => m.id === mapId)!;
    results = SEEDS.map((seed) => playPlan(map, REASONABLE, seed));
    reasonable.set(mapId, results);
  }
  return results;
}
const averageLives = (mapId: string) => reasonableResults(mapId).reduce((n, r) => n + r.lives, 0) / SEEDS.length;

describe('balance', () => {
  for (const map of maps) {
    for (const [name, plan] of Object.entries(FOUR_TOWER_PLANS)) {
      it(`${map.name}: ${name}, upgraded whenever affordable, loses`, () => {
        for (const seed of SEEDS) expect(playPlan(map, plan, seed).status).toBe('lost');
      });
    }

    it(`${map.name}: a reasonable build of 9 towers wins`, () => {
      for (const r of reasonableResults(map.id)) expect(r.status).toBe('won');
    });
  }

  it('Spiral: the reasonable build does not get 3 stars', () => {
    for (const r of reasonableResults('map3')) expect(r.stars).toBeLessThan(3);
  });

  it('maps get harder in map select order: Switchback, Serpent, Spiral', () => {
    const lives = maps.map((m) => averageLives(m.id));
    for (let i = 1; i < lives.length; i++) expect(lives[i]).toBeLessThan(lives[i - 1]);
  });
});
