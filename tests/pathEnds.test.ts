import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import { createRun } from '../src/sim';
import { PLAY_AREA } from '../src/game/menuLayout';
import { LABEL_PATH_CLEARANCE, placeLabel, placePathEnds } from '../src/game/pathEnds';
import { PAD_RADIUS } from '../src/game/render';

const inside = (p: { x: number; y: number }) =>
  p.x >= PLAY_AREA.left && p.x <= PLAY_AREA.right && p.y >= PLAY_AREA.top && p.y <= PLAY_AREA.bottom;

const pathOf = (map: (typeof maps)[number]) => {
  const run = createRun(map, 1);
  return { length: run.pathLength, pointAt: (d: number) => run.pointAt(d) };
};

for (const map of maps) {
  describe(`${map.name} Spawn and Exit`, () => {
    const path = pathOf(map);
    const ends = placePathEnds(path);

    it('puts the Spawn and Exit inside the play area, on the path, facing along it', () => {
      for (const e of [ends.spawn, ends.exit]) {
        expect(inside(e.point)).toBe(true);
        const on = path.pointAt(e.progress);
        expect(Math.hypot(on.x - e.point.x, on.y - e.point.y)).toBeLessThan(1);
        expect(Math.hypot(e.dir.x, e.dir.y)).toBeCloseTo(1);
      }
    });

    it('puts the Spawn before the Exit along the path', () => {
      expect(ends.spawn.progress).toBeLessThan(ends.exit.progress);
    });

    it('places each pre-wave label inside the play area and clear of every pad', () => {
      // Generous sizes for "Enemies enter here" and "Exit" at 14 px.
      const cases = [[ends.spawn, { w: 160, h: 24 }], [ends.exit, { w: 56, h: 24 }]] as const;
      for (const [end, size] of cases) {
        const r = placeLabel(end, size, map.pads, path);
        expect(r.x).toBeGreaterThanOrEqual(PLAY_AREA.left);
        expect(r.y).toBeGreaterThanOrEqual(PLAY_AREA.top);
        expect(r.x + r.w).toBeLessThanOrEqual(PLAY_AREA.right);
        expect(r.y + r.h).toBeLessThanOrEqual(PLAY_AREA.bottom);
        for (const pad of map.pads) {
          const dx = Math.max(r.x - pad.x, 0, pad.x - (r.x + r.w));
          const dy = Math.max(r.y - pad.y, 0, pad.y - (r.y + r.h));
          expect(Math.hypot(dx, dy), `pad ${pad.x},${pad.y}`).toBeGreaterThan(PAD_RADIUS);
        }
        // Clear of the path, and so of the Spawn's and Exit's frames drawn across it.
        for (let d = 0; d <= path.length; d += 4) {
          const q = path.pointAt(d);
          const dx = Math.max(r.x - q.x, 0, q.x - (r.x + r.w));
          const dy = Math.max(r.y - q.y, 0, q.y - (r.y + r.h));
          expect(Math.hypot(dx, dy), `path at ${d}`).toBeGreaterThanOrEqual(LABEL_PATH_CLEARANCE);
        }
      }
    });
  });
}

describe('Spiral Spawn and Exit', () => {
  it('shows the Spawn below the top bar and the Exit at the true end', () => {
    const path = pathOf(maps.find((x) => x.name === 'Spiral')!);
    const ends = placePathEnds(path);
    expect(ends.spawn.point.y).toBeGreaterThan(40);
    expect(ends.exit.progress).toBeCloseTo(path.length, 0);
  });
});
