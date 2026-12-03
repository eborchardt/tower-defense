// Where a menu tooltip goes: beside the menu's outer extent, never over its options where there is room.
// Pure (no canvas), so it is tested on every pad of every map.
import type { Point } from '../sim';
import { MENU_SAFE_AREA, type MenuLayout, type SafeArea } from './menuLayout';
import { SCREEN } from './ui';

export const TOOLTIP_WIDTH = 300;
/** Gap between the menu's outer extent and the tooltip. */
const GAP = 8;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * A tooltip of height `h` beside the menu anchored at `anchor`: right or left of the options' outer extent
 * (the side facing the screen centre first), then below or above. If no side has room, the clamped
 * candidate overlapping the options least.
 */
export function placeTooltip(
  anchor: Point, layout: MenuLayout, h: number, w: number = TOOLTIP_WIDTH, s: SafeArea = MENU_SAFE_AREA,
): Rect {
  const OPTION_RADIUS = layout.optionRadius;
  const xs = layout.options.map((o) => o.x);
  const ys = layout.options.map((o) => o.y);
  const ext = {
    left: Math.min(...xs) - OPTION_RADIUS - GAP,
    right: Math.max(...xs) + OPTION_RADIUS + GAP,
    top: Math.min(...ys) - OPTION_RADIUS - GAP,
    bottom: Math.max(...ys) + OPTION_RADIUS + GAP,
  };
  const midY = clamp(anchor.y - h / 2, s.top, s.bottom - h);
  const midX = clamp(anchor.x - w / 2, s.left, s.right - w);
  const right: Rect = { x: ext.right, y: midY, w, h };
  const left: Rect = { x: ext.left - w, y: midY, w, h };
  const below: Rect = { x: midX, y: ext.bottom, w, h };
  const above: Rect = { x: midX, y: ext.top - h, w, h };
  const horizontal = anchor.x < SCREEN.width / 2 ? [right, left] : [left, right];
  const vertical = anchor.y < SCREEN.height / 2 ? [below, above] : [above, below];
  const candidates = [...horizontal, ...vertical];

  const inside = (r: Rect) => r.x >= s.left && r.y >= s.top && r.x + r.w <= s.right && r.y + r.h <= s.bottom;
  const fit = candidates.find(inside);
  if (fit) return fit;

  const clamped = candidates.map((r) => ({ ...r, x: clamp(r.x, s.left, s.right - w), y: clamp(r.y, s.top, s.bottom - h) }));
  const overlap = (r: Rect) =>
    layout.options.reduce((sum, o) => {
      const ox = Math.max(0, Math.min(r.x + r.w, o.x + OPTION_RADIUS) - Math.max(r.x, o.x - OPTION_RADIUS));
      const oy = Math.max(0, Math.min(r.y + r.h, o.y + OPTION_RADIUS) - Math.max(r.y, o.y - OPTION_RADIUS));
      return sum + ox * oy;
    }, 0);
  return clamped.reduce((best, r) => (overlap(r) < overlap(best) ? r : best));
}
