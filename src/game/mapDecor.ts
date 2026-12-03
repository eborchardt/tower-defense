// Map decoration placement: where the Spawn and Exit gates sit, and the map's Scenery.
// Pure (no canvas) and deterministic, so it is tested on every map. Game layer only: the Simulation is untouched.
import type { Point } from '../sim';
import { Rng } from '../sim/rng';
import { MENU_SAFE_AREA } from './menuLayout';

/** The screen below the top bar, less the 8 px margin the menus use. */
export const PLAY_AREA = MENU_SAFE_AREA;

export interface PathLike {
  length: number;
  pointAt(progress: number): Point;
}

export interface Gate {
  point: Point;
  /** Progress along the path. */
  progress: number;
  /** Unit direction of travel along the path here. */
  dir: Point;
}

const STEP = 2;
/** Gates sit this far inside the play area so they are drawn whole. */
const GATE_INSET = 16;

function insidePlayArea(p: Point, pad = 0): boolean {
  const a = PLAY_AREA;
  return p.x >= a.left + pad && p.x <= a.right - pad && p.y >= a.top + pad && p.y <= a.bottom - pad;
}

function direction(path: PathLike, d: number): Point {
  const a = path.pointAt(Math.max(0, d - 4));
  const b = path.pointAt(Math.min(path.length, d + 4));
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
}

export type SceneryType = 'crystal' | 'rock' | 'circuit';

export interface SceneryPiece {
  type: SceneryType;
  x: number;
  y: number;
  /** Radius of the circle the piece is drawn within. */
  size: number;
  rotation: number;
  tint: string;
  /** Extra shape variety, in [0, 1). */
  variant: number;
}

/** Half the path's glow width (34 px), plus a margin. */
const PATH_CLEARANCE = 17 + 8;
/** Pad radius (22 px), plus a margin. */
const PAD_CLEARANCE = 22 + 8;
const TARGET_PIECES = 42;
const MAX_ATTEMPTS = 4000;
const TINTS = ['#38bdf8', '#a78bfa', '#2dd4bf', '#818cf8'];

/** FNV-1a hash of the map id, so each map gets its own seed. */
function seedFor(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/**
 * Deterministic Scenery for a map: crystal clusters, rock polygons and circuit traces, kept inside the play area
 * and clear of the path and every pad. Uses its own seeded generator, never the Simulation's.
 */
export function placeScenery(map: { id: string; pads: ReadonlyArray<Point> }, path: PathLike): SceneryPiece[] {
  const rng = new Rng(seedFor(map.id));
  const samples: Point[] = [];
  for (let d = 0; d <= path.length; d += 4) samples.push(path.pointAt(d));
  samples.push(path.pointAt(path.length));
  const pieces: SceneryPiece[] = [];
  const types: SceneryType[] = ['crystal', 'rock', 'circuit'];
  const a = PLAY_AREA;
  for (let i = 0; i < MAX_ATTEMPTS && pieces.length < TARGET_PIECES; i++) {
    const type = types[Math.floor(rng.next() * types.length)];
    const size = type === 'circuit' ? 18 + rng.next() * 22 : 8 + rng.next() * 14;
    const x = a.left + size + rng.next() * (a.right - a.left - 2 * size);
    const y = a.top + size + rng.next() * (a.bottom - a.top - 2 * size);
    const rotation = rng.next() * Math.PI * 2;
    const tint = TINTS[Math.floor(rng.next() * TINTS.length)];
    const variant = rng.next();
    // Path samples are 4 px apart, so allow 2 px for the gap between them.
    if (samples.some((p) => Math.hypot(p.x - x, p.y - y) - size <= PATH_CLEARANCE + 2)) continue;
    if (map.pads.some((p) => Math.hypot(p.x - x, p.y - y) - size <= PAD_CLEARANCE)) continue;
    if (pieces.some((p) => Math.hypot(p.x - x, p.y - y) < p.size + size + 6)) continue;
    pieces.push({ type, x, y, size, rotation, tint, variant });
  }
  return pieces;
}

/** First and last points along the path that are inside the play area, with the path's direction there. */
export function placeMarkers(path: PathLike): { spawn: Gate; exit: Gate } {
  const gate = (progress: number): Gate => ({ point: path.pointAt(progress), progress, dir: direction(path, progress) });
  let first = 0;
  while (first < path.length && !insidePlayArea(path.pointAt(first), GATE_INSET)) first += STEP;
  let last = path.length;
  while (last > first && !insidePlayArea(path.pointAt(last), GATE_INSET)) last -= STEP;
  return { spawn: gate(Math.min(first, path.length)), exit: gate(last) };
}
