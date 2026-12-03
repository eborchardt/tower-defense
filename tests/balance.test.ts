import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import { playBot } from '../src/sim/bot';

// Headless auto-play balance check: the bot drives a Run through every map.
describe('balance check', () => {
  for (const map of maps) {
    it(`${map.name}: the bot wins, but not flawlessly`, () => {
      const result = playBot(map, 1);
      console.log(`[balance] ${map.name}: ${result.status}, lives ${result.lives}, credits ${result.credits}, wave ${result.wave}`);
      expect(result.status).toBe('won');
      expect(result.lives).toBeLessThan(20);
    });

    it(`${map.name}: a Pulse-only bot that never upgrades loses`, () => {
      expect(playBot(map, 1, { naive: true }).status).toBe('lost');
    });
  }
});
