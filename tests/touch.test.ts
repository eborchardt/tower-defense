import { describe, expect, it } from 'vitest';
import { inRect } from '../src/game/rect';
import { fitScreen, isPortrait, padAtTap, portraitFit, LONG_PRESS_MS, pressEnd, pressState, TOUCH_MARGIN } from '../src/game/touch';
import { buildOptionAt, buildOptions, towerOptionAt, towerOptions } from '../src/game/menus';
import { OPTION_RADIUS } from '../src/game/menuLayout';
import type { TowerSnapshot } from '../src/sim';

const none = { top: 0, right: 0, bottom: 0, left: 0 };

describe('fitting the game screen', () => {
  it('fills a 16:9 window exactly', () => {
    expect(fitScreen({ width: 1920, height: 1080 }, none)).toEqual({ scale: 1.5, x: 0, y: 0, width: 1920, height: 1080 });
  });

  it('keeps 16:9, stays inside the safe area and touches it on the tight side', () => {
    const f = fitScreen({ width: 844, height: 390 }, { top: 0, right: 34, bottom: 21, left: 47 });
    expect(f.width / f.height).toBeCloseTo(16 / 9);
    expect(f.x).toBeGreaterThanOrEqual(47);
    expect(f.y).toBeGreaterThanOrEqual(0);
    expect(f.x + f.width).toBeLessThanOrEqual(810 + 1e-9);
    expect(f.y + f.height).toBeLessThanOrEqual(369 + 1e-9);
    expect(f.height).toBeCloseTo(369);
    expect(f.scale).toBeCloseTo(369 / 720);
  });

  it('centres the screen inside the safe area', () => {
    const f = fitScreen({ width: 1000, height: 720 }, { top: 0, right: 0, bottom: 0, left: 100 });
    expect(f.x).toBeCloseTo(100);
    expect(f.y).toBeCloseTo((720 - 506.25) / 2);
  });

  it('detects portrait when the window is taller than wide', () => {
    expect(isPortrait({ width: 390, height: 844 })).toBe(true);
    expect(isPortrait({ width: 844, height: 390 })).toBe(false);
  });
});

describe('telling a tap from a long press', () => {
  const down = { x: 100, y: 100, t: 0 };
  it('a quick tap is a tap', () => {
    expect(pressEnd(down, { x: 102, y: 101, t: 120 })).toBe('tap');
  });
  it('a held finger becomes a long press while held, and lifting it is not a tap', () => {
    expect(pressState(down, { x: 100, y: 100, t: LONG_PRESS_MS - 1 })).toBe('pending');
    expect(pressState(down, { x: 101, y: 100, t: LONG_PRESS_MS })).toBe('longPress');
    expect(pressEnd(down, { x: 100, y: 100, t: 900 })).toBe('longPress');
  });
  it('a moved finger is neither', () => {
    expect(pressState(down, { x: 115, y: 100, t: 50 })).toBe('drag');
    expect(pressEnd(down, { x: 100, y: 125, t: 100 })).toBe('none');
  });
});

describe('touch hit tolerance', () => {
  const menu = buildOptions({ padIndex: 0, x: 640, y: 360 });
  const top = menu.options[0];
  const near = { x: top.x, y: top.y - OPTION_RADIUS - TOUCH_MARGIN / 2 };

  it('a touch just outside an option picks it; a mouse at the same point misses', () => {
    expect(buildOptionAt(menu, near, TOUCH_MARGIN)).toBe(top.type);
    expect(buildOptionAt(menu, near)).toBeNull();
  });

  it('the nearest option wins when two are in reach', () => {
    const [a, b] = menu.options;
    const p = { x: a.x + (b.x - a.x) * 0.6, y: a.y + (b.y - a.y) * 0.6 };
    expect(buildOptionAt(menu, p, TOUCH_MARGIN)).toBe(b.type);
  });

  it('applies to the tower menu too', () => {
    const t = { id: 1, type: 'pulse', tier: 1, targeting: 'first', upgradeCost: 50, sellValue: 30, x: 640, y: 360 } as unknown as TowerSnapshot;
    const m = towerOptions({ towerId: 1, x: 640, y: 360 }, t, 999);
    const o = m.options[0];
    const p = { x: o.x, y: o.y - OPTION_RADIUS - TOUCH_MARGIN / 2 };
    expect(towerOptionAt(m, p)).toBeNull();
    expect(towerOptionAt(m, p, TOUCH_MARGIN)?.action.kind).toBe(o.action.kind);
  });
});

describe('the portrait canvas', () => {
  it('fills the whole window, scaled so the game screen would fit', () => {
    expect(portraitFit({ width: 390, height: 844 })).toEqual({ scale: 390 / 1280, x: 0, y: 0, width: 390, height: 844 });
  });
});

describe('point in a Rect', () => {
  const r = { x: 10, y: 20, w: 30, h: 40 };
  it('includes the edges and excludes points outside', () => {
    expect(inRect(r, { x: 10, y: 20 })).toBe(true);
    expect(inRect(r, { x: 40, y: 60 })).toBe(true);
    expect(inRect(r, { x: 41, y: 30 })).toBe(false);
    expect(inRect(r, { x: 20, y: 19 })).toBe(false);
  });
});

describe('tapping a pad in the Mobile view', () => {
  const pads = [{ index: 0, x: 100, y: 100 }, { index: 1, x: 160, y: 100 }];
  const scale = 0.5; // 22 CSS px reach = 44 map units
  it('a tap within 22 CSS px of a pad centre picks it', () => {
    expect(padAtTap(pads, { x: 100, y: 143 }, scale)?.index).toBe(0);
  });
  it('a tap further than that picks nothing', () => {
    expect(padAtTap(pads, { x: 100, y: 145 }, scale)).toBeNull();
  });
  it('the nearest pad wins when a tap is near two', () => {
    expect(padAtTap(pads, { x: 131, y: 100 }, scale)?.index).toBe(1);
    expect(padAtTap(pads, { x: 129, y: 100 }, scale)?.index).toBe(0);
  });
});
