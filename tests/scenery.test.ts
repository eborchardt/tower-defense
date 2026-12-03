import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import { createRun } from '../src/sim';
import { PLAY_AREA } from '../src/game/menuLayout';
import { placeScenery } from '../src/game/scenery';
import { PAD_RADIUS, PATH_GLOW_WIDTH } from '../src/game/render';

const MARGIN = 6;

const pathOf = (map: (typeof maps)[number]) => {
  const run = createRun(map, 1);
  return { length: run.pathLength, pointAt: (d: number) => run.pointAt(d) };
};

for (const map of maps) {
  describe(`${map.name} Scenery`, () => {
    const path = pathOf(map);
    const pieces = placeScenery(map, path);
    const samples: { x: number; y: number }[] = [];
    for (let d = 0; d <= path.length; d += 2) samples.push(path.pointAt(d));

    it('has 30-50 pieces', () => {
      expect(pieces.length).toBeGreaterThanOrEqual(30);
      expect(pieces.length).toBeLessThanOrEqual(50);
    });

    it('keeps every piece inside the play area and clear of the path and every pad', () => {
      for (const s of pieces) {
        const at = `${s.type} at ${s.x.toFixed(0)},${s.y.toFixed(0)}`;
        expect(s.x - s.size, at).toBeGreaterThanOrEqual(PLAY_AREA.left);
        expect(s.x + s.size, at).toBeLessThanOrEqual(PLAY_AREA.right);
        expect(s.y - s.size, at).toBeGreaterThanOrEqual(PLAY_AREA.top);
        expect(s.y + s.size, at).toBeLessThanOrEqual(PLAY_AREA.bottom);
        const toPath = Math.min(...samples.map((p) => Math.hypot(p.x - s.x, p.y - s.y)));
        expect(toPath - s.size, at).toBeGreaterThan(PATH_GLOW_WIDTH / 2 + MARGIN);
        for (const pad of map.pads) {
          expect(Math.hypot(pad.x - s.x, pad.y - s.y) - s.size, at).toBeGreaterThan(PAD_RADIUS + MARGIN);
        }
      }
    });

    it('is the same every time', () => {
      expect(placeScenery(map, pathOf(map))).toEqual(pieces);
    });
  });
}

describe('Scenery across maps', () => {
  it('differs between maps', () => {
    const all = maps.map((m) => JSON.stringify(placeScenery(m, pathOf(m))));
    expect(new Set(all).size).toBe(maps.length);
  });
});
