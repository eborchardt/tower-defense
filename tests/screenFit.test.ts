import { describe, expect, it } from 'vitest';
import { maps } from '../src/maps';
import { fitScreenContent, fromFit, ScrolledFit, type ScreenSpec } from '../src/game/screenFit';
import { endScreenSpec, mainMenuSpec, mapSelectSpec, settingsSpec } from '../src/game/screens';
import { guideLayout, guideSpec } from '../src/game/guide';
import { pauseMenuSpec } from '../src/game/pauseMenu';
import { summaryFit } from '../src/game/summary';
import { rotatePromptFonts } from '../src/game/rotatePrompt';
import { viewLayout } from '../src/game/mobileView';

const phones = [
  { width: 844, height: 390 },
  { width: 932, height: 430 },
  { width: 667, height: 375 },
  { width: 568, height: 320 },
];
const none = { top: 0, right: 0, bottom: 0, left: 0 };

const specs: Array<[string, ScreenSpec]> = [
  ['main menu', mainMenuSpec()],
  ['map select', mapSelectSpec(maps.length)],
  ['settings', settingsSpec(true)],
  ['settings (not saved)', settingsSpec(false)],
  ['end screen', endScreenSpec()],
  ['pause menu', pauseMenuSpec(true)],
  ['pause menu, no fullscreen', pauseMenuSpec(false)],
];

describe('mobile screens in UI units', () => {
  for (const win of phones)
    for (const [name, spec] of [...specs, ['guide', guideSpec(win.width)] as [string, ScreenSpec]]) {
      it(`${name} on ${win.width} x ${win.height}: buttons >= 44 CSS px, text >= 14 CSS px`, () => {
        const f = fitScreenContent(win, spec);
        expect(spec.smallestButton * f.scale).toBeGreaterThanOrEqual(44);
        expect(spec.smallestText * f.scale).toBeGreaterThanOrEqual(14);
        // Never wider than the window; anything taller scrolls.
        expect(spec.content.w * f.scale).toBeLessThanOrEqual(win.width + 1e-9);
        expect(f.maxScroll).toBeGreaterThanOrEqual(Math.max(0, spec.content.h * f.scale - win.height) - 1e-9);
      });
    }

  it('a screen that fits is centred and does not scroll', () => {
    const f = fitScreenContent({ width: 1000, height: 500 }, { content: { x: 0, y: 0, w: 400, h: 200 }, smallestText: 20, smallestButton: 52 });
    expect(f).toEqual({ scale: 1.5, x: 200, y: 100, maxScroll: 0 });
  });

  it('a screen taller than the window starts at its top and scrolls to its bottom', () => {
    const spec = { content: { x: 100, y: 50, w: 100, h: 1000 }, smallestText: 14, smallestButton: 44 };
    const top = fitScreenContent({ width: 400, height: 300 }, spec, 0);
    expect(top.scale).toBe(1);
    expect(top.maxScroll).toBe(700);
    expect(fromFit(top, { x: 150, y: 0 })).toEqual({ x: 100, y: 50 });
    const bottom = fitScreenContent({ width: 400, height: 300 }, spec, 9999);
    expect(fromFit(bottom, { x: 150, y: 300 })).toEqual({ x: 100, y: 1050 });
  });

  it('the guide tier table fits its width on a phone', () => {
    const g = guideLayout(guideSpec(667).content.w);
    expect(g.colX[3] + g.colW).toBeLessThanOrEqual(g.contentX + g.contentW + 1e-9);
  });

  it('the desktop guide layout is unchanged', () => {
    expect(guideLayout()).toMatchObject({ tabX: 40, tabW: 180, tabH: 48, tabY: 120, contentX: 260, colX: [260, 420, 660, 900], stacked: false });
  });

  it('the wave summary sits on the map with text >= 14 CSS px', () => {
    for (const win of phones) {
      const l = viewLayout(win, none, true);
      if (!l.mobile) throw new Error('expected mobile');
      const s = summaryFit(l.map);
      expect(17 * s.scale).toBeGreaterThanOrEqual(14);
      expect(s.x).toBeGreaterThanOrEqual(l.map.x);
      expect(s.x + 360 * s.scale).toBeLessThanOrEqual(l.map.x + l.map.width);
      expect(s.y).toBeGreaterThanOrEqual(l.map.y);
    }
  });

  it('the rotate prompt text is >= 14 CSS px on any phone', () => {
    for (const w of [320, 360, 390, 430])
      for (const dpr of [1, 2, 3]) {
        const f = rotatePromptFonts(w * dpr, dpr, true);
        expect(f.body / dpr).toBeGreaterThanOrEqual(14);
        expect(f.title).toBeGreaterThan(f.body);
      }
  });

  it('outside the Mobile view (tablets) the rotate prompt keeps its previous sizes, in canvas px', () => {
    // Before: title max(16, round(canvas width / 14)), body round(title * 0.55).
    expect(rotatePromptFonts(1536, 2, false)).toEqual({ title: 110, body: 61 });
    expect(rotatePromptFonts(200, 1, false)).toEqual({ title: 16, body: 9 });
  });
});

describe('drag-scrolling a fitted screen', () => {
  const tall: ScreenSpec = { content: { x: 0, y: 0, w: 400, h: 2000 }, smallestText: 14, smallestButton: 44 };
  const win = { width: 800, height: 400 };
  it('a drag that scrolls is reported, so it neither moves the highlight nor reaches the scene', () => {
    const s = new ScrolledFit();
    s.fit('guide', win, tall);
    expect(s.drag({ y: 300 })).toBe(false); // finger down: nothing scrolled yet
    expect(s.drag({ y: 200 })).toBe(true);
    expect(s.fit('guide', win, tall)!.y).toBeLessThan(fitScreenContent(win, tall).y);
    s.drag(null);
  });
  it('a drag on a screen that fits does not scroll, so the pointer moves as usual', () => {
    const s = new ScrolledFit();
    s.fit('pause', win, { ...tall, content: { x: 0, y: 0, w: 400, h: 300 } });
    s.drag({ y: 300 });
    expect(s.drag({ y: 200 })).toBe(false);
  });
  it('the scroll resets when another screen opens', () => {
    const s = new ScrolledFit();
    s.fit('guide', win, tall);
    s.drag({ y: 300 });
    s.drag({ y: 100 });
    s.drag(null);
    expect(s.fit('settings', win, tall)).toEqual(fitScreenContent(win, tall));
    expect(s.fit(null, win, null)).toBeNull();
  });
});
