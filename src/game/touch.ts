// Touch rules, pure so they are tested without a browser: fitting the game screen into the safe area,
// telling a tap from a Long press or a drag, and the extra reach a finger gets on menu options.
import { SCREEN } from './ui';

export interface Size { width: number; height: number }
export interface Insets { top: number; right: number; bottom: number; left: number }
/** Where the game screen sits in the window, in CSS px; `scale` is CSS px per game unit. */
export interface Fit { scale: number; x: number; y: number; width: number; height: number }

/** The largest 16:9 game screen that fits inside the window less its safe-area insets, centred in it. */
export function fitScreen(win: Size, insets: Insets): Fit {
  const w = Math.max(0, win.width - insets.left - insets.right);
  const h = Math.max(0, win.height - insets.top - insets.bottom);
  const scale = Math.min(w / SCREEN.width, h / SCREEN.height);
  const width = SCREEN.width * scale;
  const height = SCREEN.height * scale;
  return { scale, x: insets.left + (w - width) / 2, y: insets.top + (h - height) / 2, width, height };
}

export const isPortrait = (win: Size): boolean => win.height > win.width;

/** In portrait the canvas fills the whole window (for the rotate prompt), scaled as if the game screen fitted it. */
export function portraitFit(win: Size): Fit {
  const scale = Math.min(win.width / SCREEN.width, win.height / SCREEN.height);
  return { scale, x: 0, y: 0, width: win.width, height: win.height };
}

/** A Long press: held this long (ms) ... */
export const LONG_PRESS_MS = 500;
/** ... without moving more than this (CSS px). Moving further makes it a drag, which does nothing. */
export const PRESS_SLOP = 10;
/** Extra reach (game units) a touch gets around a menu option. */
export const TOUCH_MARGIN = 14;

export interface PressPoint { x: number; y: number; t: number }

/** A press still held: not yet decided, already a Long press, or moved too far (a drag). */
export function pressState(down: PressPoint, now: PressPoint): 'pending' | 'longPress' | 'drag' {
  if (Math.hypot(now.x - down.x, now.y - down.y) > PRESS_SLOP) return 'drag';
  return now.t - down.t >= LONG_PRESS_MS ? 'longPress' : 'pending';
}

/** What a press was once the pointer lifts. */
export function pressEnd(down: PressPoint, up: PressPoint): 'tap' | 'longPress' | 'none' {
  const s = pressState(down, up);
  return s === 'pending' ? 'tap' : s === 'drag' ? 'none' : 'longPress';
}

/** In the Mobile view a tap this close (CSS px) to a pad's centre counts as that pad. */
export const PAD_REACH_CSS = 22;

/** Mobile view: the pad nearest a tap at p (map units) within 22 CSS px, at map scale `scale` (CSS px per unit). */
export function padAtTap<T extends { x: number; y: number }>(pads: T[], p: { x: number; y: number }, scale: number): T | null {
  return nearestWithin(pads, p, PAD_REACH_CSS / scale);
}

/** The option nearest p within `reach` of its centre, or null. */
export function nearestWithin<T extends { x: number; y: number }>(options: T[], p: { x: number; y: number }, reach: number): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const o of options) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d <= reach && d < bestD) { best = o; bestD = d; }
  }
  return best;
}
