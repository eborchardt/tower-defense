import { describe, expect, it, vi } from 'vitest';
import { createPointerInput, isAfterTouch, TOUCH_GHOST_MS, type PointerSample } from '../src/game/pointerInput';
import { LONG_PRESS_MS } from '../src/game/touch';
import type { Scene } from '../src/game/scenes';

function recorder() {
  const calls: string[] = [];
  const scene: Scene = {
    render: () => {},
    click: (_p, touch) => calls.push(touch ? 'tap' : 'click'),
    move: (p, touch) => calls.push(p ? (touch ? 'press' : 'move') : touch ? 'release' : 'leave'),
    longPress: () => calls.push('longPress'),
    contextMenu: () => calls.push('contextMenu'),
  };
  return { calls, input: createPointerInput(() => scene) };
}
const at = (pointerType: string, t: number, over: Partial<PointerSample> = {}): PointerSample => ({
  id: 1, pointerType, button: 0, css: { x: 100, y: 100, t }, game: { x: 200, y: 200 }, ...over,
});
const actions = (calls: string[]) => calls.filter((c) => c === 'tap' || c === 'click' || c === 'contextMenu');

describe('the tap and synthetic click rule', () => {
  it('ignores mouse input just after a touch, and accepts it again later', () => {
    expect(isAfterTouch(1000, 1000 + TOUCH_GHOST_MS - 1)).toBe(true);
    expect(isAfterTouch(1000, 1000 + TOUCH_GHOST_MS)).toBe(false);
    expect(isAfterTouch(-Infinity, 0)).toBe(false);
  });
});

describe('pointer input', () => {
  it('a tap reaches the scene in both map units and UI units', () => {
    const click = vi.fn();
    const input = createPointerInput(() => ({ render: () => {}, click }));
    input.down(at('touch', 0, { ui: { x: 30, y: 40 } }));
    input.up(at('touch', 80, { ui: { x: 30, y: 40 } }));
    expect(click).toHaveBeenCalledWith({ x: 200, y: 200 }, true, { x: 30, y: 40 });
  });

  it('a drag that scrolls a screen never reaches the scene: no move, no tap, no Long press', () => {
    vi.useFakeTimers();
    const { calls, input } = recorder();
    input.down(at('touch', 0));
    input.scrolled(at('touch', 20, { css: { x: 100, y: 104, t: 20 } }));
    input.scrolled(at('touch', 40, { css: { x: 100, y: 100, t: 40 } }));
    vi.advanceTimersByTime(LONG_PRESS_MS + 10);
    input.up(at('touch', 700));
    vi.useRealTimers();
    expect(calls).toEqual(['press', 'release']);
  });

  it("one tap produces exactly one action, even with the browser's synthesized mouse events after it", () => {
    const { calls, input } = recorder();
    input.down(at('touch', 0));
    input.up(at('touch', 80));
    input.move(at('mouse', 90));
    input.down(at('mouse', 90));
    input.up(at('mouse', 95));
    input.contextMenu(100);
    expect(actions(calls)).toEqual(['tap']);
  });

  it('a mouse click is one click, and right-click is a context menu', () => {
    const { calls, input } = recorder();
    input.move(at('mouse', 0));
    input.down(at('mouse', 10));
    input.up(at('mouse', 20));
    input.contextMenu(30);
    input.leave(40);
    expect(calls).toEqual(['move', 'click', 'contextMenu', 'leave']);
  });

  it('the right mouse button does not click', () => {
    const { calls, input } = recorder();
    input.down(at('mouse', 0, { button: 2 }));
    input.up(at('mouse', 10, { button: 2 }));
    expect(actions(calls)).toEqual([]);
  });

  it('a held finger lights up at once, shows tooltips only after a Long press, and lifting it does nothing', () => {
    vi.useFakeTimers();
    const { calls, input } = recorder();
    input.down(at('touch', 0));
    expect(calls).toEqual(['press']);
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(calls).toEqual(['press']);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual(['press', 'longPress']);
    input.up(at('touch', LONG_PRESS_MS + 100));
    expect(calls).toEqual(['press', 'longPress', 'release']);
    vi.useRealTimers();
  });

  it('a dragged finger neither taps nor long-presses', () => {
    vi.useFakeTimers();
    const { calls, input } = recorder();
    input.down(at('touch', 0));
    input.move(at('touch', 50, { css: { x: 140, y: 100, t: 50 } }));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    input.up(at('touch', 600, { css: { x: 140, y: 100, t: 600 } }));
    expect(calls.filter((c) => c === 'tap' || c === 'longPress')).toEqual([]);
    vi.useRealTimers();
  });
});
