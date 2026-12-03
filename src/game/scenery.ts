// The map's Scenery: where each piece goes (pure, deterministic, tested on every map) and how each type is drawn.
// Game layer only: it uses its own seeded generator, never the Simulation's.
import type { Point } from '../sim';
import { Rng } from '../sim/rng';
import { PLAY_AREA } from './menuLayout';
import { distance, normal, type PathLike } from './pathEnds';
import { PAD_RADIUS, PATH_GLOW_WIDTH } from './render';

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

type DrawFn = (ctx: CanvasRenderingContext2D, s: SceneryPiece) => void;

/** 2-4 thin shards fanned from a common base. */
const drawCrystal: DrawFn = (ctx, s) => {
  const n = 2 + Math.floor(s.variant * 3);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.45;
    const h = s.size * (1 - 0.25 * Math.abs(i - (n - 1) / 2));
    const dir = { x: Math.cos(a), y: Math.sin(a) };
    const tip = { x: dir.x * h, y: dir.y * h };
    const side = normal(dir), w = s.size * 0.22;
    ctx.beginPath();
    // Elongated diamond from the base (0, 0) to the tip.
    ctx.moveTo(-tip.x * 0.1, -tip.y * 0.1);
    ctx.lineTo(tip.x * 0.35 + side.x * w, tip.y * 0.35 + side.y * w);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(tip.x * 0.35 - side.x * w, tip.y * 0.35 - side.y * w);
    ctx.closePath();
    ctx.globalAlpha = 0.1;
    ctx.fill();
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
};

/** A squashed irregular polygon in neutral grey. */
const drawRock: DrawFn = (ctx, s) => {
  const n = 5 + Math.floor(s.variant * 3);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = s.size * (0.7 + 0.3 * Math.abs(Math.sin(i * 2.3 + s.variant * 10)));
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.75);
  }
  ctx.closePath();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#94a3b8';
  ctx.fill();
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.stroke();
};

/** A right-angled run ending in a node. */
const drawCircuit: DrawFn = (ctx, s) => {
  const L = s.size;
  const bendY = s.variant > 0.5 ? L * 0.45 : -L * 0.45;
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-L, 0);
  ctx.lineTo(-L * 0.1, 0);
  ctx.lineTo(L * 0.35, bendY);
  ctx.lineTo(L * 0.8, bendY);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-L, 0, 2.5, 0, Math.PI * 2);
  ctx.arc(L * 0.8, bendY, 3, 0, Math.PI * 2);
  ctx.globalAlpha = 0.3;
  ctx.fill();
};

/** Per-type size range and drawing, used by both placement and drawing. */
const SCENERY_TYPES: Record<SceneryType, { size: readonly [number, number]; draw: DrawFn }> = {
  crystal: { size: [8, 22], draw: drawCrystal },
  rock: { size: [8, 22], draw: drawRock },
  circuit: { size: [18, 40], draw: drawCircuit },
};
const TYPE_NAMES = Object.keys(SCENERY_TYPES) as SceneryType[];

const CLEARANCE_MARGIN = 8;
/** Gap kept between neighbouring pieces. */
const PIECE_GAP = 6;
/** Path samples are this far apart; the clearance check allows half of it for the gap between samples. */
const SAMPLE_SPACING = 4;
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
 * and clear of the path and every pad.
 */
export function placeScenery(map: { id: string; pads: ReadonlyArray<Point> }, path: PathLike): SceneryPiece[] {
  // Computed here, not at module load: render.ts and this module import each other.
  const pathClearance = PATH_GLOW_WIDTH / 2 + CLEARANCE_MARGIN + SAMPLE_SPACING / 2;
  const padClearance = PAD_RADIUS + CLEARANCE_MARGIN;
  const rng = new Rng(seedFor(map.id));
  const samples: Point[] = [];
  for (let d = 0; d <= path.length; d += SAMPLE_SPACING) samples.push(path.pointAt(d));
  samples.push(path.pointAt(path.length));
  const pieces: SceneryPiece[] = [];
  const a = PLAY_AREA;
  for (let i = 0; i < MAX_ATTEMPTS && pieces.length < TARGET_PIECES; i++) {
    const type = TYPE_NAMES[Math.floor(rng.next() * TYPE_NAMES.length)];
    const [min, max] = SCENERY_TYPES[type].size;
    const size = min + rng.next() * (max - min);
    const x = a.left + size + rng.next() * (a.right - a.left - 2 * size);
    const y = a.top + size + rng.next() * (a.bottom - a.top - 2 * size);
    const rotation = rng.next() * Math.PI * 2;
    const tint = TINTS[Math.floor(rng.next() * TINTS.length)];
    const variant = rng.next();
    const here = { x, y };
    const gap = (p: Point) => distance(p, here) - size;
    if (samples.some((p) => gap(p) <= pathClearance)) continue;
    if (map.pads.some((p) => gap(p) <= padClearance)) continue;
    if (pieces.some((p) => gap(p) < p.size + PIECE_GAP)) continue;
    pieces.push({ type, x, y, size, rotation, tint, variant });
  }
  return pieces;
}

/** Low-contrast Scenery in the flat, glowing style; drawn under the path and pads. */
export function drawScenery(ctx: CanvasRenderingContext2D, pieces: readonly SceneryPiece[]): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const s of pieces) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rotation);
    ctx.strokeStyle = s.tint;
    ctx.fillStyle = s.tint;
    SCENERY_TYPES[s.type].draw(ctx, s);
    ctx.restore();
  }
  ctx.restore();
}
