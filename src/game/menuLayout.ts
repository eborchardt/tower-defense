// Layout shared by the build menu and the tower menu: where each option sits around its pad.
// Pure (no canvas), so it is tested on every pad of every map.
import type { Point } from '../sim';

export const MENU_RADIUS = 62;
const MAX_MENU_RADIUS = 100;
const RADIUS_STEP = 2;
export const OPTION_RADIUS = 22;
/** Angle samples around the pad when searching for the free arc (0.5 degree steps). */
const SAMPLES = 720;

export interface SafeArea { left: number; top: number; right: number; bottom: number }

/** The screen (1280 x 720) below the 40 px top bar, less an 8 px margin on every side. */
export const MENU_SAFE_AREA: SafeArea = { left: 8, top: 48, right: 1272, bottom: 712 };

export interface MenuLayout {
  /** Option centres in clockwise order. */
  options: Point[];
  radius: number;
  /** True when the unchanged full ring is used. */
  full: boolean;
  /** Arc the options span, in radians, clockwise from start to end (screen coordinates). */
  start: number;
  end: number;
}

/**
 * Full ring clockwise from 12 o'clock where it fits. Otherwise the options spread evenly, in order, across
 * the widest arc where they stay inside the safe area, growing the radius if neighbours would overlap.
 */
export function layoutMenu(
  pad: Point, count: number, optionRadius = OPTION_RADIUS, safe: SafeArea = MENU_SAFE_AREA,
): MenuLayout {
  const fits = (p: Point) => p.x - optionRadius >= safe.left && p.x + optionRadius <= safe.right
    && p.y - optionRadius >= safe.top && p.y + optionRadius <= safe.bottom;
  const at = (a: number, r: number): Point => ({ x: pad.x + r * Math.cos(a), y: pad.y + r * Math.sin(a) });

  const ringStart = -Math.PI / 2;
  const ring = Array.from({ length: count }, (_, i) => at(ringStart + (i / count) * Math.PI * 2, MENU_RADIUS));
  if (ring.every(fits)) return { options: ring, radius: MENU_RADIUS, full: true, start: ringStart, end: ringStart + Math.PI * 2 };

  let best: MenuLayout | null = null;
  for (let r = MENU_RADIUS; r <= MAX_MENU_RADIUS; r += RADIUS_STEP) {
    const arc = widestFreeArc((a) => fits(at(a, r)));
    if (!arc) continue;
    const span = arc.end - arc.start;
    const step = count > 1 ? span / (count - 1) : 0;
    const options = Array.from({ length: count }, (_, i) => at(arc.start + i * step, r));
    const layout = { options, radius: r, full: false, start: arc.start, end: arc.end };
    best = layout;
    if (count < 2 || 2 * r * Math.sin(step / 2) >= 2 * optionRadius) return layout;
  }
  // Nothing fits even at the largest radius: fall back to the last attempt (or the ring).
  return best ?? { options: ring, radius: MENU_RADIUS, full: true, start: ringStart, end: ringStart + Math.PI * 2 };
}

/** Widest run of free sample angles around the circle, as a clockwise [start, end] in radians. */
function widestFreeArc(free: (angle: number) => boolean): { start: number; end: number } | null {
  const angle = (i: number) => (i / SAMPLES) * Math.PI * 2;
  const ok = Array.from({ length: SAMPLES }, (_, i) => free(angle(i)));
  const firstBlocked = ok.indexOf(false);
  if (firstBlocked < 0) return null; // whole circle free; the ring case handles it
  let bestStart = -1;
  let bestLen = 0;
  // Walk once round, starting just after a blocked sample so runs never wrap mid-count.
  let runStart = -1;
  for (let k = 1; k <= SAMPLES; k++) {
    const i = (firstBlocked + k) % SAMPLES;
    if (ok[i]) {
      if (runStart < 0) runStart = firstBlocked + k;
      const len = firstBlocked + k - runStart + 1;
      if (len > bestLen) { bestLen = len; bestStart = runStart; }
    } else runStart = -1;
  }
  if (bestLen === 0) return null;
  return { start: angle(bestStart), end: angle(bestStart + bestLen - 1) };
}
