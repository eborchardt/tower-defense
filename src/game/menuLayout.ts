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

export interface MenuLayout {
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
export function layoutMenu(pad: Point, count: number): MenuLayout {
  const at = (a: number, r: number): Point => ({ x: pad.x + r * Math.cos(a), y: pad.y + r * Math.sin(a) });

  const ringStart = -Math.PI / 2;
  const ring = Array.from({ length: count }, (_, i) => at(ringStart + (i / count) * Math.PI * 2, MENU_RADIUS));
  const fullRing = (fits: boolean): MenuLayout =>
    ({ options: ring, radius: MENU_RADIUS, full: true, fits, start: ringStart, end: ringStart + Math.PI * 2 });
  if (ring.every(optionInsideSafeArea)) return fullRing(true);

  let best: MenuLayout | null = null;
  for (let r = MENU_RADIUS; r <= MAX_MENU_RADIUS; r += RADIUS_STEP) {
    const arc = widestFreeArc((a) => optionInsideSafeArea(at(a, r)));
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
    const separated = count < 2 || 2 * r * Math.sin(step / 2) >= 2 * OPTION_RADIUS;
    best = { options, radius: r, full: false, fits: separated, start, end };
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
