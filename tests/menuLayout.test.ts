import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import { viewLayout } from '../src/game/mobileView';
import { layoutMenu, mobileMenuSize, MENU_RADIUS, MENU_SAFE_AREA, OPTION_RADIUS, optionInsideSafeArea, type MenuLayout } from '../src/game/menuLayout';
import desktopSnapshot from './fixtures/desktopMenuLayouts.json';

const safe = MENU_SAFE_AREA;
type P = { x: number; y: number };

function expectFits(l: MenuLayout): void {
  for (const o of l.options) expect(optionInsideSafeArea(o), `option at ${o.x.toFixed(1)},${o.y.toFixed(1)}`).toBe(true);
  for (let i = 0; i < l.options.length; i++)
    for (let j = i + 1; j < l.options.length; j++) {
      const a = l.options[i], b = l.options[j];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * OPTION_RADIUS);
    }
}

/** Clockwise angle of each option around the pad, unwrapped from the first option. */
function clockwiseSweep(l: MenuLayout, pad: P): number[] {
  const raw = l.options.map((o) => Math.atan2(o.y - pad.y, o.x - pad.x));
  const out = [0];
  const tau = 2 * Math.PI;
  for (let i = 1; i < raw.length; i++) out.push(out[i - 1] + (((raw[i] - raw[i - 1]) % tau) + tau) % tau);
  return out;
}

describe('menu layout', () => {
  it('safe area is the screen below the top bar, less an 8 px margin', () => {
    expect(safe).toEqual({ left: 8, top: 48, right: 1272, bottom: 712 });
  });

  for (const map of maps)
    map.pads.forEach((pad, i) => {
      for (const n of [5, 4, 3])
        it(`${map.name} pad ${i}: ${n} options fit without overlapping, in clockwise order`, () => {
          const l = layoutMenu(pad, n);
          expect(l.options).toHaveLength(n);
          expect(l.fits).toBe(true);
          expectFits(l);
          const sweep = clockwiseSweep(l, pad);
          for (let k = 1; k < n; k++) expect(sweep[k]).toBeGreaterThan(sweep[k - 1]);
          expect(sweep[n - 1]).toBeLessThan(2 * Math.PI);
        });
    });

  it('a centre pad gets the unchanged full ring at 62 px, clockwise from 12 o\'clock', () => {
    const l = layoutMenu({ x: 640, y: 360 }, 4);
    expect(l.full).toBe(true);
    expect(l.radius).toBe(62);
    expect(MENU_RADIUS).toBe(62);
    const want = [[640, 298], [702, 360], [640, 422], [578, 360]];
    l.options.forEach((o, k) => {
      expect(o.x).toBeCloseTo(want[k][0]);
      expect(o.y).toBeCloseTo(want[k][1]);
    });
  });

  const cases: Array<[string, P, (o: P, p: P) => boolean]> = [
    ['top edge', { x: 640, y: 70 }, (o, p) => o.y >= p.y - 1e-6],
    ['bottom edge', { x: 640, y: 690 }, (o, p) => o.y <= p.y + 1e-6],
    ['left edge', { x: 30, y: 360 }, (o, p) => o.x >= p.x - 1e-6],
    ['right edge', { x: 1250, y: 360 }, (o, p) => o.x <= p.x + 1e-6],
    ['top-left corner', { x: 70, y: 90 }, (o, p) => o.x + o.y >= p.x + p.y],
  ];
  for (const [name, pad, away] of cases)
    it(`a ${name} pad fans away from the blocked side`, () => {
      for (const n of [5, 4, 3]) {
        const l = layoutMenu(pad, n);
        expect(l.full).toBe(false);
        expectFits(l);
        for (const o of l.options) expect(away(o, pad)).toBe(true);
      }
    });

  it('a fanned menu keeps the clockwise order', () => {
    const pad = { x: 640, y: 70 };
    const l = layoutMenu(pad, 5);
    // Top pad: the free arc is the lower half, so clockwise runs from 3 o'clock round to 9 o'clock.
    expect(l.options[0].x).toBeGreaterThan(pad.x);
    expect(l.options[4].x).toBeLessThan(pad.x);
    const sweep = clockwiseSweep(l, pad);
    for (let k = 1; k < 5; k++) expect(sweep[k]).toBeGreaterThan(sweep[k - 1]);
  });

  it('a pad where no layout fits says so, but still returns a best-effort layout', () => {
    const l = layoutMenu({ x: 4, y: 4 }, 5);
    expect(l.fits).toBe(false);
    expect(l.options).toHaveLength(5);
  });

  describe('with Mobile view sizes', () => {
    const phones: Array<[string, { width: number; height: number }]> = [
      ['844 x 390', { width: 844, height: 390 }],
      ['932 x 430', { width: 932, height: 430 }],
      ['667 x 375', { width: 667, height: 375 }],
    ];
    for (const [name, win] of phones) {
      const l = viewLayout(win, { top: 0, right: 0, bottom: 0, left: 0 }, true);
      const size = mobileMenuSize(l.map.scale);
      it(`${name}: options are at least 44 CSS px across`, () => {
        expect(2 * size.optionRadius * l.map.scale).toBeGreaterThanOrEqual(44 - 1e-9);
      });
      it(`${name}: every pad of every map gets options inside the map that don't overlap`, () => {
        for (const map of maps)
          map.pads.forEach((pad, i) => {
            for (const n of [5, 4, 3]) {
              const m = layoutMenu(pad, n, size);
              expect(m.fits, `${map.name} pad ${i}, ${n} options`).toBe(true);
              expect(m.optionRadius).toBe(size.optionRadius);
              for (const o of m.options) {
                expect(o.x - size.optionRadius).toBeGreaterThanOrEqual(0);
                expect(o.y - size.optionRadius).toBeGreaterThanOrEqual(0);
                expect(o.x + size.optionRadius).toBeLessThanOrEqual(1280);
                expect(o.y + size.optionRadius).toBeLessThanOrEqual(720);
              }
              for (let a = 0; a < n; a++)
                for (let b = a + 1; b < n; b++)
                  expect(Math.hypot(m.options[a].x - m.options[b].x, m.options[a].y - m.options[b].y)).toBeGreaterThanOrEqual(2 * size.optionRadius - 1e-9);
            }
          });
      });
    }
  });

  it('the same input always gives the same output', () => {
    for (const pad of [{ x: 140, y: 70 }, { x: 640, y: 360 }, { x: 1230, y: 690 }])
      expect(layoutMenu(pad, 5)).toEqual(layoutMenu({ ...pad }, 5));
  });
});

describe('desktop menu layout is unchanged from before the Mobile view', () => {
  // Snapshot of origin/main's layoutMenu on every pad of every map, for 1 to 6 options.
  const before = desktopSnapshot as Record<string, unknown>;
  for (const map of maps)
    map.pads.forEach((pad, i) => {
      it(`${map.name} pad ${i}`, () => {
        for (let n = 1; n <= 6; n++) {
          const { optionRadius, ...layout } = layoutMenu(pad, n);
          expect(optionRadius).toBe(OPTION_RADIUS);
          expect(layout, `${n} options`).toEqual(before[`${map.name}|${i}|${n}`]);
        }
      });
    });
});
