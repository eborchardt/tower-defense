// The one input path: mouse and touch pointer events, already converted to game units by the caller, become
// the scene's click, move, longPress and contextMenu calls. Mouse keeps its click, hover and right-click
// behaviour; a touch becomes a tap, a Long press or nothing (a drag). Mouse-like input arriving just after a
// touch is the browser's synthesized copy of that touch and is ignored, so one tap acts once.
import type { Point, Scene } from './scenes';
import { LONG_PRESS_MS, pressEnd, pressState, type PressPoint } from './touch';

/** How long (ms) after a touch mouse-like input counts as the browser's synthesized copy of it. */
export const TOUCH_GHOST_MS = 800;

/** True when input at `now` follows the last touch at `lastTouchAt` closely enough to be its synthesized copy. */
export const isAfterTouch = (lastTouchAt: number, now: number): boolean => now - lastTouchAt < TOUCH_GHOST_MS;

/** One pointer event: `css` is the position in CSS px with its time stamp, `game` the same point in game units. */
export interface PointerSample {
  id: number;
  pointerType: string;
  button: number;
  css: PressPoint;
  game: Point;
  /** Mobile view only: the same point in UI units. */
  ui?: Point;
}

export interface PointerInput {
  down(e: PointerSample): void;
  move(e: PointerSample): void;
  /** A touch move that scrolled the screen: the press becomes a drag (no tap, no Long press) and the scene isn't told. */
  scrolled(e: PointerSample): void;
  up(e: PointerSample): void;
  cancel(e: PointerSample): void;
  /** The pointer left the canvas at time t. */
  leave(t: number): void;
  /** A context menu (right-click) at time t. */
  contextMenu(t: number): void;
}

export function createPointerInput(scene: () => Scene): PointerInput {
  let lastTouchAt = -Infinity;
  let mouseDown = false;
  let press: { id: number; down: PressPoint; timer: ReturnType<typeof setTimeout>; done: boolean } | null = null;
  const isTouch = (e: PointerSample) => e.pointerType === 'touch';
  const mouseOk = (t: number) => !isAfterTouch(lastTouchAt, t);

  const endPress = (e: PointerSample, cancelled: boolean) => {
    if (!press || e.id !== press.id) return;
    lastTouchAt = e.css.t;
    clearTimeout(press.timer);
    const kind = press.done || cancelled ? 'none' : pressEnd(press.down, e.css);
    press = null;
    scene().move?.(null, true);
    if (kind === 'tap') scene().click?.(e.game, true, e.ui);
  };

  return {
    down(e) {
      if (!isTouch(e)) {
        if (e.button === 0 && mouseOk(e.css.t)) mouseDown = true;
        return;
      }
      if (press) return;
      lastTouchAt = e.css.t;
      const p = e.game;
      const timer = setTimeout(() => {
        if (press && !press.done) {
          press.done = true;
          scene().longPress?.(p);
        }
      }, LONG_PRESS_MS);
      press = { id: e.id, down: e.css, timer, done: false };
      scene().move?.(p, true, e.ui); // the press highlight shows at once; tooltips wait for the Long press
    },
    move(e) {
      if (!isTouch(e)) {
        if (mouseOk(e.css.t)) scene().move?.(e.game);
        return;
      }
      if (!press || e.id !== press.id) return;
      lastTouchAt = e.css.t;
      if (!press.done && pressState(press.down, e.css) === 'drag') {
        press.done = true;
        clearTimeout(press.timer);
      }
      scene().move?.(e.game, true, e.ui);
    },
    scrolled(e) {
      if (!isTouch(e) || !press || e.id !== press.id) return;
      lastTouchAt = e.css.t;
      press.done = true;
      clearTimeout(press.timer);
    },
    up(e) {
      if (!isTouch(e)) {
        const wasDown = mouseDown;
        mouseDown = false;
        if (e.button === 0 && wasDown && mouseOk(e.css.t)) scene().click?.(e.game, false, e.ui);
        return;
      }
      endPress(e, false);
    },
    cancel(e) {
      if (isTouch(e)) endPress(e, true);
      else mouseDown = false;
    },
    leave(t) {
      if (!press && mouseOk(t)) scene().move?.(null);
    },
    contextMenu(t) {
      if (mouseOk(t)) scene().contextMenu?.();
    },
  };
}
