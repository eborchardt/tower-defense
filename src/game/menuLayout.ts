// Layout shared by the build menu and the tower menu: where each option sits around its pad.
// Pure (no canvas), so it is tested on every pad of every map.
import type { Point } from '../sim';

export const MENU_RADIUS = 62;
const MAX_MENU_RADIUS = 100;
const RADIUS_STEP = 2;
export const OPTION_RADIUS = 22;
/** Angle samples around the pad when searching for the free arc (0.5 degree steps). */
const SAMPLES = 720;
/** Inward slack at each end of a fanned arc, so end options don't sit exactly on the safe-area boundary. */
const END_SLACK = (0.25 * Math.PI) / 180;

/** The play area: the screen (1280 x 720) below the 40 px top bar, less an 8 px margin on every side. */
export const PLAY_AREA = { left: 8, top: 48, right: 1272, bottom: 712 } as const;
/** Menus stay inside the play area. */
export const MENU_SAFE_AREA = PLAY_AREA;

/** True when an option centred at `p` lies fully inside the menu safe area. */
export function optionInsideSafeArea(p: Point): boolean {
  const s = MENU_SAFE_AREA;
  return p.x - OPTION_RADIUS >= s.left && p.x + OPTION_RADIUS <= s.right
    && p.y - OPTION_RADIUS >= s.top && p.y + OPTION_RADIUS <= s.bottom;
}

/** The sizes a menu is laid out with, in map units, and the area its options stay inside. */
export interface SafeArea { left: number; top: number; right: number; bottom: number }

export interface MenuSize {
  optionRadius: number;
  menuRadius: number;
  maxRadius: number;
  safeArea: SafeArea;
  /** Also keep the first and last options apart across the gap where a nearly closed arc meets itself (Mobile view only). */
  separateArcEnds: boolean;
}

/** Desktop and tablet sizes. */
export const DESKTOP_MENU: MenuSize = { optionRadius: OPTION_RADIUS, menuRadius: MENU_RADIUS, maxRadius: MAX_MENU_RADIUS, safeArea: MENU_SAFE_AREA, separateArcEnds: false };

/** Mobile view option radius, in CSS px (so options are 44 CSS px across). */
export const MOBILE_OPTION_CSS = 22;

/**
 * Mobile view sizes at a given map scale (CSS px per map unit): options of 22 CSS px radius, the ring grown by the
 * same factor, a larger maximum ring, and the map's own rectangle as the safe area (nothing covers the map).
 */
export function mobileMenuSize(mapScale: number): MenuSize {
  const optionRadius = MOBILE_OPTION_CSS / mapScale;
  const k = optionRadius / OPTION_RADIUS;
  return { optionRadius, menuRadius: MENU_RADIUS * k, maxRadius: MAX_MENU_RADIUS * k * 2, safeArea: { left: 0, top: 0, right: 1280, bottom: 720 }, separateArcEnds: true };
}

const inside = (p: Point, size: MenuSize): boolean => {
  const s = size.safeArea, r = size.optionRadius;
  return p.x - r >= s.left && p.x + r <= s.right && p.y - r >= s.top && p.y + r <= s.bottom;
};

export interface MenuLayout {
  /** Radius of each option, in map units. */
  optionRadius: number;
  /** Option centres in clockwise order. */
  options: Point[];
  radius: number;
  /** True when the unchanged full ring is used. */
  full: boolean;
  /** False when no layout fits (options overlap or leave the safe area); the layout is then best-effort. */
  fits: boolean;
  /** Arc the options span, in radians, clockwise from start to end (screen coordinates). */
  start: number;
  end: number;
}

/**
 * Full ring clockwise from 12 o'clock where it fits. Otherwise the options spread evenly, in order, across
 * the widest arc where they stay inside the safe area, growing the radius if neighbours would overlap.
 */
export function layoutMenu(pad: Point, count: number, size: MenuSize = DESKTOP_MENU): MenuLayout {
  const at = (a: number, r: number): Point => ({ x: pad.x + r * Math.cos(a), y: pad.y + r * Math.sin(a) });

  const ringStart = -Math.PI / 2;
  const R = size.menuRadius, optionRadius = size.optionRadius;
  const ok = (p: Point) => inside(p, size);
  const ring = Array.from({ length: count }, (_, i) => at(ringStart + (i / count) * Math.PI * 2, R));
  const fullRing = (fits: boolean): MenuLayout =>
    ({ optionRadius, options: ring, radius: R, full: true, fits, start: ringStart, end: ringStart + Math.PI * 2 });
  if (ring.every(ok)) return fullRing(true);

  let best: MenuLayout | null = null;
  const stepR = RADIUS_STEP * (optionRadius / OPTION_RADIUS);
  for (let r = R; r <= size.maxRadius + 1e-9; r += stepR) {
    const arc = widestFreeArc((a) => ok(at(a, r)));
    if (arc.kind === 'none') continue;
    let start: number, end: number;
    if (arc.kind === 'all') {
      // Whole circle free at this radius (the ring didn't fit only at a smaller one): spread like the ring.
      start = ringStart;
      end = ringStart + (Math.PI * 2 * (count - 1)) / count;
    } else {
      start = arc.start;
      end = arc.end;
      if (end - start > 2 * END_SLACK) { start += END_SLACK; end -= END_SLACK; }
    }
    const step = count > 1 ? (end - start) / (count - 1) : 0;
    const options = Array.from({ length: count }, (_, i) => at(start + i * step, r));
    // Neighbours along the arc and, in the Mobile view, the first and last options across the gap where it nearly closes.
    const chord = (a: number) => 2 * r * Math.sin(Math.min(a, Math.PI) / 2);
    const endsApart = !size.separateArcEnds || chord(2 * Math.PI - (end - start)) >= 2 * optionRadius;
    const separated = count < 2 || (chord(step) >= 2 * optionRadius && endsApart);
    best = { optionRadius, options, radius: r, full: false, fits: separated, start, end };
    if (separated) return best;
  }
  // Nothing fits even at the largest radius: fall back to the last attempt (or the ring).
  return best ?? fullRing(false);
}

type FreeArc = { kind: 'all' } | { kind: 'none' } | { kind: 'arc'; start: number; end: number };

/** Widest run of free sample angles around the circle, as a clockwise [start, end] in radians. */
function widestFreeArc(free: (angle: number) => boolean): FreeArc {
  const angle = (i: number) => (i / SAMPLES) * Math.PI * 2;
  const ok = Array.from({ length: SAMPLES }, (_, i) => free(angle(i)));
  const firstBlocked = ok.indexOf(false);
  if (firstBlocked < 0) return { kind: 'all' };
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
  if (bestLen === 0) return { kind: 'none' };
  return { kind: 'arc', start: angle(bestStart), end: angle(bestStart + bestLen - 1) };
}
