import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import { createRun } from '../src/sim';
import { PLAY_AREA, placeMarkers, placeScenery } from '../src/game/mapDecor';

const inside = (p: { x: number; y: number }) =>
  p.x >= PLAY_AREA.left && p.x <= PLAY_AREA.right && p.y >= PLAY_AREA.top && p.y <= PLAY_AREA.bottom;

const pathOf = (map: (typeof maps)[number]) => {
  const run = createRun(map, 1);
  return { length: run.pathLength, pointAt: (d: number) => run.pointAt(d) };
};

for (const map of maps) {
  describe(`${map.name} markers`, () => {
    const path = pathOf(map);
    const m = placeMarkers(path);

    it('puts the Spawn and Exit inside the play area, on the path, facing along it', () => {
      for (const g of [m.spawn, m.exit]) {
        expect(inside(g.point)).toBe(true);
        const on = path.pointAt(g.progress);
        expect(Math.hypot(on.x - g.point.x, on.y - g.point.y)).toBeLessThan(1);
        expect(Math.hypot(g.dir.x, g.dir.y)).toBeCloseTo(1);
      }
    });

    it('puts the Spawn before the Exit along the path', () => {
      expect(m.spawn.progress).toBeLessThan(m.exit.progress);
    });
  });
}

describe('Spiral markers', () => {
  it('shows the Spawn below the top bar and the Exit at the true end', () => {
    const path = pathOf(maps.find((x) => x.name === 'Spiral')!);
    const m = placeMarkers(path);
    expect(m.spawn.point.y).toBeGreaterThan(40);
    expect(m.exit.progress).toBeCloseTo(path.length, 0);
  });
});

const PATH_HALF_GLOW = 17;
const PAD_RADIUS = 22;
const MARGIN = 6;

for (const map of maps) {
  describe(`${map.name} scenery`, () => {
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
        expect(toPath - s.size, at).toBeGreaterThan(PATH_HALF_GLOW + MARGIN);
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

describe('scenery across maps', () => {
  it('differs between maps', () => {
    const all = maps.map((m) => JSON.stringify(placeScenery(m, pathOf(m))));
    expect(new Set(all).size).toBe(maps.length);
  });
});
