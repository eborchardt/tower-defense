import { describe, expect, it } from 'vitest';
import { TOP_BAR_HEIGHT, TOP_BAR_TEXT, topBarButtons } from '../src/game/topBar';
import { SCREEN } from '../src/game/ui';

type R = { x: number; y: number; w: number; h: number };
const overlaps = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('top bar buttons', () => {
  const buttons = topBarButtons();
  it('are pause, mute and settings, left to right at the right end', () => {
    expect(buttons.map((b) => b.id)).toEqual(['pause', 'mute', 'settings']);
    for (let i = 1; i < buttons.length; i++) expect(buttons[i].x).toBeGreaterThan(buttons[i - 1].x + buttons[i - 1].w);
    expect(buttons[2].x + buttons[2].w).toBeGreaterThan(SCREEN.width - 20);
  });
  it('are square and inside the screen and the top bar', () => {
    for (const b of buttons) {
      expect(b.w).toBe(b.h);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(SCREEN.width);
      expect(b.y + b.h).toBeLessThanOrEqual(TOP_BAR_HEIGHT);
    }
  });
  it('do not overlap lives, credits, wave, speed, score or the run result', () => {
    expect(Object.keys(TOP_BAR_TEXT).sort()).toEqual(['credits', 'lives', 'result', 'score', 'speed', 'wave']);
    for (const b of buttons)
      for (const [name, r] of Object.entries(TOP_BAR_TEXT)) expect(overlaps(b, r), `${b.id} vs ${name}`).toBe(false);
  });
  it('the text areas do not overlap each other', () => {
    const rs = Object.values(TOP_BAR_TEXT);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) expect(overlaps(rs[i], rs[j])).toBe(false);
  });
});
