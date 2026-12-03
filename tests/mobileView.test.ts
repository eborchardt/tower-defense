import { describe, expect, it } from 'vitest';
import { viewLayout } from '../src/game/mobileView';
import { mobileButtonAt } from '../src/game/mobileHud';
import { mobileMenuSize, OPTION_RADIUS } from '../src/game/menuLayout';
import { menuLabelFonts } from '../src/game/menus';

const none = { top: 0, right: 0, bottom: 0, left: 0 };

describe('when the mobile view applies', () => {
  it('applies on a touch phone in landscape', () => {
    expect(viewLayout({ width: 844, height: 390 }, none, true).mobile).toBe(true);
  });
  it('does not apply without touch, however small', () => {
    expect(viewLayout({ width: 844, height: 390 }, none, false).mobile).toBe(false);
  });
  it('does not apply on a touch tablet drawn at 0.8 scale or more', () => {
    expect(viewLayout({ width: 1180, height: 820 }, none, true).mobile).toBe(false);
    expect(viewLayout({ width: 1024, height: 576 }, none, true).mobile).toBe(false); // exactly 0.8
  });
  it('outside the mobile view the map is fitted exactly as before', () => {
    const l = viewLayout({ width: 1920, height: 1080 }, none, false);
    expect(l.map).toEqual({ scale: 1.5, x: 0, y: 0, width: 1920, height: 1080 });
  });
});

type R = { x: number; y: number; w: number; h: number };
const overlaps = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const mapRect = (m: { x: number; y: number; width: number; height: number }): R => ({ x: m.x, y: m.y, w: m.width, h: m.height });

const phones: Array<[string, { width: number; height: number }, typeof none]> = [
  ['844 x 390', { width: 844, height: 390 }, none],
  ['932 x 430', { width: 932, height: 430 }, none],
  ['667 x 375', { width: 667, height: 375 }, none],
  ['844 x 390 notch left', { width: 844, height: 390 }, { top: 0, right: 0, bottom: 21, left: 47 }],
  ['932 x 430 notch right', { width: 932, height: 430 }, { top: 0, right: 59, bottom: 21, left: 0 }],
];

