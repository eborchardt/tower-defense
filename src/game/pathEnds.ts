// Where the Spawn and Exit are drawn, and where their pre-wave labels go.
// Pure (no canvas) and deterministic, so it is tested on every map. Game layer only: the Simulation is untouched.
import type { Point } from '../sim';
import { PLAY_AREA } from './menuLayout';
import { PAD_RADIUS } from './render';

export interface PathLike {
  length: number;
  pointAt(progress: number): Point;
}

/** The Spawn or the Exit as drawn: where it sits on the path and which way the path runs there. */
export interface PathEnd {
  point: Point;
  /** Progress along the path. */
  progress: number;
  /** Unit direction of travel along the path here. */
  dir: Point;
}

export interface Rect { x: number; y: number; w: number; h: number }

/** How far to move along the path per step when searching for where it enters and leaves the play area. */
const SEARCH_STEP = 2;
/** The Spawn and Exit sit this far inside the play area so they are drawn whole. */
const END_INSET = 16;

export const distance = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);

/** The left-hand unit normal of a unit direction. */
export const normal = (dir: Point): Point => ({ x: -dir.y, y: dir.x });

/** Unit direction of travel along the path at `progress`, from points `span` either side. */
export function pathDirection(path: PathLike, progress: number, span = 4): Point {
  const a = path.pointAt(Math.max(0, progress - span));
  const b = path.pointAt(Math.min(path.length, progress + span));
  const len = distance(a, b) || 1;
  return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
}

function insidePlayArea(p: Point, inset = 0): boolean {
  const a = PLAY_AREA;
  return p.x >= a.left + inset && p.x <= a.right - inset && p.y >= a.top + inset && p.y <= a.bottom - inset;
}

/** First and last points along the path that are inside the play area, with the path's direction there. */
export function placePathEnds(path: PathLike): { spawn: PathEnd; exit: PathEnd } {
  const end = (progress: number): PathEnd => ({ point: path.pointAt(progress), progress, dir: pathDirection(path, progress) });
  let first = 0;
  while (first < path.length && !insidePlayArea(path.pointAt(first), END_INSET)) first += SEARCH_STEP;
  let last = path.length;
  while (last > first && !insidePlayArea(path.pointAt(last), END_INSET)) last -= SEARCH_STEP;
  return { spawn: end(Math.min(first, path.length)), exit: end(last) };
}

/** Distances from the path end to the label centre: across the path, then along it. */
const ACROSS = [50, 70, 95, 120];
const ALONG = [0, 40, -40, 80, -80];
/** Labels keep at least this gap from a pad's edge. */
const LABEL_PAD_GAP = 4;

function rectInsidePlayArea(r: Rect): boolean {
  const a = PLAY_AREA;
  return r.x >= a.left && r.y >= a.top && r.x + r.w <= a.right && r.y + r.h <= a.bottom;
}

/**
 * Labels keep at least this far from the path's centre line, which clears the path's glow
 * and the Spawn's and Exit's frames drawn across it (their posts reach about 33 px out).
 */
export const LABEL_PATH_CLEARANCE = 34;

/** Distance from a point to the nearest edge of a rect (0 inside it). */
function rectDistance(r: Rect, p: Point): number {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

function rectClearOfPath(r: Rect, path: PathLike): boolean {
  for (let d = 0; d <= path.length; d += SEARCH_STEP) {
    if (rectDistance(r, path.pointAt(d)) < LABEL_PATH_CLEARANCE) return false;
  }
  return true;
}

function rectClearOfPads(r: Rect, pads: ReadonlyArray<Point>): boolean {
  return pads.every((p) => {
    const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
    const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
    return Math.hypot(dx, dy) > PAD_RADIUS + LABEL_PAD_GAP;
  });
}

/**
 * Where a pre-wave label of the given size goes beside a path end: the first candidate on either side of the path
 * that is inside the play area and clear of every pad. Falls back to the nearest candidate clamped into the play area.
 */
export function placeLabel(end: PathEnd, size: { w: number; h: number }, pads: ReadonlyArray<Point>, path: PathLike): Rect {
  const n = normal(end.dir);
  const at = (across: number, along: number): Rect => ({
    x: end.point.x + n.x * across + end.dir.x * along - size.w / 2,
    y: end.point.y + n.y * across + end.dir.y * along - size.h / 2,
    w: size.w,
    h: size.h,
  });
  for (const across of ACROSS) {
    for (const along of ALONG) {
      for (const side of [1, -1]) {
        const r = at(across * side, along);
        if (rectInsidePlayArea(r) && rectClearOfPads(r, pads) && rectClearOfPath(r, path)) return r;
      }
    }
  }
  const r = at(ACROSS[0], 0);
  const a = PLAY_AREA;
  return {
    ...r,
    x: Math.min(Math.max(r.x, a.left), a.right - r.w),
    y: Math.min(Math.max(r.y, a.top), a.bottom - r.h),
  };
}
