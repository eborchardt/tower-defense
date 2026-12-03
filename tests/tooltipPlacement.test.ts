import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import { layoutMenu, MENU_SAFE_AREA, OPTION_RADIUS } from '../src/game/menuLayout';
import { placeTooltip, TOOLTIP_WIDTH } from '../src/game/tooltipPlacement';

const safe = MENU_SAFE_AREA;
type Rect = { x: number; y: number; w: number; h: number };

/** True when the circle overlaps the rectangle (touching counts as clear). */
function circleOverlaps(c: { x: number; y: number }, r: number, rect: Rect): boolean {
  const nx = Math.max(rect.x, Math.min(c.x, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(c.y, rect.y + rect.h));
  return Math.hypot(c.x - nx, c.y - ny) < r - 0.01;
}

describe('tooltip placement', () => {
  // Build menu (5 options) and tower menus (3 or 4 options); short and tall tooltips.
  for (const map of maps)
    map.pads.forEach((pad, i) => {
      it(`${map.name} pad ${i}: inside the safe area and clear of every option`, () => {
        for (const count of [3, 4, 5])
          for (const h of [90, 180, 260]) {
            const layout = layoutMenu(pad, count);
            const r = placeTooltip(pad, layout, h);
            expect(r.w).toBe(TOOLTIP_WIDTH);
            expect(r.h).toBe(h);
            expect(r.x).toBeGreaterThanOrEqual(safe.left);
            expect(r.y).toBeGreaterThanOrEqual(safe.top);
            expect(r.x + r.w).toBeLessThanOrEqual(safe.right);
            expect(r.y + r.h).toBeLessThanOrEqual(safe.bottom);
            for (const o of layout.options)
              expect(circleOverlaps(o, OPTION_RADIUS, r), `count ${count}, h ${h}, option ${o.x.toFixed(0)},${o.y.toFixed(0)}`).toBe(false);
          }
      });
    });

  it('prefers the side facing the screen centre', () => {
    const left = { x: 300, y: 360 };
    expect(placeTooltip(left, layoutMenu(left, 5), 150).x).toBeGreaterThan(left.x);
    const right = { x: 980, y: 360 };
    const r = placeTooltip(right, layoutMenu(right, 5), 150);
    expect(r.x + r.w).toBeLessThan(right.x);
  });
});
