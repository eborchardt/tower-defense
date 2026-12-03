// Mobile view screens and overlays (menus, pause, settings, Tower guide): each keeps its design, drawn in UI
// units at a scale that keeps its smallest text and buttons readable and finger-sized, and scrolled vertically
// when it is then taller than the window. Pure, so the sizes are tested without a phone.
import type { Rect } from './rect';
import type { Size } from './touch';
import { BODY_TEXT, TARGET_SIZE } from './mobileView';

/** What a screen needs to be fitted: the design-unit rectangle holding everything, and its smallest sizes. */
export interface ScreenSpec {
  content: Rect;
  /** Smallest font size used, in design units. */
  smallestText: number;
  /** Smallest button height (or width), in design units. */
  smallestButton: number;
}

/** Design point p is drawn at UI point (x + p.x * scale, y + p.y * scale). */
export interface ScreenFit { scale: number; x: number; y: number; maxScroll: number }

/** Never drawn more than this much bigger than the design. */
const MAX_SCALE = 1.5;

/** The smallest scale at which a spec's text and buttons reach the Mobile view sizes. */
export const minScale = (s: ScreenSpec): number => Math.max(BODY_TEXT / s.smallestText, TARGET_SIZE / s.smallestButton);

/** Fits a screen into the window: as big as fits (at least its minimum scale), centred; `scroll` (UI units) is clamped. */
export function fitScreenContent(win: Size, spec: ScreenSpec, scroll = 0): ScreenFit {
  const c = spec.content;
  const scale = Math.max(minScale(spec), Math.min(MAX_SCALE, win.width / c.w, win.height / c.h));
  const h = c.h * scale;
  const maxScroll = Math.max(0, h - win.height);
  const s = Math.min(Math.max(0, scroll), maxScroll);
  const top = maxScroll > 0 ? -s : (win.height - h) / 2;
  return { scale, x: (win.width - c.w * scale) / 2 - c.x * scale, y: top - c.y * scale, maxScroll };
}

/** The design point under UI point p. */
export const fromFit = (f: ScreenFit, p: { x: number; y: number }) => ({ x: (p.x - f.x) / f.scale, y: (p.y - f.y) / f.scale });

/** The design-unit rectangle the window shows. */
export const visibleRect = (f: ScreenFit, win: Size): Rect => {
  const a = fromFit(f, { x: 0, y: 0 });
  return { x: a.x, y: a.y, w: win.width / f.scale, h: win.height / f.scale };
};

/** Bounding box of some rectangles, grown by `margin`. */
export function bounds(rects: Rect[], margin = 0): Rect {
  const x = Math.min(...rects.map((r) => r.x)) - margin, y = Math.min(...rects.map((r) => r.y)) - margin;
  const r = Math.max(...rects.map((r) => r.x + r.w)) + margin, b = Math.max(...rects.map((r) => r.y + r.h)) + margin;
  return { x, y, w: r - x, h: b - y };
}

/**
 * The open screen or overlay fitted into the window, with vertical drag scrolling. The scroll resets whenever
 * the open screen (`key`) changes. Shared by the play scene's overlays and main.ts's screen scenes.
 */
export class ScrolledFit {
  private scroll = 0;
  private maxScroll = 0;
  private last: number | null = null;
  private key: unknown = null;

  /** The fit for screen `key` (null when none is open, or it has no spec). */
  fit(key: unknown, win: Size, spec: ScreenSpec | null): ScreenFit | null {
    if (key !== this.key) {
      this.key = key;
      this.scroll = 0;
    }
    const f = key !== null && spec ? fitScreenContent(win, spec, this.scroll) : null;
    this.maxScroll = f ? f.maxScroll : 0;
    return f;
  }

  /** Feed the finger's UI points while held, null when lifted; true when this point scrolled the screen. */
  drag(p: { y: number } | null): boolean {
    const before = this.scroll;
    if (p && this.last !== null) this.scroll = Math.min(Math.max(0, this.scroll - (p.y - this.last)), this.maxScroll);
    this.last = p ? p.y : null;
    return this.scroll !== before;
  }
}

/** Sets the UI transform: UI units (CSS px) onto the canvas, optionally through a screen fit. */
export function setUiTransform(ctx: CanvasRenderingContext2D, dpr: number, f: { scale: number; x: number; y: number } = { scale: 1, x: 0, y: 0 }): void {
  ctx.setTransform(dpr * f.scale, 0, 0, dpr * f.scale, dpr * f.x, dpr * f.y);
}
