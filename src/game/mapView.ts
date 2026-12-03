// The map as the player sees it: a pre-rendered static layer (background, Scenery, path, rim, pads) plus what is
// drawn every frame (direction chevrons, the Spawn and the Exit, pre-wave labels).
import type { Point, Run } from '../sim';
import { drawMap } from './render';
import { normal, pathDirection, placeLabel, placePathEnds, type PathEnd, type PathLike, type Rect } from './pathEnds';
import { placeScenery } from './scenery';

const CHEVRON_SPACING = 48;
/** Chevrons drift toward the Exit at this many px per second. */
const CHEVRON_SPEED = 30;
/** Chevrons are stronger along this first stretch after the Spawn. */
const STRONG_STRETCH = 260;
const SPAWN_COLOR = '#4ade80';
const EXIT_COLOR = '#ef4444';
const LABEL_FONT = '600 14px system-ui, sans-serif';
const LABEL_HEIGHT = 24;
const LABEL_PADDING = 16;

/** `p` moved `along` the direction and `across` its normal. */
function offset(p: Point, dir: Point, along: number, across = 0): Point {
  const n = normal(dir);
  return { x: p.x + dir.x * along + n.x * across, y: p.y + dir.y * along + n.y * across };
}

export class MapView {
  private readonly layer: HTMLCanvasElement;
  private readonly path: PathLike;
  private readonly pads: ReadonlyArray<Point>;
  private readonly spawn: PathEnd;
  private readonly exit: PathEnd;
  /** Label rects by text; placing one scans the whole path, so it is done once per run. */
  private readonly labelRects = new Map<string, Rect>();

  constructor(run: Run) {
    this.path = { length: run.pathLength, pointAt: (d: number) => run.pointAt(d) };
    this.pads = run.map.pads;
    ({ spawn: this.spawn, exit: this.exit } = placePathEnds(this.path));
    this.layer = document.createElement('canvas');
    this.layer.width = run.map.width;
    this.layer.height = run.map.height;
    drawMap(this.layer.getContext('2d')!, run, placeScenery(run.map, this.path));
  }

  /** The static map layer, then chevrons, the Spawn and the Exit (above the path, below towers and enemies). */
  draw(ctx: CanvasRenderingContext2D, now: number, reducedMotion: boolean): void {
    ctx.drawImage(this.layer, 0, 0);
    const t = reducedMotion ? 0 : now / 1000;
    this.drawChevrons(ctx, t);
    this.drawSpawn(ctx, reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3));
    this.drawExit(ctx);
  }

  /** "Enemies enter here" and "Exit" beside the Spawn and Exit; call only before wave 1 starts. */
  drawLabels(ctx: CanvasRenderingContext2D): void {
    this.label(ctx, this.spawn, 'Enemies enter here', SPAWN_COLOR);
    this.label(ctx, this.exit, 'Exit', '#fca5a5');
  }

  private drawChevrons(ctx: CanvasRenderingContext2D, t: number): void {
    const drift = (t * CHEVRON_SPEED) % CHEVRON_SPACING;
    ctx.save();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let d = this.spawn.progress + drift; d < this.exit.progress - 20; d += CHEVRON_SPACING) {
      const from = d - this.spawn.progress;
      ctx.globalAlpha = from < STRONG_STRETCH ? 0.55 - 0.4 * (from / STRONG_STRETCH) : 0.15;
      const p = this.path.pointAt(d);
      const dir = pathDirection(this.path, d, 3);
      const a = offset(p, dir, -5, 6), tip = offset(p, dir, 3), b = offset(p, dir, -5, -6);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The Spawn's frame, in its own green, pulsing in size and brightness. */
  private drawSpawn(ctx: CanvasRenderingContext2D, pulse: number): void {
    endFrame(ctx, this.spawn, SPAWN_COLOR, {
      half: 22 + 3 * pulse, post: 6 + 1.5 * pulse, bar: 5, glow: 10 + 10 * pulse, alpha: 0.75 + 0.25 * pulse,
    });
  }

  /** The Exit's frame, with a lives icon (a small heart) just past it. */
  private drawExit(ctx: CanvasRenderingContext2D): void {
    endFrame(ctx, this.exit, EXIT_COLOR, { half: 21, post: 4.5, bar: 3, glow: 10, alpha: 1 });
    const h = offset(this.exit.point, this.exit.dir, 4);
    ctx.save();
    ctx.fillStyle = EXIT_COLOR;
    ctx.shadowColor = EXIT_COLOR;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(h.x, h.y + 6);
    ctx.bezierCurveTo(h.x - 9, h.y - 1, h.x - 4, h.y - 8, h.x, h.y - 3);
    ctx.bezierCurveTo(h.x + 4, h.y - 8, h.x + 9, h.y - 1, h.x, h.y + 6);
    ctx.fill();
    ctx.restore();
  }

  /** A short label beside a path end, inside the play area and clear of every pad and of the path. */
  private label(ctx: CanvasRenderingContext2D, end: PathEnd, text: string, color: string): void {
    ctx.save();
    ctx.font = LABEL_FONT;
    let r = this.labelRects.get(text);
    if (!r) {
      r = placeLabel(end, { w: ctx.measureText(text).width + LABEL_PADDING, h: LABEL_HEIGHT }, this.pads, this.path);
      this.labelRects.set(text, r);
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, r.x + r.w / 2, r.y + r.h / 2);
    ctx.restore();
  }
}

interface FrameStyle {
  /** Distance from the path's centre to each post. */
  half: number;
  /** Post radius. */
  post: number;
  /** Bar width. */
  bar: number;
  glow: number;
  alpha: number;
}

/** Two posts across the path joined by a solid bar, facing along the path. */
function endFrame(ctx: CanvasRenderingContext2D, end: PathEnd, color: string, s: FrameStyle): void {
  const { point: p, dir } = end;
  const left = offset(p, dir, 0, s.half), right = offset(p, dir, 0, -s.half);
  ctx.save();
  ctx.globalAlpha = s.alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = s.glow;
  ctx.lineWidth = s.bar;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.lineTo(right.x, right.y);
  ctx.stroke();
  for (const q of [left, right]) {
    ctx.beginPath();
    ctx.arc(q.x, q.y, s.post, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