describe('the side rail and the taller top bar', () => {
  it('uses a side rail where the spare width allows one', () => {
    expect(viewLayout({ width: 844, height: 390 }, none, true)).toMatchObject({ mobile: true, ui: { place: 'right' } });
    expect(viewLayout({ width: 932, height: 430 }, none, true)).toMatchObject({ mobile: true, ui: { place: 'right' } });
  });
  it('puts the rail on the side away from the notch', () => {
    const l = viewLayout({ width: 932, height: 390 }, { top: 0, right: 30, bottom: 0, left: 0 }, true);
    expect(l).toMatchObject({ mobile: true, ui: { place: 'left' } });
    if (l.mobile) expect(l.map.x + l.map.width).toBeCloseTo(902);
  });
  it('uses the taller top bar above the map without that width', () => {
    const l = viewLayout({ width: 667, height: 375 }, none, true);
    expect(l).toMatchObject({ mobile: true, ui: { place: 'top' } });
  });

  it('a point on a rail button is that button; the wave button only while a wave can start', () => {
    const l = viewLayout({ width: 844, height: 390 }, none, true);
    if (!l.mobile) throw new Error('expected the mobile view');
    const centre = (r: R) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
    expect(mobileButtonAt(l.ui, centre(l.ui.buttons.mute), true)).toBe('mute');
    expect(mobileButtonAt(l.ui, centre(l.ui.buttons.wave), true)).toBe('wave');
    expect(mobileButtonAt(l.ui, centre(l.ui.buttons.wave), false)).toBeNull();
    expect(mobileButtonAt(l.ui, centre(l.ui.readouts.lives), true)).toBeNull();
  });

  for (const [name, win, insets] of phones)
    describe(name, () => {
      const l = viewLayout(win, insets, true);
      if (!l.mobile) throw new Error('expected the mobile view');
      const css = (r: R): R => ({ x: r.x * l.uiScale, y: r.y * l.uiScale, w: r.w * l.uiScale, h: r.h * l.uiScale });
      const safe: R = { x: insets.left, y: insets.top, w: win.width - insets.left - insets.right, h: win.height - insets.top - insets.bottom };
      const items = [...Object.values(l.ui.buttons), ...Object.values(l.ui.readouts)].map(css);

      it('every button is at least 44 CSS px', () => {
        for (const b of Object.values(l.ui.buttons)) {
          expect(css(b).w).toBeGreaterThanOrEqual(44);
          expect(css(b).h).toBeGreaterThanOrEqual(44);
        }
      });
      it('readout rows have room for 14 CSS px text', () => {
        for (const r of Object.values(l.ui.readouts)) expect(css(r).h).toBeGreaterThanOrEqual(14);
      });
      it('nothing overlaps anything else, and all of it is inside the rail or bar and the safe area', () => {
        const a = css(l.ui.area);
        for (let i = 0; i < items.length; i++) {
          for (let j = i + 1; j < items.length; j++) expect(overlaps(items[i], items[j])).toBe(false);
          expect(items[i].x).toBeGreaterThanOrEqual(Math.max(a.x, safe.x));
          expect(items[i].y).toBeGreaterThanOrEqual(Math.max(a.y, safe.y));
          expect(items[i].x + items[i].w).toBeLessThanOrEqual(Math.min(a.x + a.w, safe.x + safe.w) + 1e-9);
          expect(items[i].y + items[i].h).toBeLessThanOrEqual(Math.min(a.y + a.h, safe.y + safe.h) + 1e-9);
        }
      });
      it('the map stays 16:9, fully inside the safe area, and never overlaps the rail or bar', () => {
        const m = mapRect(l.map);
        expect(m.w / m.h).toBeCloseTo(16 / 9);
        expect(m.x).toBeGreaterThanOrEqual(safe.x);
        expect(m.y).toBeGreaterThanOrEqual(safe.y);
        expect(m.x + m.w).toBeLessThanOrEqual(safe.x + safe.w + 1e-9);
        expect(m.y + m.h).toBeLessThanOrEqual(safe.y + safe.h + 1e-9);
        expect(overlaps(m, css(l.ui.area))).toBe(false);
        expect(l.map.scale).toBeCloseTo(m.w / 1280);
      });
      if (l.ui.place !== 'top')
        it('the tower panel sits in the rail below everything else', () => {
          const p = css(l.ui.panel);
          expect(p.h).toBeGreaterThan(100);
          for (const it of items) expect(overlaps(p, it)).toBe(false);
        });
    });
});

describe('Mobile view sizes (#35)', () => {
  const bar = viewLayout({ width: 640, height: 400 }, none, true);
  it('in the taller top bar the tower panel is in the bar, off the map', () => {
    if (!bar.mobile) throw new Error('expected mobile');
    expect(bar.ui.place).toBe('top');
    const p = bar.ui.panel, a = bar.ui.area;
    expect(overlaps(p, mapRect(bar.map))).toBe(false);
    expect(p.x >= a.x && p.y >= a.y && p.x + p.w <= a.x + a.w && p.y + p.h <= a.y + a.h).toBe(true);
    for (const r of [...Object.values(bar.ui.buttons), ...Object.values(bar.ui.readouts)]) expect(overlaps(p, r)).toBe(false);
  });
  it('menu option labels are at least 14 CSS px', () => {
    for (const [, win, insets] of phones) {
      const l = viewLayout(win, insets, true);
      if (!l.mobile) continue;
      const k = mobileMenuSize(l.map.scale).optionRadius / OPTION_RADIUS;
      const f = menuLabelFonts(k);
      expect(Math.min(f.cost, f.label) * l.map.scale).toBeGreaterThanOrEqual(14);
    }
  });
  it('desktop menu labels are unchanged', () => {
    expect(menuLabelFonts(1)).toEqual({ cost: 11, label: 10 });
  });
});
